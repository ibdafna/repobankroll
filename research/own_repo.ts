// Runs the estimator on a private repo we can't clone, from an export of its history, so the figure can be checked against
// that repo's real token records. Usage: bun research/own_repo.ts <log.txt> <merged-prs.json> [files in codebase]
// The log is `git log --since=2025-01-01 --numstat` in the ===COMMIT=== / BODY_START / NUMSTAT_START layout.
// It prints the estimate as the site would show it, then again counting commits signed by an orchestrator
// ("Harmux Agent") that the site does not recognize, then counting every commit; the extra ones are priced as Claude Code with its model not named.
import { readFileSync } from "node:fs";
import { detect, toolOfBranchName, type Detection } from "../src/detect";
import { isGenerated, SINCE, type AgentCommit } from "../src/git";
import { estimate } from "../src/estimate";

const [logPath, prsPath, filesArg] = process.argv.slice(2);
const FROM = process.env.FROM ?? SINCE, TO = process.env.TO ?? "9999"; // optional window, to match the dates the token records cover
const pulls: Record<number, string> = {};
for (const p of JSON.parse(readFileSync(prsPath, "utf8"))) { const t = toolOfBranchName(p.headRefName); if (t) pulls[p.number] = t; }

type C = { sha: string; parents: string[]; date: string; author: string; body: string; subject: string; lines: number; files: number };
const commits: C[] = [];
for (const rec of readFileSync(logPath, "utf8").split("===COMMIT===\n").slice(1)) {
  const f = (k: string) => rec.match(new RegExp(`^${k}:(.*)$`, "m"))?.[1] ?? "";
  const body = rec.slice(rec.indexOf("BODY_START\n") + 11, rec.indexOf("\nBODY_END"));
  let lines = 0, files = 0;
  for (const r of rec.slice(rec.indexOf("NUMSTAT_START") + 13).split("\n")) {
    const [a, d, p] = r.split("\t");
    if (!p || a === "-" || isGenerated(p)) continue;
    lines += +a + +d; files++;
  }
  commits.push({ sha: f("SHA"), parents: f("PARENTS").split(" ").filter(Boolean), date: f("COMMITTER_DATE").slice(0, 10), author: `${f("AUTHOR_NAME")} <${f("AUTHOR_EMAIL")}>`, body, subject: body.split("\n", 1)[0], lines, files });
}

const ORCHESTRATOR = /^\s*co-?authored-by\s*:\s*harmux/im, OWN_AGENTS = /^(?:harmux|bothy|coder) agent|harmux\[bot\]/i;
// "site": what the site sees; "orchestrator": also the orchestrator's own signatures; "all": every commit, as if all were agent work.
function run(mode: "site" | "orchestrator" | "all") {
  const out: AgentCommit[] = [], dup = new Set<string>();
  let total = 0, stated = 0;
  for (const c of commits) {
    if (c.parents.length > 1 || c.date < FROM || c.date > TO) continue;
    total++;
    if (/^Revert "/.test(c.subject)) continue;
    const pr = +(c.subject.match(/\(#(\d+)\)\s*$/)?.[1] ?? 0) || null;
    let det: Detection | null = detect(c.author, c.body);
    if (!det && pr && pulls[pr] && !/\[bot\]/.test(c.author)) det = { marks: [{ tool: pulls[pr], model: null }], evidence: "branch", effort: null };
    if (!det && mode !== "site" && (ORCHESTRATOR.test(c.body) || OWN_AGENTS.test(c.author) || mode === "all")) det = { marks: [{ tool: "Claude Code", model: null }], evidence: "tool", effort: null };
    if (!det) continue;
    const key = c.author + "\n" + c.body.trim();
    if (c.body.length > 40 && dup.has(key)) continue;
    dup.add(key);
    if (det.effort) stated++;
    out.push({ sha: c.sha, date: c.date, subject: c.subject.slice(0, 160), pr, squash: /\(#\d+\)\s*$/.test(c.subject), det, lines: c.lines, files: c.files });
  }
  return estimate({ repo: "private/own-repo", scannedAt: new Date().toISOString(), total, bots: 0, stated, commits: out, ...(filesArg ? { files: +filesArg } : {}) });
}

for (const [label, d] of [["as the site sees it", run("site")], ["counting the orchestrator's mark", run("orchestrator")], ["counting every commit", run("all")]] as const) {
  const byMonth = d.months.map((m, i) => [`${2025 + (i / 12 | 0)}-${String(i % 12 + 1).padStart(2, "0")}`, Math.round(m.reduce((a, b) => a + b, 0))]).filter(([, v]) => v);
  console.log(JSON.stringify({ label, commits: d.commits, signed: d.signed, usd: Math.round(d.usd), low: Math.round(d.low), high: Math.round(d.high), tokens: Math.round(d.tokens), tools: d.tools, models: d.models.map((m) => [m.name, Math.round(m.usd)]), byMonth }));
}
