// One-off: scans made before pull request titles were kept get them from the commit-only survey clones.
import { DATA } from "../src/scan"; import { run } from "../src/git"; import { existsSync, readdirSync } from "node:fs";
let n = 0; const names = readdirSync(`${DATA}/scans`);
await Promise.all(Array.from({ length: 7 }, async () => { for (let f; (f = names.pop()); ) {
  const path = `${DATA}/scans/${f}`, raw = JSON.parse(new TextDecoder().decode(Bun.gunzipSync(await Bun.file(path).bytes())));
  if (raw.titles || !raw.commits.some((c: any) => c.pr && !c.squash)) continue;
  const dir = `${process.argv[2]}/${raw.repo.replace("/", "__")}.git`; if (!existsSync(dir)) { console.log("no clone", raw.repo); continue; }
  const want = new Set(raw.commits.filter((c: any) => !c.squash).map((c: any) => c.pr)); raw.titles = {};
  for (const r of (await run(["git", "-C", dir, "log", "--no-mailmap", "--merges", "--format=%x01%B"])).out.split("\x01")) {
    const l = r.split("\n"), pr = +(l[0].match(/^(?:Merge pull request|Auto merge of|Rollup merge of) #(\d+)/)?.[1] ?? 0), t = l.slice(1).find((x) => x.trim());
    if (want.has(pr) && t) raw.titles[pr] = t.trim().slice(0, 160);
  }
  n++; await Bun.write(path, Bun.gzipSync(JSON.stringify(raw)));
} }));
console.log(n, "scans got titles");
