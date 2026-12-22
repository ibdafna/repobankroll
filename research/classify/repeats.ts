// bun research/classify/repeats.ts <out.jsonl> <jobs>   Counts repeats among the unmarked commits of every ranked repo.
// The ranking counts a change cherry-picked or rebased twice once, by author and message; the sample's population did not.
// Also writes the ids of the commits, so history that two ranked repos share (a fork and its source) can be found.
import { detect } from "../../src/detect";
import { each, run } from "../../src/git";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
const [out, jobsA] = process.argv.slice(2), S = new URL("../../data/scans/", import.meta.url).pathname, W = "/data/workspace/try/rep"; mkdirSync(W, { recursive: true });
const done = new Set(existsSync(out) ? readFileSync(out, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l).repo) : []), list = readdirSync(S).filter((f) => f.endsWith(".json.gz")).sort();
async function one(f: string) {
  const scan = JSON.parse(new TextDecoder().decode(Bun.gunzipSync(readFileSync(S + f)))), repo: string = scan.repo; if (done.has(repo)) return;
  const dir = `${W}/${repo.replace("/", "__")}`; rmSync(dir, { recursive: true, force: true });
  const c = await run(["git", "clone", "-q", "--bare", "--single-branch", "--no-tags", "--filter=tree:0", "--shallow-since=2025-01-01", `https://github.com/${repo}.git`, dir], { timeout: 10 * 60_000 });
  if (c.code) { console.log(repo, "failed", c.err.slice(0, 90)); rmSync(dir, { recursive: true, force: true }); return; }
  const edge = new Set(existsSync(dir + "/shallow") ? readFileSync(dir + "/shallow", "utf8").split("\n") : []), counted = new Set(scan.commits.map((x: any) => x.sha)), keys = new Set<string>(), rows: { sha: string; key: string }[] = [], ids: string[] = [];
  const h = (s: string) => new Bun.CryptoHasher("sha1").update(s).digest("base64").slice(0, 16);
  let eligible = 0, unique = 0;
  await each(["git", "-C", dir, "log", "--no-mailmap", "--no-merges", "--since=2025-01-01", "--format=%x01%H%x02%an <%ae>%x02%B", "HEAD"], (rec) => {
    const [sha, author, ...rest] = rec.split("\x02"), body = rest.join("\x02"); if (author === undefined || edge.has(sha)) return;
    const key = body.length > 40 ? h(author + "\n" + body.replace(/\(cherry picked from.*/g, "").trim()) : "";
    if (counted.has(sha)) { if (key) keys.add(key); return; }
    if (/\[bot\]|-bot\b|bot@|dependabot|renovate|github-actions/i.test(author) || /^Revert "|^Merge /.test(body) || detect(author, body)) return;
    eligible++; rows.push({ sha: Buffer.from(sha.slice(0, 14)).toString(), key });
  });
  for (const r of rows) { if (r.key) { if (keys.has(r.key)) continue; keys.add(r.key); } unique++; ids.push(r.sha); }
  appendFileSync(out, JSON.stringify({ repo, eligible, unique, ids: ids.join("") }) + "\n"); rmSync(dir, { recursive: true, force: true });
}
let i = 0; await Promise.all(Array.from({ length: +jobsA }, async () => { while (i < list.length) { const f = list[i++]; try { await one(f); } catch (e) { console.log(f, String(e).slice(0, 120)); } } }));
console.log("finished");
