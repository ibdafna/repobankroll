// Reads a repo's history since January 2025 and returns every landed commit an agent signed.
import { detect, toolOfBranch, type Detection } from "./detect";
import { readFileSync, existsSync } from "node:fs";
import { spawnGit, cap, check, breathe, LIMITS, inGuard, timed } from "./limits";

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
// Plain checks and no regular expression, because someone else chose these names and a long one can make a pattern take minutes.
const NAMES = FILES.map((f) => { const word = f.replaceAll("*", ""); return !f.startsWith("*") ? (n: string) => n === word : f.endsWith("*") ? (n: string) => n.includes(word) : (n: string) => n.endsWith(word); });
export function isGenerated(path: string) {
  const parts = path.replace(/^"|"$/g, "").toLowerCase().split("/"), name = parts.pop()!;
  return parts.some((d) => DIRS.includes(d)) || NAMES.some((is) => is(name));
}

export async function run(args: string[], opts: { stdin?: string; timeout?: number; env?: Record<string, string>; max?: number; onLine?: (line: string) => void } = {}) {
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
  try { for await (const chunk of p.out) { cap((total += chunk.length), LIMITS.output, "the history's size"); take(dec.decode(chunk, { stream: true })); await breathe(); } } catch (e) { p.kill(); throw e; }
  take(dec.decode()); if (open) onRecord(held.join(""));
  const code = await p.done; check();
  return { err: await p.err, code };
}
const own = (s: string) => Buffer.from(s).toString(); // a copy, so a short piece doesn't keep the whole output in memory

// One commit as git log prints it: id, then `more` (its parents), date, author, message, with \x02 between. A message can hold these marks and pass for a commit
// of its own, so the first parts must look like what git writes. Only the start and end of a very long message are kept: the marks we read are there.
const HEAD = /^([0-9a-f]{40}|[0-9a-f]{64})\x02([0-9a-f ]{0,65000})\x02(\d{4}-\d\d-\d\d)\x02/, LONG = 65_536;
export function commitOf(rec: string) {
  const h = rec.match(HEAD), at = h ? rec.indexOf("\x02", h[0].length) : -1; if (!h || at < 0) return null;
  const body = rec.length - at > 2 * LONG ? rec.slice(at + 1, at + LONG) + "\n" + rec.slice(-LONG) : rec.slice(at + 1);
  return { sha: h[1], parents: h[2], date: h[3], author: rec.slice(h[0].length, Math.min(at, h[0].length + 400)), body };
}

const clip = (s: string) => (s.length > 400 ? s.slice(0, 200) + s.slice(-200) : s); // the pull request number sits at one end or the other
const prOf = (s: string) => +(s.match(/\(#(\d+)\)\s*$/)?.[1] ?? s.match(/^(?:Merge pull request|Auto merge of|Rollup merge of) #(\d+)/)?.[1] ?? 0) || null;

type Raw = { sha: string; parents: string[]; date: string; bot: boolean; app: boolean; subject: string; pr: number | null; branchTool: string | null; det: ReturnType<typeof detect>; key: string | null; title?: string };

type Pulls = Record<number, string>;
// Someone is watching a visitor's scan: `found` says how many commits there are and how many an agent signed, then `sized` hands over the signed ones as their sizes are known.
export type Watch = { found?: (commits: number, signed: number) => void; sized?: (batch: AgentCommit[]) => void };
export async function readHistory(dir: string, withSizes = true, watch: Watch = {}, pulls: Pulls | ((prs: number[]) => Promise<Pulls>) = {}): Promise<History> { // pulls: the tool behind a pull request, by its branch name. Or how to look that up for the ones that matter
  const all = new Map<string, Raw>();
  const order: Raw[] = [];
  const log = await each(["git", "-C", dir, "-c", "core.quotePath=false", "log", "--no-mailmap", "--date=short", "--format=%x01%H%x02%P%x02%cd%x02%an <%ae>%x02%B", "HEAD"], (rec) => {
    const r = commitOf(rec); if (!r || r.date < SINCE) return;
    const { sha, parents, date, author, body } = r;
    const subject = body.split("\n", 1)[0];
    const c: Raw = {
      sha: own(sha), parents: parents ? own(parents).split(" ") : [], date: own(date), bot: /\[bot\]|-bot\b|\bbot@/i.test(author) && !detect(author, ""), app: /\[bot\]/.test(author), subject: own(clip(subject)), pr: prOf(subject), branchTool: null, det: detect(author, body),
      key: body.length > 40 ? new Bun.CryptoHasher("sha1").update(author + "\n" + body.replace(/\(cherry picked from.*/g, "").trim()).digest("base64") : null,
    };
    if (c.parents.length > 1 && c.pr) { const t = body.split("\n").slice(1).find((l) => l.trim()); if (t) c.title = own(t.trim().slice(0, 160)); }
    all.set(c.sha, c); order.push(c); cap(order.length, LIMITS.commits, "commits");
  });
  if (log.code) throw new Error("reading the history failed: " + log.err.slice(0, 200)); // half a history would pass for a small bill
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
  const by = typeof pulls !== "function" ? pulls : await pulls([...new Set(order.flatMap((c) => (c.pr && !c.det && !c.branchTool && !c.app && c.parents.length < 2 ? [c.pr] : [])))]);
  const out: AgentCommit[] = [];
  let total = 0, bots = 0, stated = 0;
  const dup = new Set<string>();
  for (const c of order) {
    if (c.parents.length > 1 || shallow.has(c.sha)) continue;
    total++;
    if (c.bot) bots++;
    if (/^Revert "/.test(c.subject)) continue;
    let det = c.det;
    c.branchTool ??= (c.pr && by[c.pr]) || null; // a squashed pull request: git lost the branch name, GitHub kept it
    if (!det && c.branchTool && !c.app) det = { marks: [{ tool: c.branchTool, model: null }], evidence: "branch", effort: null };
    if (!det) continue;
    // The same change cherry-picked or rebased twice is counted once.
    if (c.key && dup.has(c.key)) continue;
    if (c.key) dup.add(c.key);
    if (det.effort) stated++;
    out.push({ sha: c.sha, date: c.date, subject: c.subject.slice(0, 160), pr: c.pr, squash: /\(#\d+\)\s*$/.test(c.subject), det, lines: 0, files: 0 });
  }
  watch.found?.(order.length, out.length);
  if (withSizes && out.length) {
    const byId = new Map(out.map((c) => [c.sha, c]));
    const show = (onRecord: (rec: string) => void, shas: string[], ...rest: string[]) => each(["git", "-C", dir, "-c", "core.quotePath=false", "-c", "diff.renameLimit=200", "log", "--no-walk=unsorted", "--stdin", "--no-mailmap", ...rest], onRecord, { stdin: shas.join("\n") + "\n" });
    // The clone has no file contents yet. List the versions these commits touched and fetch exactly those, in bulk.
    // One pull request's commits are priced as one change, so they stay together, and a batch can be priced by itself.
    const groups = new Map<unknown, AgentCommit[]>(); for (const c of out) { const k = c.pr && !c.squash ? c.pr : c.sha, g = groups.get(k); if (g) g.push(c); else groups.set(k, [c]); }
    const line = [...groups.values()].flat(), needs = new Map<string, string[]>(); // needs: the versions a commit is the first in line to touch
    const blobs = new Set<string>(), mixed = new Set<string>(); // mixed: commits that also touched a generated file
    const raw = await show((rec) => {
      const rows = rec.split("\n"), mine: string[] = [], want = (b: string) => { if (!blobs.has(b)) { b = own(b); blobs.add(b); mine.push(b); } };
      for (const l of rows.slice(1)) {
        const m = l.match(/^:(\d+) (\d+) (\w+) (\w+) \w+\t(.*)$/);
        if (!m) continue;
        if (isGenerated(m[5])) { mixed.add(own(rows[0])); continue; }
        if (m[1][0] === "1" && m[1] !== "160000") want(m[3]);
        if (m[2][0] === "1" && m[2] !== "160000") want(m[4]);
      }
      if (mine.length) needs.set(own(rows[0]), mine);
      cap(blobs.size, LIMITS.files, "files changed");
    }, line.map((c) => c.sha), "--raw", "--no-abbrev", "--no-renames", "--format=%x01%H");
    if (raw.code) throw new Error("listing changes failed: " + raw.err.slice(0, 200));
    // Only the mixed commits need git to leave files out, so only they pay for the patterns; four at once.
    const size = (rec: string) => {
      const rows = rec.split("\n"), c = byId.get(rows[0]); if (!c) return;
      for (const r of rows.slice(1)) {
        const [a, d, f] = r.split("\t");
        if (!f || a === "-") continue;
        c.lines += +a + +d; c.files++;
      }
    };
    const measure = async (batch: AgentCommit[]) => {
      const shas = batch.map((c) => c.sha), clean = shas.filter((x) => !mixed.has(x)), rest = shas.filter((x) => mixed.has(x)), step = Math.ceil(rest.length / 4) || 1;
      const jobs = clean.length ? [show(size, clean, "--numstat", "--format=%x01%H")] : [];
      for (let i = 0; i < rest.length; i += step) jobs.push(show(size, rest.slice(i, i + step), "--numstat", "--format=%x01%H", "--", ".", ...GENERATED));
      const bad = (await Promise.all(jobs)).find((r) => r.code);
      if (bad) throw new Error("numstat failed: " + bad.err.slice(0, 200));
      watch.sized?.(batch);
    };
    // With someone watching, start with a small batch so the first dollars show soon, then larger ones, since each download has a cost of its own.
    // One batch is measured while the next downloads.
    let measuring: Promise<void> = Promise.resolve(), files = watch.sized ? 400 : Infinity;
    for (let i = 0; i < line.length; files = Math.min(files * 1.6, 6000)) {
      const batch: AgentCommit[] = [], want: string[] = [];
      while (i < line.length && (!batch.length || want.length < files) && (!watch.sized || batch.length < 600)) {
        const g = line[i].pr && !line[i].squash ? groups.get(line[i].pr)! : [line[i]];
        for (const c of g) { batch.push(c); for (const b of needs.get(c.sha) ?? []) want.push(b); } i += g.length;
      }
      await Promise.all([getFiles(dir, want), measuring]);
      measuring = measure(batch); measuring.catch(() => {}); // a failure is thrown where it is awaited
    }
    await measuring;
  }
  const used = new Set(out.map((c) => c.pr));
  for (const k in titles) if (!used.has(+k)) delete titles[k];
  return { commits: out, total, bots, stated, titles };
}

// The versions of files we need and don't have yet. GitHub now and then answers one such request very slowly while the next is quick, so for a
// visitor a slow one is dropped and asked again.
export async function getFiles(dir: string, want: string[]) {
  const waits = inGuard() ? [45, 90, 240] : [20 * 60];
  for (let i = 0; i < want.length; i += 40_000) for (let k = 0; ; k++) {
    const f = await timed("files", () => run(["git", "-C", dir, "-c", "http.lowSpeedTime=20", "-c", "fetch.negotiationAlgorithm=noop", "fetch", "-q", "origin", "--no-tags", "--no-write-fetch-head", "--filter=blob:none", "--stdin"], { stdin: want.slice(i, i + 40_000).join("\n") + "\n", timeout: waits[k] * 1000 }));
    if (!f.code) break; if (k + 1 >= waits.length) throw new Error("fetch failed: " + f.err.slice(0, 200));
    await timed("retries", () => Bun.sleep(500));
  }
}

export async function clone(repo: string, dir: string, onShare?: (share: number) => void, timeout = 40 * 60_000) {
  // Git says how far along it is: most of the wait is receiving, the rest is unpacking what it got.
  const onLine = onShare && ((l: string) => { const m = l.match(/^(Receiving objects|Resolving deltas):\s+(\d+)%/); if (m) onShare(m[1][2] === "c" ? +m[2] * 0.008 : 0.8 + +m[2] * 0.002); });
  const r = await run(["git", "-c", "protocol.version=2", "clone", onLine ? "--progress" : "-q", "--bare", "--single-branch", "--no-tags", "--filter=blob:none", `--shallow-since=${SINCE}T00:00:00Z`, `https://github.com/${repo}.git`, dir], { timeout, onLine });
  if (r.code === 0) {
    if ((await run(["git", "-C", dir, "rev-parse", "-q", "--verify", "HEAD"])).code) return "quiet" as const; // a repo with no commits at all
    await reachBack(dir); return "ok" as const;
  }
  if (/shallow info: 4|no commits selected/.test(r.err)) return "quiet" as const; // nothing landed since January 2025
  if (/not found|could not read Username|Authentication/i.test(r.err)) return "missing" as const;
  throw new Error(r.err.slice(0, 300) || "clone timed out");
}

// The oldest commits copied have no parent here, so git can't tell what they changed and they aren't counted. One more layer behind them fixes that, and is itself too old to count.
// Without it the oldest work would be missing from the figure and nobody would know, so a scan that can't get it fails instead.
export async function reachBack(dir: string) {
  if (!existsSync(dir + "/shallow")) return;
  let r; for (let k = 0; k < 2; k++) { r = await run(["git", "-C", dir, "fetch", "-q", "origin", "--no-tags", "--no-write-fetch-head", "--filter=blob:none", "--deepen=1"], { timeout: 5 * 60_000 }); check(); if (!r.code) return; await Bun.sleep(1000); }
  throw new Error(`oldest commits not copied: ${r!.err.slice(0, 200)}`);
}

// How big the codebase is today. Agents read more before they write in a big one, and the estimate allows for it.
export async function countFiles(dir: string): Promise<number | undefined> {
  // Counted as git lists them, and only up to a million: a tiny repo can be built to list billions.
  const p = spawnGit(["git", "-C", dir, "ls-tree", "-r", "--name-only", "HEAD"], { timeout: 5 * 60_000 }); let n = 0, bytes = 0;
  for await (const c of p.out) { for (let i = c.indexOf(10); i >= 0; i = c.indexOf(10, i + 1)) n++; if (n > 1e6 || (bytes += c.length) > 500e6) { p.kill(); break; } await breathe(); }
  const code = await p.done; check(); return code === 0 || n > 1e6 ? n || undefined : undefined;
}
