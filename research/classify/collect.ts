// bun research/classify/collect.ts <positive|negative> <repos.json> <out.jsonl> [per repo]
// Builds a known-answer set for an "agent wrote this?" classifier, from public repos.
//   positive: commits that Entire stamped as made in an agent session but that carry no mark our scanner reads.
//             These are exactly the commits a classifier would have to find.
//   negative: commits from 2021 and 2022, before coding agents, in repos of the ranking. People wrote these.
//   modern:   in the same repos as the positives, commits made after the repo's first Entire stamp that carry neither a
//             stamp nor a mark. Mostly people's work in the same repos and months, so the test isn't old code against new.
//   policy:   commits since 2025 in projects whose rules forbid AI-written code (QEMU, Zig, Servo, NetBSD, Gentoo, Asahi).
//             People's work from the same months as the positives, in large established projects like the ranked ones.
//   marked:   commits since 2025 in ranked repos that carry an agent's mark, with the mark removed. Agent work in large
//             established projects, to check the classifier finds agents and not just young repos.
// Each record has what a classifier may see: the message without its trailers, the files with lines added and removed,
// and the start of the diff. Authors, dates and trailers are left out, because they would give the answer away.
import { detect } from "../../src/detect";
import { isGenerated, run } from "../../src/git";
import { appendFileSync, existsSync, rmSync, readFileSync } from "node:fs";

const [kind, reposFile, outFile, perArg] = process.argv.slice(2);
const PER = +(perArg ?? 40), positive = kind === "positive", modern = kind === "modern", policy = kind === "policy", marked = kind === "marked";
const repos: string[] = JSON.parse(readFileSync(reposFile, "utf8"));
const done = new Set(existsSync(outFile) ? readFileSync(outFile, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l).repo) : []);
const WORK = process.env.WORK_DIR ?? "/data/workspace/cls/work";

// Trailers (Co-authored-by, Signed-off-by, Entire-Checkpoint, Change-Id ...) and agent footers say who wrote it: drop them.
export function clean(body: string) {
  const lines = body.replace(/\r/g, "").split("\n");
  while (lines.length && (/^\s*$/.test(lines.at(-1)!) || /^[A-Za-z][\w-]*:\s?\S/.test(lines.at(-1)!))) lines.pop();
  return lines.filter((l) => !/generated with|co-?authored|entire-checkpoint|claude|codex|copilot|cursor|devin/i.test(l)).join("\n").trim();
}
const shuffle = <T>(a: T[], seed = 7) => { let s = seed; for (let i = a.length - 1; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

for (const repo of repos) {
  if (done.has(repo)) continue;
  const dir = `${WORK}/${repo.replace("/", "__")}`;
  rmSync(dir, { recursive: true, force: true });
  const since = positive || modern || policy || marked ? "2025-01-01" : "2021-01-01";
  const c = await run(["git", "clone", "-q", "--bare", "--single-branch", "--no-tags", "--filter=blob:none", `--shallow-since=${since}`, `https://github.com/${repo}.git`, dir], { timeout: 15 * 60_000 });
  if (c.code) { console.log(repo, "clone failed", c.err.slice(0, 120)); continue; }
  const log = await run(["git", "-C", dir, "log", "--no-mailmap", "--no-merges", ...(positive || modern || policy || marked ? [] : ["--until=2022-12-31"]), "--format=%x01%H%x02%an <%ae>%x02%B", "HEAD"]);
  const pick: { sha: string; body: string }[] = [];
  const recs = log.out.split("\x01").slice(1), first = recs.map((r) => /Entire-Checkpoint:/.test(r)).lastIndexOf(true); // log is newest first
  for (const [i, rec] of recs.entries()) {
    if (modern && (first < 0 || i > first)) continue;
    const [sha, author, ...rest] = rec.split("\x02"), body = rest.join("");
    if (/\[bot\]|-bot\b|bot@|dependabot|renovate|github-actions/i.test(author) || /^Revert "|^Merge /.test(body)) continue;
    if (marked ? !detect(author, body) || /\[bot\]|copilot-swe|cursoragent|devin-ai|google-labs-jules/i.test(author)
      : positive ? !/Entire-Checkpoint:/.test(body) || detect(author, body) : detect(author, body) || /Entire-Checkpoint:/.test(body)) continue;
    if (clean(body).length < 3) continue;
    pick.push({ sha, body });
  }
  const chosen = shuffle(pick).slice(0, PER);
  if (!chosen.length) { console.log(repo, "nothing to take"); rmSync(dir, { recursive: true, force: true }); continue; }
  // Fetch only the file versions these commits touched, in one go, then read their diffs.
  const raw = await run(["git", "-C", dir, "log", "--no-walk=unsorted", "--stdin", "--raw", "--no-abbrev", "--no-renames", "--format=%x01%H"], { stdin: chosen.map((x) => x.sha).join("\n") + "\n" });
  const blobs = new Set<string>();
  for (const l of raw.out.split("\n")) { const m = l.match(/^:(\d+) (\d+) (\w+) (\w+) \w+\t(.*)$/); if (!m || isGenerated(m[5])) continue; if (m[1][0] === "1") blobs.add(m[3]); if (m[2][0] === "1") blobs.add(m[4]); }
  blobs.delete("0".repeat(40));
  if (blobs.size) await run(["git", "-C", dir, "-c", "fetch.negotiationAlgorithm=noop", "fetch", "-q", "origin", "--no-tags", "--no-write-fetch-head", "--filter=blob:none", "--stdin"], { stdin: [...blobs].join("\n") + "\n", timeout: 15 * 60_000 });
  let n = 0;
  for (const x of chosen) {
    const ns = await run(["git", "-C", dir, "-c", "core.quotePath=false", "show", "--no-renames", "--numstat", "--format=", x.sha]);
    const files = ns.out.split("\n").filter(Boolean).map((l) => l.split("\t")).filter(([, , p]) => p && !isGenerated(p)).map(([a, d, p]) => [p, a === "-" ? 0 : +a, d === "-" ? 0 : +d] as [string, number, number]);
    if (!files.length) continue;
    const patch = await run(["git", "-C", dir, "-c", "core.quotePath=false", "show", "--no-renames", "--format=", "--unified=1", x.sha, "--", ".", ...files.slice(0, 40).map(([p]) => p)], { timeout: 60_000 });
    const diff = patch.out.split("\n").filter((l) => !/^(index |diff --git|--- |\+\+\+ )/.test(l)).slice(0, 160).map((l) => l.slice(0, 200)).join("\n");
    appendFileSync(outFile, JSON.stringify({ repo, sha: x.sha, agent: positive || marked, message: clean(x.body).slice(0, 2000), files: files.slice(0, 40), lines: files.reduce((a, [, ad, de]) => a + ad + de, 0), diff }) + "\n");
    n++;
  }
  console.log(repo, n);
  rmSync(dir, { recursive: true, force: true });
}
