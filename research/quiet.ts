// Repos the commit survey found nothing in need no line-level scan: record their commit count and move on.
import { hasScan, DATA } from "../src/scan";
const { rows } = await Bun.file(process.argv[2]).json(); let n = 0;
for (const r of rows) if (!r.agent && !hasScan(r.repo)) { n++; await Bun.write(`${DATA}/scans/${r.repo.toLowerCase().replace("/", "__")}.json.gz`, Bun.gzipSync(JSON.stringify({ repo: r.repo, scannedAt: new Date().toISOString(), total: r.total, bots: 0, stated: 0, commits: [] }))); }
console.log(n, "quiet repos,", rows.filter((r: any) => r.agent > 0).length, "with signed commits,", rows.filter((r: any) => r.agent > 20).length, "with more than 20");
