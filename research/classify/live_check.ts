// bun research/classify/live_check.ts <work dir> <repo> [<repo> ...]   The site's own check (src/unmarked.ts) against the published figure for ranked repos.
import { clone } from "../../src/git";
import { findLikely } from "../../src/unmarked";
import { LIKELY } from "../../src/estimate";
import { rmSync } from "node:fs";
const [work, ...repos] = process.argv.slice(2); let a = 0, b = 0;
for (const r of repos) {
  const dir = `${work}/live-${crypto.randomUUID()}`, raw = JSON.parse(new TextDecoder().decode(Bun.gunzipSync(await Bun.file(`${new URL("../../data/scans/", import.meta.url).pathname}${r.toLowerCase().replace("/", "__")}.json.gz`).bytes())));
  try { await clone(r, dir); const t = Date.now(), l = await findLikely(dir, raw), was = LIKELY.repos[r.toLowerCase()]; a += was?.usd ?? 0; b += l?.usd ?? 0; console.log(r, `published ${was ? Math.round(was.share * 100) + "% $" + Math.round(was.usd) : "none"}, here ${l ? Math.round(l.share * 100) + "% $" + Math.round(l.usd) : "none"} of ${l?.of ?? was?.of ?? "?"}, ${Date.now() - t} ms`); } catch (e) { console.log(r, String(e)); } finally { rmSync(dir, { recursive: true, force: true }); }
}
console.log("together: published $" + Math.round(a), "here $" + Math.round(b));
