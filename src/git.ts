// Reads a repo's history since January 2025 and returns every landed commit an agent signed.
import { detect, toolOfBranch, type Detection } from "./detect";
import { readFileSync, existsSync } from "node:fs";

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

export async function run(args: string[], opts: { stdin?: string; timeout?: number } = {}) {
  const p = Bun.spawn(args, {
    stdin: opts.stdin !== undefined ? new Blob([opts.stdin]) : "ignore", stdout: "pipe", stderr: "pipe",
    env: { PATH: process.env.PATH!, HOME: "/nonexistent", GIT_TERMINAL_PROMPT: "0", GIT_CONFIG_NOSYSTEM: "1", LC_ALL: "C.UTF-8" },
  });
  const t = opts.timeout ? setTimeout(() => p.kill(9), opts.timeout) : null;
  const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
  const code = await p.exited;
  if (t) clearTimeout(t);
  return { out, err, code };
}

const prOf = (s: string) => +(s.match(/\(#(\d+)\)\s*$/)?.[1] ?? s.match(/^(?:Merge pull request|Auto merge of|Rollup merge of) #(\d+)/)?.[1] ?? 0) || null;

type Raw = { sha: string; parents: string[]; date: string; author: string; subject: string; body: string; pr: number | null; branchTool: string | null };

export async function readHistory(dir: string, withSizes = true, onCount: (n: number) => void = () => {}, pulls: Record<number, string> = {}): Promise<History> {
  const log = await run(["git", "-C", dir, "-c", "core.quotePath=false", "log", "--no-mailmap", "--date=short", "--format=%x01%H%x02%P%x02%cd%x02%an <%ae>%x02%B", "HEAD"]);
  const all = new Map<string, Raw>();
  const order: Raw[] = [];
  for (const rec of log.out.split("\x01").slice(1)) {
    const [sha, parents, date, author, ...rest] = rec.split("\x02");
    if (!author || date < SINCE) continue;
    const body = rest.join("");
    const subject = body.split("\n", 1)[0];
    const c: Raw = { sha, parents: parents ? parents.split(" ") : [], date, author, subject, body, pr: prOf(subject), branchTool: null };
    all.set(sha, c); order.push(c);
  }
  onCount(order.length);
  const titles: Record<number, string> = {};
  // Walk the main line from oldest to newest. What a merge brought in belongs to that pull request.
  const main: Raw[] = [];
  for (let c = order.length ? all.get(order[0].sha) : undefined; c; c = all.get(c.parents[0])) main.push(c);
  const seen = new Set(main.map((c) => c.sha));
  for (const m of main.reverse()) {
    if (m.parents.length < 2) continue;
    const tool = toolOfBranch(m.subject), title = m.body.split("\n").slice(1).find((l) => l.trim());
    if (m.pr && title) titles[m.pr] = title.trim().slice(0, 160);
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
    let det = detect(c.author, c.body);
    c.branchTool ??= (c.pr && pulls[c.pr]) || null; // a squashed pull request: git lost the branch name, GitHub kept it
    if (!det && c.branchTool && !/\[bot\]/.test(c.author)) det = { marks: [{ tool: c.branchTool, model: null }], evidence: "branch", effort: null };
    if (!det) continue;
    // The same change cherry-picked or rebased twice is counted once.
    const key = c.author + "\n" + c.body.replace(/\(cherry picked from.*/g, "").trim();
    if (c.body.length > 40 && dup.has(key)) continue;
    dup.add(key);
    if (det.effort) stated++;
    out.push({ sha: c.sha, date: c.date, subject: c.subject.slice(0, 160), pr: c.pr, squash: /\(#\d+\)\s*$/.test(c.subject), det, lines: 0, files: 0 });
  }
  if (withSizes && out.length) {
    const by = new Map(out.map((c) => [c.sha, c]));
    const show = (shas: string[], ...rest: string[]) => run(["git", "-C", dir, "-c", "core.quotePath=false", "-c", "diff.renameLimit=200", "log", "--no-walk=unsorted", "--stdin", "--no-mailmap", ...rest], { stdin: shas.join("\n") + "\n" });
    // The clone has no file contents yet. List the versions these commits touched and fetch exactly those, in bulk.
    const blobs = new Set<string>(), mixed = new Set<string>(); // mixed: commits that also touched a generated file
    const raw = await show([...by.keys()], "--raw", "--no-abbrev", "--no-renames", "--format=%x01%H");
    if (raw.code) throw new Error("listing changes failed: " + raw.err.slice(0, 200));
    for (const rec of raw.out.split("\x01").slice(1)) {
      const rows = rec.split("\n");
      for (const l of rows.slice(1)) {
        const m = l.match(/^:(\d+) (\d+) (\w+) (\w+) \w+\t(.*)$/);
        if (!m) continue;
        if (isGenerated(m[5])) { mixed.add(rows[0]); continue; }
        if (m[1][0] === "1" && m[1] !== "160000") blobs.add(m[3]);
        if (m[2][0] === "1" && m[2] !== "160000") blobs.add(m[4]);
      }
    }
    const want = [...blobs];
    for (let i = 0; i < want.length; i += 40_000) {
      const f = await run(["git", "-C", dir, "-c", "fetch.negotiationAlgorithm=noop", "fetch", "-q", "origin", "--no-tags", "--no-write-fetch-head", "--filter=blob:none", "--stdin"], { stdin: want.slice(i, i + 40_000).join("\n") + "\n", timeout: 20 * 60_000 });
      if (f.code) throw new Error("fetch failed: " + f.err.slice(0, 200));
    }
    // Only the mixed commits need git to leave files out, so only they pay for the patterns; four at once.
    const jobs = [show([...by.keys()].filter((x) => !mixed.has(x)), "--numstat", "--format=%x01%H")];
    const rest = [...mixed], step = Math.ceil(rest.length / 4) || 1;
    for (let i = 0; i < rest.length; i += step) jobs.push(show(rest.slice(i, i + step), "--numstat", "--format=%x01%H", "--", ".", ...GENERATED));
    const sized = await Promise.all(jobs), bad = sized.find((r) => r.code);
    if (bad) throw new Error("numstat failed: " + bad.err.slice(0, 200));
    for (const rec of sized.flatMap((r) => r.out.split("\x01").slice(1))) {
      const rows = rec.split("\n"), c = by.get(rows[0]); if (!c) continue;
      for (const r of rows.slice(1)) {
        const [a, d, f] = r.split("\t");
        if (!f || a === "-") continue;
        c.lines += +a + +d; c.files++;
      }
    }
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
