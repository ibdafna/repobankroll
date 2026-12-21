// Commit-only pass over local clones: how many agent commits, which tools, which models, by month.
import { readHistory } from "../src/git"; import { readdirSync } from "node:fs";
const dir = process.argv[2]; const names = readdirSync(dir); const rows: any[] = []; const mix: any = {};
await Promise.all(Array.from({ length: 7 }, async () => { for (let n; (n = names.pop()); ) {
  try { const h = await readHistory(`${dir}/${n}`, false);
    const ev: any = {}, models: any = {}, tools: any = {};
    for (const c of h.commits) { ev[c.det.evidence] = (ev[c.det.evidence] ?? 0) + 1;
      for (const m of c.det.marks) { const w = 1 / c.det.marks.length; models[m.model ?? "?"] = (models[m.model ?? "?"] ?? 0) + w; tools[m.tool] = (tools[m.tool] ?? 0) + w;
        const k = m.tool + "|" + c.date.slice(0, 7); (mix[k] ??= {})[m.model ?? "?"] = (mix[k][m.model ?? "?"] ?? 0) + w; } }
    rows.push({ repo: n.replace("__", "/").replace(".git", ""), total: h.total, agent: h.commits.length, squash: h.commits.filter((c) => c.squash).length, stated: h.stated, ev, models, tools });
  } catch (e) { console.error(n, String(e).slice(0, 200)); } } }));
rows.sort((a, b) => b.agent - a.agent);
await Bun.write(process.argv[3], JSON.stringify({ rows, mix }));
const s = (f: any) => rows.reduce((a, r) => a + f(r), 0);
console.log(rows.length, "repos", s((r: any) => r.total), "commits", s((r: any) => r.agent), "agent", s((r: any) => r.stated), "effort stated", "model", s((r: any) => r.ev.model ?? 0), "tool", s((r: any) => r.ev.tool ?? 0), "branch", s((r: any) => r.ev.branch ?? 0));
for (const r of rows.slice(0, 60)) console.log(r.repo, r.agent + "/" + r.total, "sq", r.squash, JSON.stringify(r.ev), Object.entries(r.models).sort((a: any, b: any) => b[1] - a[1]).slice(0, 4).map(([k, v]: any) => k + ":" + Math.round(v)).join(" "));
const T: any = {}; for (const r of rows) for (const k in r.models) T[k] = (T[k] ?? 0) + r.models[k];
console.log(Object.entries(T).sort((a: any, b: any) => b[1] - a[1]).slice(0, 70).map(([k, v]: any) => k + ":" + Math.round(v)).join("  "));
