// Decides, from a commit's author and message alone, whether a coding agent wrote it, and with which model.
export type Evidence = "model" | "tool" | "branch"; // model named, only the tool named, only the branch name
export type Mark = { tool: string; model: string | null };
export type Detection = { marks: Mark[]; evidence: Evidence; effort: string | null };

const TOOLS: [string, RegExp][] = [
  ["Codex", /codex/i],
  ["Cursor", /cursor/i],
  ["Copilot", /copilot/i],
  ["Devin", /devin-ai-integration|\bdevin ai\b|devin\.ai|^devin\b/i],
  ["Jules", /google-labs-jules|\bjules\b/i],
  ["Antigravity", /antigravity/i],
  ["Gemini CLI", /gemini[ -]?cli|^gemini\b/i],
  ["OpenHands", /openhands|all-hands\.dev/i],
  ["Aider", /\baider\b/i],
  ["OpenCode", /open-?code|sisyphus/i],
  ["Amp", /ampcode|^amp\b/i],
  ["Factory Droid", /factory-droid|factory\.ai|^droid\b/i],
  ["Warp", /warp\.dev|warp-agent/i],
  ["Junie", /junie/i],
  ["Trae", /trae ?cli|^trae\b/i],
  ["Kiro", /^kiro\b/i],
  ["Grok Build", /^grok\b/i],
  ["Windsurf", /windsurf/i],
  ["Replit", /replit/i],
  ["Lovable", /lovable|gpt-engineer-app/i],
  ["Capy", /capy-ai/i],
  ["Claude Code", /claude|anthropic/i], // last, because other tools name Claude models
];

// Bots that review or suggest, or only automate chores. They are not the author of the change.
const NOT_AUTHORS =
  /dependabot|renovate|gemini-code-assist|coderabbit|greptile|cubic-dev|sourcery|ellipsis|autofix|175728472\+copilot|github-advanced-security|gemini-cli-robot|github-actions|pre-commit-ci|codex-connector/i;

// Accounts and addresses that only an agent uses. Personal names such as Claude or Devin never match.
const AGENT_IDENTITY =
  /noreply@anthropic\.com|claude\[bot\]|cursoragent@cursor\.com|cursor\[bot\]|198982749\+copilot|223556219\+copilot|copilot@github\.com|copilot-swe-agent|devin-ai-integration|google-labs-jules|openhands@all-hands\.dev|(?:noreply|codex)@openai\.com|codex@users\.noreply|@aider\.chat|\(aider\)|opencode-agent|clio-agent@sisyphuslabs|amp@ampcode\.com|factory-droid|(?:oz-agent|agent)@warp\.dev|junie@jetbrains|traecli@|lovable-dev\[bot\]|gpt-engineer-app\[bot\]|capy-ai(?:-staging)?\[bot\]/i;

const DISCLOSURE =
  /^\s*(?:ai-)?(?:assisted|generated|co-?developed|authored|implemented|written)[- ]by\s*:\s*(.{2,140})$/i;
const COAUTHOR = /^\s*co-?authored-by\s*:\s*(.{2,140})$/i;
const FOOTER =
  /(?:generated|authored|written|made|created|implemented|built)\s+(?:with|by|using|via)\s+(?:an?\s+(?:ai\s+)?(?:coding\s+)?(?:assistant|agent)\s*\(?)?\s*\[?\s*(claude code|claude|codex|openai codex|cursor|devin|github copilot|copilot|gemini cli|antigravity|opencode|ohmyopencode|amp|warp|oz)\b/i;
const SESSION: [RegExp, string][] = [
  [/^\s*claude-session\s*:/i, "Claude Code"],
  [/^\s*copilot-session\s*:/i, "Copilot"],
  [/^\s*agent-logs-url\s*:/i, "Copilot"],
  [/^\s*amp-thread-id\s*:/i, "Amp"],
  [/^\s*replit-commit-author\s*:\s*agent/i, "Replit"],
];

export function parseModel(s: string): string | null {
  let m = s.match(/\b(opus|sonnet|haiku|fable|mythos)[ -]?v?(\d)(?:[.-](\d)(?!\d))?/i);
  if (m) return `claude-${m[1].toLowerCase()}-${m[2]}${m[3] ? "." + m[3] : ""}`;
  m = s.match(/\bclaude[ -](\d)(?:[.-](\d))?[ -](opus|sonnet|haiku)/i);
  if (m) return `claude-${m[3].toLowerCase()}-${m[1]}${m[2] ? "." + m[2] : ""}`;
  m = s.match(/\bgpt[ -]?(\d)(?:[.-](\d))?(?:[ -](codex|astra|sol|terra|luna|mini|nano))?/i);
  if (m) return `gpt-${m[1]}${m[2] ? "." + m[2] : ""}${m[3] ? "-" + m[3].toLowerCase() : ""}`;
  m = s.match(/\bgemini[ -](\d)(?:\.(\d))?[ -]?(pro|flash-lite|flash|carbon|neon|argon|helium|hydrogen)?/i);
  if (m) return `gemini-${m[1]}${m[2] ? "." + m[2] : ""}${m[3] ? "-" + m[3].toLowerCase() : ""}`;
  m = s.match(/\b(glm|kimi|grok|deepseek|qwen|composer|minimax)(?:[ -]?([vkm]?\d(?:[.-]\d)?))?/i);
  return m ? `${m[1]}${m[2] ? "-" + m[2].replace("-", ".") : ""}`.toLowerCase() : null;
}

const parseTool = (s: string) => TOOLS.find(([, re]) => re.test(s))?.[0] ?? null;
const toolOfModel = (m: string) =>
  m.startsWith("claude") ? "Claude Code" : m.startsWith("gpt") ? "Codex" : m.startsWith("gemini") ? "Gemini CLI" : "Other agent";
const parseEffort = (s: string) =>
  s.match(/\b(x-?high|high|medium|low|max|minimal|ultra)\b(?=[^a-z]*(?:$|\)|<|effort))/i)?.[1].toLowerCase().replace("x-high", "xhigh") ?? null;

export function detect(author: string, message: string): Detection | null {
  const marks = new Map<string, Mark>();
  let effort: string | null = null;
  const add = (text: string, fallbackTool?: string) => {
    const model = parseModel(text);
    const tool = parseTool(text) ?? fallbackTool ?? (model ? toolOfModel(model) : null);
    if (!tool) return;
    marks.set(tool + "|" + (model ?? ""), { tool, model });
    effort ??= parseEffort(text);
  };

  if (NOT_AUTHORS.test(author)) return null;
  if (AGENT_IDENTITY.test(author)) add(author);
  for (const l of message.split("\n")) {
    if (l.length < 6 || l.length > 400) continue;
    const line = l.replace(/\s+/g, " "); // long runs of spaces make the patterns below very slow
    const co = line.match(COAUTHOR);
    if (co) {
      if (!NOT_AUTHORS.test(co[1]) && (AGENT_IDENTITY.test(co[1]) || /^(?:gpt-\d|gemini \d|claude (?:opus|sonnet|fable|haiku))/i.test(co[1]))) add(co[1]);
      continue;
    }
    const by = line.match(DISCLOSURE);
    if (by) {
      if (!/^(?:no|none|n\/a)\b/i.test(by[1])) add(by[1]);
      continue;
    }
    const foot = line.match(FOOTER);
    if (foot && !/(?:commit )?message (?:was )?(?:generated|written)|review/i.test(line)) add(foot[1] + " " + line.slice(foot.index! + foot[0].length, foot.index! + foot[0].length + 40).replace(/https?:\S+/g, ""));
    const s = SESSION.find(([re]) => re.test(line));
    if (s) add(s[1], s[1]);
  }
  if (!marks.size) return null;
  // Drop a tool-only mark when the same tool also names its model.
  const all = [...marks.values()];
  const kept = all.filter((m) => m.model || !all.some((o) => o.model && (o.tool === m.tool || all.length > 1)));
  return { marks: kept, evidence: kept.some((m) => m.model) ? "model" : "tool", effort };
}

const BRANCHES: [RegExp, string][] = [
  [/^codex\//i, "Codex"], [/^claude\//i, "Claude Code"], [/^copilot\//i, "Copilot"],
  [/^cursor\//i, "Cursor"], [/^devin\//i, "Devin"], [/^jules[-/]/i, "Jules"],
];
export const toolOfBranchName = (b: string): string | null => BRANCHES.find(([re]) => re.test(b))?.[1] ?? null;
export function toolOfBranch(subject: string): string | null {
  const b = subject.match(/^Merge pull request #\d+ from [^/\s]+\/(\S+)/)?.[1];
  return b ? toolOfBranchName(b) : null;
}
