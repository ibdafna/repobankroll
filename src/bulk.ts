// bun src/bulk.ts list.txt [parallel]   scans every "owner/name" in the list that has no scan yet
import { scan, hasScan, saveScan, DATA } from "./scan";
const { pulls } = await Bun.file(`${DATA}/pulls.json`).json(); // from research/branches.ts
const list = (await Bun.file(process.argv[2]).text()).split("\n").filter((r) => r && !hasScan(r));
console.log(list.length, "to scan");
await Promise.all(Array.from({ length: +(process.argv[3] ?? 5) }, async () => {
  for (let r; (r = list.shift()); ) {
    if (hasScan(r)) continue;
    const t = Date.now();
    try { const s = await scan(r, {}, pulls[r.toLowerCase()] ?? {}); if (s) await saveScan(s); console.log(r, s ? `${s.commits.length}/${s.total}` : "missing", ((Date.now() - t) / 1000).toFixed(0) + "s"); }
    catch (e) { console.log("FAIL", r, String(e).slice(0, 160).replace(/\n/g, " ")); }
  }
}));
console.log("FINISHED");
