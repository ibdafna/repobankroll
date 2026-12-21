// bun research/build_model.ts calibration.json survey.json   writes data/model.json
const cal = await Bun.file(process.argv[2]).json(), survey = await Bun.file(process.argv[3]).json();
// Pool by quarter: months are too thin for tools that rarely name a model.
const quarter: any = {}, named: any = {};
for (const [k, v] of Object.entries<any>(survey.mix)) {
  const [tool, m] = k.split("|"), q = `${tool}|${m.slice(0, 4)}-${Math.ceil(+m.slice(5) / 3)}`;
  for (const [a, c] of Object.entries<number>(v)) (quarter[q] ??= {})[a] = (quarter[q][a] ?? 0) + c;
}
// A bare "GPT-5" in 2026 says nothing about the model: see dollarsPerToken in src/estimate.ts.
for (const [k, v] of Object.entries<any>(quarter)) {
  const n = Object.fromEntries(Object.entries<number>(v).filter(([m]) => m !== "?" && !(m === "gpt-5" && k.split("|")[1] >= "2026")).map(([m, c]) => [m, Math.round(c * 10) / 10]));
  if (Object.values(n).reduce((a, b) => a + b, 0) >= 20) named[k] = n;
}
// What each tool ran by default when a commit does not say. From the council's dated table; mixed "auto" routing takes its main model.
const claude = [["2025-01", "claude-sonnet-3.7"], ["2025-05", "claude-sonnet-4"], ["2025-10", "claude-sonnet-4.5"], ["2025-12", "claude-opus-4.5"], ["2026-02", "claude-opus-4.6"], ["2026-04", "claude-opus-4.7"], ["2026-06", "claude-opus-4.8"], ["2026-08", "claude-opus-5"], ["2026-10", "claude-opus-5.5"]];
const sonnet = [["2025-01", "claude-sonnet-3.7"], ["2025-05", "claude-sonnet-4"], ["2025-10", "claude-sonnet-4.5"], ["2026-03", "claude-sonnet-4.6"], ["2026-07", "claude-sonnet-5"], ["2026-10", "claude-sonnet-5.5"]];
const gemini = [["2025-01", "gemini-2.5-pro"], ["2025-12", "gemini-3-pro"], ["2026-03", "gemini-3.1-pro"], ["2026-10", "gemini-4-hydrogen"]];
const fallback = {
  "Claude Code": claude, Amp: claude, OpenHands: sonnet, OpenCode: sonnet, Aider: sonnet, Copilot: sonnet, Devin: sonnet, "Factory Droid": sonnet, Warp: sonnet, Junie: sonnet, Kiro: sonnet, Capy: sonnet, Replit: sonnet, Lovable: sonnet, Windsurf: sonnet, Trae: sonnet,
  Codex: [["2025-01", "gpt-5"], ["2025-12", "gpt-5.2"], ["2026-03", "gpt-5.4"], ["2026-05", "gpt-5.5"], ["2026-07", "gpt-5.6-sol"], ["2026-10", "gpt-6.2-sol"]],
  Cursor: [["2025-01", "claude-sonnet-3.7"], ["2025-05", "claude-sonnet-4"], ["2025-11", "composer-1"], ["2026-03", "composer-2"]],
  "Grok Build": [["2025-01", "grok-4"]], Jules: gemini, "Gemini CLI": gemini, Antigravity: gemini,
};
const { commit, squash, merge, mix, points, records, sources, dates } = cal;
await Bun.write(new URL("../data/model.json", import.meta.url).pathname, JSON.stringify({ commit, squash, merge, mix, named, fallback, records, sources, dates, points }));
console.log("commit", commit, "squash", squash, "merge", merge, "tool-quarters with named models", Object.keys(named).length);
