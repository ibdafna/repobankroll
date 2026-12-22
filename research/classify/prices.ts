// bun research/classify/prices.ts <out.json>   What the marked commits say about cost, for pricing the likely unmarked ones:
// dollars per token by month over the whole ranking, each repo's own figures, and how much grouping into pull requests changes a commit's cost.
import { readdirSync } from "node:fs";
import { dollarsPerToken, estimate, model, sizeFactor, tokensOf, tokensPerCommit } from "../../src/estimate";
const D = new URL("../../data/scans/", import.meta.url).pathname, month: Record<string, [number, number]> = {}, repos: Record<string, object> = {};
let own = 0, grouped = 0, inPr = 0, loose = 0, sq = 0;
for (const f of readdirSync(D).filter((x) => x.endsWith(".json.gz"))) {
  const raw = JSON.parse(new TextDecoder().decode(Bun.gunzipSync(await Bun.file(D + f).bytes()))), e = estimate(raw), k = sizeFactor(raw), g = tokensPerCommit(raw.commits);
  raw.commits.forEach((c: any, i: number) => {
    const m = (month[c.date.slice(0, 7)] ??= [0, 0]); for (const x of c.det.marks) { const t = (g[i] * k) / c.det.marks.length; m[0] += t; m[1] += t * dollarsPerToken(x.tool, x.model, c.date.slice(0, 7)); }
    if (c.squash) sq++; else if (c.pr) { inPr++; own += tokensOf(c); grouped += g[i]; } else loose++;
  });
  repos[raw.repo] = { usd: e.usd, tokens: e.tokens, low: e.low, high: e.high, signed: e.signed, total: raw.total, bots: raw.bots, size: k };
}
await Bun.write(process.argv[2], JSON.stringify({ perToken: Object.fromEntries(Object.entries(month).sort().map(([k, [t, d]]) => [k, d / t])), repos, commit: model.commit, squash: model.squash }));
console.log({ inPr, loose, sq, prFactor: grouped / own });
console.log(Object.entries(month).sort().map(([k, [t, d]]) => `${k} $${((d / t) * 1e6).toFixed(2)}/M $${Math.round(d)}`).join("\n"));
