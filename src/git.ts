// Reads a repo's history since January 2025 and returns every landed commit an agent signed.
import { detect, toolOfBranch, type Detection } from "./detect";
import { readFileSync, existsSync } from "node:fs";
import { spawnGit, cap, check, LIMITS } from "./limits";

export const SINCE = "2025-01-01";
export type AgentCommit = {
  sha: string; date: string; subject: string; pr: number | null; squash: boolean;
  det: Detection; lines: number; files: number;
};
export type History = { commits: AgentCommit[]; total: number; bots: number; stated: number; titles: Record<number, string> }; // titles of merged pull requests

// Files a tool wrote, not the agent: left out of a change's size and never downloaded.
const DIRS = "vendor node_modules dist build third_party __snapshots__ .yarn".split(" ");
const FILES = "*lock *lock.json *lock.yaml *.lockb go.sum *.min.* *.snap *.svg *.ipynb *.pb.* *.map *.csv *.json *.jsonl *_generated* *.generated.* *.gen.*".split(" ");
const GENERATED = [...DIRS.map((d) => `**/${d}/**`), ...FILES.map((f) => `**/${f}`)].map((g) => `:(exclude,glob,icase)${g}`);
// The same rule in code. Git tests every entry of a changed folder against every pattern, which takes hours on a folder of 46,000 files.
const rx = (g: string) => g.replace(/\./g, "\\.").replace(/\*/g, "[^/]*");
const GENERATED_RE = new RegExp(`(?:^|/)(?:(?:${DIRS.map(rx).join("|")})/.*|${FILES.map(rx).join("|")})$`, "is");
export const isGenerated = (path: string) => GENERATED_RE.test(path.replace(/^"|"$/g, ""));

export async function run(args: string[], opts: { stdin?: string; timeout?: number; env?: Record<string, string>; max?: number } = {}) {
  const p = spawnGit(args, opts), dec = new TextDecoder(), parts: string[] = []; let n = 0;
  for await (const c of p.out) { if ((n += c.length) > (opts.max ?? Infinity)) { p.kill(); break; } parts.push(dec.decode(c, { stream: true })); }
  const code = await p.done; check();
  return { out: parts.join("") + dec.decode(), err: await p.err, code: n > (opts.max ?? Infinity) ? -1 : code };
}

// For output too big to hold: hands over one record at a time, each starting with \x01. A big repo's history runs to hundreds of MB.
export async function each(args: string[], onRecord: (rec: string) => void, opts: { stdin?: string; env?: Record<string, string> } = {}) {
  const p = spawnGit(args, opts), dec = new TextDecoder();
  let held: string[] = [], size = 0, total = 0, open = false;
  const take = (text: string) => {
    const parts = text.split("\x01");
    for (const part of parts.slice(0, -1)) { held.push(part); const rec = held.join(""); held = []; size = 0; if (open) onRecord(rec); open = true; } // what comes before the first \x01 is not a record
    const last = parts.at(-1)!; held.push(last); size += last.length; cap(size, LIMITS.record, "one commit's size");
  };
  try { for await (const chunk of p.out) { cap((total += chunk.length), LIMITS.output, "the history's size"); take(dec.decode(chunk, { stream: true })); } } catch (e) { p.kill(); throw e; }
  take(dec.decode()); if (open) onRecord(held.join(""));
  const code = await p.done; check();
  return { err: await p.err, code };
}
const own = (s: string) => Buffer.from(s).toString(); // a copy, so a short piece doesn't keep the whole output in memory

const clip = (s: string) => (s.length > 400 ? s.slice(0, 200) + s.slice(-200) : s); // the pull request number sits at one end or the other
const prOf = (s: string) => +(s.match(/\(#(\d+)\)\s*$/)?.[1] ?? s.match(/^(?:Merge pull request|Auto merge of|Rollup merge of) #(\d+)/)?.[1] ?? 0) || null;

type Raw = { sha: string; parents: string[]; date: string; author: string; subject: string; pr: number | null; branchTool: string | null; det: ReturnType<typeof detect>; key: string | null; title?: string };

export async function readHistory(dir: string, withSizes = true, onCount: (n: number) => void = () => {}, pulls: Record<number, string> = {}): Promise<History> {
  const all = new Map<string, Raw>();
  const order: Raw[] = [];
  // An empty or broken history reads as no commits, as it always has.
  await each(["git", "-C", dir, "-c", "core.quotePath=false", "log", "--no-mailmap", "--date=short", "--format=%x01%H%x02%P%x02%cd%x02%an <%ae>%x02%B", "HEAD"], (rec) => {
    const [sha, parents, date, author, ...rest] = rec.split("\x02");
    if (!author || date < SINCE) return;
    const body = rest.join("");
    const subject = body.split("\n", 1)[0];
    const c: Raw = {
      sha: own(sha), parents: parents ? own(parents).split(" ") : [], date: own(date), author: own(author.slice(0, 400)), subject: own(clip(subject)), pr: prOf(subject), branchTool: null, det: detect(author, body),
      key: body.length > 40 ? new Bun.CryptoHasher("sha1").update(author + "\n" + body.replace(/\(cherry picked from.*/g, "").trim()).digest("base64") : null,
    };
    if (c.parents.length > 1 && c.pr) { const t = body.split("\n").slice(1).find((l) => l.trim()); if (t) c.title = own(t.trim().slice(0, 160)); }
    all.set(c.sha, c); order.push(c); cap(order.length, LIMITS.commits, "commits");
  });
  onCount(order.length);
  const titles: Record<number, string> = {};
  // Walk the main line from oldest to newest. What a merge brought in belongs to that pull request.
  const main: Raw[] = [];
  for (let c = order.length ? all.get(order[0].sha) : undefined; c; c = all.get(c.parents[0])) main.push(c);
  const seen = new Set(main.map((c) => c.sha));
  for (const m of main.reverse()) {
    if (m.parents.length < 2) continue;
    const tool = toolOfBranch(m.subject);
    if (m.pr && m.title) titles[m.pr] = m.title;
    const stack = m.parents.slice(1);
    while (stack.length) {
      const c = all.get(stack.pop()!);
      if (!c || seen.has(c.sha)) continue;
      seen.add(c.sha);
      if (m.pr) c.pr = m.pr;
      c.branchTool = tool;
      stack.push(...c.parents);
    }
  }
  const shallow = existsSync(dir + "/shallow") ? new Set(readFileSync(dir + "/shallow", "utf8").split("\n")) : new Set<string>();
  const out: AgentCommit[] = [];
  let total = 0, bots = 0, stated = 0;
  const dup = new Set<string>();
  for (const c of order) {
    if (c.parents.length > 1 || shallow.has(c.sha)) continue;
    total++;
    if (/\[bot\]|-bot\b|\bbot@/i.test(c.author) && !detect(c.author, "")) bots++;
    if (/^Revert "/.test(c.subject)) continue;
    let det = c.det;
    c.branchTool ??= (c.pr && pulls[c.pr]) || null; // a squashed pull request: git lost the branch name, GitHub kept it
    if (!det && c.branchTool && !/\[bot\]/.test(c.author)) det = { marks: [{ tool: c.branchTool, model: null }], evidence: "branch", effort: null };
    if (!det) continue;
    // The same change cherry-picked or rebased twice is counted once.
    if (c.key && dup.has(c.key)) continue;
    if (c.key) dup.add(c.key);
    if (det.effort) stated++;
    out.push({ sha: c.sha, date: c.date, subject: c.subject.slice(0, 160), pr: c.pr, squash: /\(#\d+\)\s*$/.test(c.subject), det, lines: 0, files: 0 });
  }
  if (withSizes && out.length) {
    const by = new Map(out.map((c) => [c.sha, c]));
    const show = (onRecord: (rec: string) => void, shas: string[], ...rest: string[]) => each(["git", "-C", dir, "-c", "core.quotePath=false", "-c", "diff.renameLimit=200", "log", "--no-walk=unsorted", "--stdin", "--no-mailmap", ...rest], onRecord, { stdin: shas.join("\n") + "\n" });
    // The clone has no file contents yet. List the versions these commits touched and fetch exactly those, in bulk.
    const blobs = new Set<string>(), mixed = new Set<string>(); // mixed: commits that also touched a generated file
    const raw = await show((rec) => {
      const rows = rec.split("\n");
      for (const l of rows.slice(1)) {
        const m = l.match(/^:(\d+) (\d+) (\w+) (\w+) \w+\t(.*)$/);
        if (!m) continue;
        if (isGenerated(m[5])) { mixed.add(own(rows[0])); continue; }
        if (m[1][0] === "1" && m[1] !== "160000") blobs.add(own(m[3]));
        if (m[2][0] === "1" && m[2] !== "160000") blobs.add(own(m[4]));
      }
      cap(blobs.size, LIMITS.files, "files changed");
    }, [...by.keys()], "--raw", "--no-abbrev", "--no-renames", "--format=%x01%H");
    if (raw.code) throw new Error("listing changes failed: " + raw.err.slice(0, 200));
    const want = [...blobs];
    for (let i = 0; i < want.length; i += 40_000) {
      const f = await run(["git", "-C", dir, "-c", "fetch.negotiationAlgorithm=noop", "fetch", "-q", "origin", "--no-tags", "--no-write-fetch-head", "--filter=blob:none", "--stdin"], { stdin: want.slice(i, i + 40_000).join("\n") + "\n", timeout: 20 * 60_000 });
      if (f.code) throw new Error("fetch failed: " + f.err.slice(0, 200));
    }
    // Only the mixed commits need git to leave files out, so only they pay for the patterns; four at once.
    const size = (rec: string) => {
      const rows = rec.split("\n"), c = by.get(rows[0]); if (!c) return;
      for (const r of rows.slice(1)) {
        const [a, d, f] = r.split("\t");
        if (!f || a === "-") continue;
        c.lines += +a + +d; c.files++;
      }
    };
    const jobs = [show(size, [...by.keys()].filter((x) => !mixed.has(x)), "--numstat", "--format=%x01%H")];
    const rest = [...mixed], step = Math.ceil(rest.length / 4) || 1;
    for (let i = 0; i < rest.length; i += step) jobs.push(show(size, rest.slice(i, i + step), "--numstat", "--format=%x01%H", "--", ".", ...GENERATED));
    const sized = await Promise.all(jobs), bad = sized.find((r) => r.code);
    if (bad) throw new Error("numstat failed: " + bad.err.slice(0, 200));
  }
  const used = new Set(out.map((c) => c.pr));
  for (const k in titles) if (!used.has(+k)) delete titles[k];
  return { commits: out, total, bots, stated, titles };
}

export async function clone(repo: string, dir: string, timeout = 40 * 60_000) {
  const r = await run(["git", "-c", "protocol.version=2", "clone", "-q", "--bare", "--single-branch", "--no-tags", "--filter=blob:none", `--shallow-since=${SINCE}`, `https://github.com/${repo}.git`, dir], { timeout });
  if (r.code === 0) return "ok" as const;
  if (/shallow info: 4|no commits selected/.test(r.err)) return "quiet" as const; // nothing landed since January 2025
  if (/not found|could not read Username|Authentication/i.test(r.err)) return "missing" as const;
  throw new Error(r.err.slice(0, 300) || "clone timed out");
}

// How big the codebase is today. Agents read more before they write in a big one, and the estimate allows for it.
export async function countFiles(dir: string): Promise<number | undefined> {
  const r = await run(["git", "-C", dir, "ls-tree", "-r", "--name-only", "HEAD"], { timeout: 5 * 60_000 });
  return r.code === 0 ? r.out.split("\n").filter(Boolean).length || undefined : undefined;
}
