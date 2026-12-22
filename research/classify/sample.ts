// bun research/classify/sample.ts <outDir> <shard> <shards> [per repo] [only repo ...]
// Takes a random sample of the commits since 2025 that the ranking counts as nobody's agent work, to classify them.
// <outDir>/<shard>.jsonl gets the commits, in the shape collect.ts writes, plus the date (for pricing; never sent out).
// <outDir>/<shard>.pop.jsonl gets one line per repo: how many such commits there are, so a sample's share can be scaled up.
// A stopped run carries on: a repo is done once its population line is written.
import { detect } from "../../src/detect";
import { isGenerated, run } from "../../src/git";
import { clean } from "./collect_clean";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
const [out, shardA, shardsA, perA, ...only] = process.argv.slice(2), shard = +shardA, shards = +shardsA, PER = +(perA ?? 200);
const scans = new URL("../../data/scans/", import.meta.url).pathname, WORK = `${out}/work-${shard}`;
mkdirSync(WORK, { recursive: true });
const jl = (f: string) => (existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return {}; } }) : []);
const file = `${out}/${shard}.jsonl`, popFile = `${out}/${shard}.pop.jsonl`, done = new Set(jl(popFile).map((r) => r.repo));
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const env = { ...process.env, GIT_NO_LAZY_FETCH: "1", GIT_TERMINAL_PROMPT: "0" };
const git = async (dir: string, args: string[], stdin?: string) => { // never fetches a missing file one at a time, nor needs .gitattributes (hence the empty tree)
  const p = Bun.spawn(["git", "-C", dir, "--attr-source=4b825dc642cb6eb9a060e54bf8d69288fbee4904", "-c", "core.quotePath=false", ...args], { stdin: stdin ? new Blob([stdin]) : "ignore", stdout: "pipe", stderr: "ignore", env, timeout: 120_000 });
  const o = await new Response(p.stdout).text(); return { code: await p.exited, out: o };
};
for (const [i, name] of readdirSync(scans).filter((f) => f.endsWith(".json.gz")).sort().entries()) {
  if (i % shards !== shard) continue;
  const scan = JSON.parse(new TextDecoder().decode(Bun.gunzipSync(readFileSync(scans + name)))), repo: string = scan.repo;
  if (done.has(repo) || (only.length && !only.includes(repo))) continue;
  try { await one(repo, scan); } catch (e) { console.log(repo, "gave up:", String(e).slice(0, 200)); rmSync(`${WORK}/${repo.replace("/", "__")}`, { recursive: true, force: true }); }
}
async function one(repo: string, scan: any) {
  const t = Date.now(), counted = new Set(scan.commits.map((c: any) => c.sha)), dir = `${WORK}/${repo.replace("/", "__")}`;
  const end = (o: object) => { appendFileSync(popFile, JSON.stringify({ repo, ...o, sec: Math.round((Date.now() - t) / 1000) }) + "\n"); console.log(repo, JSON.stringify(o)); rmSync(dir, { recursive: true, force: true }); };
  rmSync(dir, { recursive: true, force: true });
  const c = await run(["git", "clone", "-q", "--bare", "--single-branch", "--no-tags", "--filter=blob:none", "--shallow-since=2025-01-01", `https://github.com/${repo}.git`, dir], { timeout: 25 * 60_000 });
  if (c.code) { if (/no commits selected|shallow/i.test(c.err)) end({ eligible: 0, took: 0 }); else console.log(repo, "clone failed", c.err.slice(0, 160)); rmSync(dir, { recursive: true, force: true }); return; }
  const log = await run(["git", "-C", dir, "log", "--no-mailmap", "--no-merges", "--since=2025-01-01", "--format=%x01%H%x02%cs%x02%an <%ae>%x02%B", "HEAD"], { timeout: 5 * 60_000 });
  // The oldest commits kept have no parent here, so git would show the whole project as their change.
  const edge = new Set(existsSync(dir + "/shallow") ? readFileSync(dir + "/shallow", "utf8").split("\n") : []);
  const pick: { sha: string; date: string; body: string }[] = [], months: Record<string, number> = {};
  for (const rec of log.out.split("\x01").slice(1)) {
    const [sha, date, author, ...rest] = rec.split("\x02"), body = rest.join("\x02");
    if (author === undefined || edge.has(sha) || counted.has(sha) || /\[bot\]|-bot\b|bot@|dependabot|renovate|github-actions/i.test(author) || /^Revert "|^Merge /.test(body) || detect(author, body)) continue;
    pick.push({ sha, date, body }); months[date.slice(0, 7)] = (months[date.slice(0, 7)] ?? 0) + 1;
  }
  for (let k = pick.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [pick[k], pick[j]] = [pick[j], pick[k]]; }
  const chosen = pick.slice(0, PER);
  if (!chosen.length) { end({ eligible: 0, took: 0 }); return; }
  const raw = await git(dir, ["log", "--no-mailmap", "--no-walk=unsorted", "--stdin", "--raw", "--no-abbrev", "--no-renames", "--format=%x01%H"], chosen.map((x) => x.sha).join("\n") + "\n");
  if (raw.code) { console.log(repo, "git log failed", raw.code); rmSync(dir, { recursive: true, force: true }); return; }
  const blobs = new Set<string>(), paths = new Map<string, string[]>();
  for (const rec of raw.out.split("\x01").slice(1)) {
    const [sha, ...ls] = rec.split("\n"), ps: string[] = [], bs: string[] = [];
    for (const l of ls) { const m = l.match(/^:(\d+) (\d+) (\w+) (\w+) \w+\t(.*)$/); if (!m || isGenerated(m[5])) continue; ps.push(m[5]); if (/^1[02]/.test(m[1])) bs.push(m[3]); if (/^1[02]/.test(m[2])) bs.push(m[4]); }
    paths.set(sha.trim(), ps); if (ps.length <= 400) bs.forEach((b) => blobs.add(b)); // a sweeping rename or import tells little and costs a lot to fetch
  }
  blobs.delete("0".repeat(40));
  if (blobs.size) await run(["git", "-C", dir, "-c", "fetch.negotiationAlgorithm=noop", "fetch", "-q", "origin", "--no-tags", "--no-write-fetch-head", "--filter=blob:none", "--stdin"], { stdin: [...blobs].join("\n") + "\n", timeout: 20 * 60_000 });
  let took = 0, none = 0, big = 0, failed = 0; const lines: string[] = [];
  for (const x of chosen) {
    const ps = paths.get(x.sha) ?? []; if (!ps.length) { none++; continue; } if (ps.length > 400) { big++; continue; }
    const spec = ps.map((p) => ":(literal)" + p), ns = await git(dir, ["show", "--no-mailmap", "--no-renames", "--numstat", "--format=", x.sha, "--", ...spec]);
    if (ns.code) { failed++; continue; }
    const files = ns.out.split("\n").filter(Boolean).map((l) => l.split("\t")).map(([a, d, p]) => [p, a === "-" ? 0 : +a, d === "-" ? 0 : +d]);
    const patch = await git(dir, ["show", "--no-mailmap", "--no-renames", "--format=", "--unified=1", x.sha, "--", ...spec.slice(0, 40)]);
    const diff = patch.out.split("\n").filter((l) => !/^(index |diff --git|--- |\+\+\+ )/.test(l)).slice(0, 160).map((l) => l.slice(0, 200)).join("\n");
    lines.push(JSON.stringify({ repo, sha: x.sha, date: x.date, message: clean(x.body).slice(0, 2000), files: files.slice(0, 40), nfiles: files.length, lines: files.reduce((a, f) => a + (f[1] as number) + (f[2] as number), 0), diff })); took++;
  }
  if (lines.length) appendFileSync(file, lines.join("\n") + "\n");
  end({ eligible: pick.length, took, none, big, failed, months });
}
