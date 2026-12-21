// bun research/catch_rate.ts <receipts dir> <logs dir> <model.json>
// How much agent work carries a mark we can read. Repos that publish Entire records stamp every commit an agent session
// made, whatever the agent's own settings. Of those commits, the share our marks also catch is the share of agent work
// the ranking can see. Each log is `git log --no-mailmap --format='%x01%H%x02%an <%ae>%x02%B' HEAD` of one such repo.
import { detect } from "../src/detect";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
const [receipts, logs, modelFile] = process.argv.slice(2);
const agentOf = new Map<string, string>();
for (const f of readdirSync(receipts)) for (const l of readFileSync(`${receipts}/${f}`, "utf8").split("\n")) if (l) { const r = JSON.parse(l); agentOf.set(r.cp, r.agent); }
const count = { all: [0, 0], claude: [0, 0], codex: [0, 0] };
for (const f of readdirSync(logs)) for (const rec of readFileSync(`${logs}/${f}`, "utf8").split("\x01").slice(1)) {
  const [, author, ...rest] = rec.split("\x02"), body = rest.join("");
  if (body.startsWith("Merge ")) continue;
  const ids = [...body.matchAll(/Entire-Checkpoint:\s*(\w+)/g)].map((m) => m[1]);
  if (!ids.length) continue;
  const caught = !!detect(author, body), agent = ids.map((i) => agentOf.get(i)).find(Boolean);
  for (const k of ["all", ...(agent === "Claude Code" ? ["claude"] : agent === "Codex" ? ["codex"] : [])] as const) { count[k][0]++; if (caught) count[k][1]++; }
}
const m = JSON.parse(readFileSync(modelFile, "utf8"));
m.catch = Object.fromEntries(Object.entries(count).map(([k, [n, c]]) => [k, { commits: n, caught: c }]));
writeFileSync(modelFile, JSON.stringify(m)); console.log(m.catch);
