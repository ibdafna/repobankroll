// Turns what a commit showed into tokens and dollars. All constants come from data/model.json, which research/ builds.
import { PRICES, type Price } from "./prices";
import { DATA, type RawScan } from "./scan";
import type { AgentCommit } from "./git";

type Curve = { a: number; b: number; lo: number; hi: number };
type Model = {
  commit: Curve; squash: Curve; merge: Curve & { c: number }; // merge also uses the number of commits
  mix: { claude: Price; codex: Price };                 // share of tokens that are fresh, cache write, cache read, output
  named: Record<string, Record<string, number>>;        // "Tool|2026-4" -> how often each model was named that quarter
  fallback: Record<string, [string, string][]>;         // tool -> [from month, model], newest last
  size: { split: number; small: number; large: number; smallRange: number[]; largeRange: number[] }; // research/size_factor.py
};
export const model: Model = await Bun.file(`${DATA}/model.json`).json();
// Files in each ranked codebase, counted when the list was built; a new scan counts its own.
const FILES: Record<string, number> = await Bun.file(`${DATA}/files.json`).json().catch(() => ({}));
// The same change costs more in a big codebase, because the agent reads more of it first. Unknown size: no adjustment.
export function sizeFactor(raw: Pick<RawScan, "repo" | "files">): number {
  const n = raw.files ?? FILES[raw.repo.toLowerCase()];
  return n ? (n < model.size.split ? model.size.small : model.size.large) : 1;
}

// The inks, grouped by who makes the model. `open` marks money whose exact model the commit did not name.
export const FAMILIES: { maker: string; name: string; open?: true }[] = [
  { maker: "Anthropic", name: "Opus" }, { maker: "Anthropic", name: "Fable" }, { maker: "Anthropic", name: "Sonnet, Haiku" }, { maker: "Anthropic", name: "Claude Code, model not named", open: true },
  { maker: "OpenAI", name: "GPT-6 Astra" }, { maker: "OpenAI", name: "Other GPT-6" }, { maker: "OpenAI", name: "GPT-5" }, { maker: "OpenAI", name: "Codex, model not named", open: true },
  { maker: "Google", name: "Gemini 4 Neon" }, { maker: "Google", name: "Other Gemini 4" }, { maker: "Google", name: "Gemini 3, 2.5" }, { maker: "Google", name: "Google tools, model not named", open: true },
  { maker: "Other makers", name: "Grok, DeepSeek, GLM" },
  { maker: "Maker unknown", name: "Copilot, Cursor, etc.", open: true },
  { maker: "No mark", name: "Likely agent work" }, // see LIKELY below; always the last one
];
// Without a model, a maker's own tool still says whose model ran. Where such commits do name one, it is the maker's own 99 times in 100.
const OWN_TOOL: Record<string, number> = { "Claude Code": 3, Codex: 7, "Gemini CLI": 11, Jules: 11 };
export function familyOf(m: string | null, tool: string): number {
  if (!m) return OWN_TOOL[tool] ?? 13;
  if (m.startsWith("claude-opus")) return 0;
  if (/^claude-(fable|mythos)/.test(m)) return 1;
  if (m.startsWith("claude")) return 2;
  if (/^gpt-6.*astra/.test(m)) return 4;
  if (m.startsWith("gpt-6")) return 5;
  if (m.startsWith("gpt")) return 6;
  if (m === "gemini-4-neon") return 8;
  if (m.startsWith("gemini-4")) return 9;
  if (m.startsWith("gemini")) return 10;
  return 12;
}

// A version without its own list price takes the closest listed price in its family.
const NEAREST: [RegExp, string][] = [
  [/^claude-opus-3/, "claude-opus-4"], [/^claude-opus/, "claude-opus-5.5"], [/^claude-fable/, "claude-fable-5.2"], [/^claude-mythos/, "claude-mythos-5.2"],
  [/^claude-sonnet-3/, "claude-sonnet-4"], [/^claude-sonnet/, "claude-sonnet-5.5"], [/^claude-haiku/, "claude-haiku-4.5"],
  [/^gpt-6.*astra/, "gpt-6.2-astra"], [/^gpt-6.*luna/, "gpt-6-luna"], [/^gpt-6.*terra/, "gpt-6.1-terra"], [/^gpt-6/, "gpt-6.2-sol"],
  [/^gpt-5\.6/, "gpt-5.6-sol"], [/^gpt-5\.[23]/, "gpt-5.2"], [/^gpt/, "gpt-5"],
  [/^gemini-4/, "gemini-4-neon"], [/^composer/, "composer-2"], [/^grok/, "grok-4"], [/^gemini-.*flash/, "gemini-3-flash"], [/^gemini/, "gemini-3.1-pro"],
];
const OPEN: Price = [0.6, 0.6, 0.11, 2.2]; // open weight models have no single list price; a typical hosted rate
export const priceOf = (m: string): Price => PRICES[m] ?? PRICES[NEAREST.find(([re]) => re.test(m))?.[1] ?? ""] ?? OPEN;

const dot = (mix: Price, p: Price) => (mix[0] * p[0] + mix[1] * p[1] + mix[2] * p[2] + mix[3] * p[3]) / 1e6;
const rateCache = new Map<string, number>();
export function dollarsPerToken(tool: string, m: string | null, month: string): number {
  // Codex calls itself GPT-5 whatever it runs: none of 2,600 recorded Codex commits from 2026 ran the first GPT-5. From GPT-5.2 on, a bare "GPT-5" is priced as Codex's default that month.
  if (tool === "Codex" && m === "gpt-5" && month >= "2025-12") return dollarsPerToken(tool, model.fallback.Codex.filter(([from]) => from <= month).at(-1)![1], month);
  const key = `${tool}|${m}|${m ? "" : month}`;
  let r = rateCache.get(key);
  if (r !== undefined) return r;
  if (m) r = dot(m.startsWith("claude") ? model.mix.claude : model.mix.codex, priceOf(m));
  else {
    // The tool did not say which model. Use what the same tool named in other commits that quarter.
    const seen = model.named[`${tool}|${month.slice(0, 4)}-${Math.ceil(+month.slice(5) / 3)}`];
    const n = seen ? Object.values(seen).reduce((a, b) => a + b, 0) : 0;
    if (n >= 20) r = Object.entries(seen!).reduce((s, [k, v]) => s + (v / n) * dollarsPerToken(tool, k, month), 0);
    else {
      const steps = model.fallback[tool] ?? model.fallback["Claude Code"];
      r = dollarsPerToken(tool, (steps.filter(([from]) => from <= month).at(-1) ?? steps[0])[1], month);
    }
  }
  rateCache.set(key, r);
  return r;
}

const MAX_LINES = 8000; // beyond the largest changes in the calibration data the curve is held flat
export function tokensOf(c: Pick<AgentCommit, "lines" | "squash">): number {
  const k = c.squash ? model.squash : model.commit;
  return Math.exp(k.a + k.b * Math.log(Math.min(MAX_LINES, Math.max(1, c.lines))));
}

// A pull request merged commit by commit is one change: priced by its whole size and its number of commits, then shared
// out over them. The records show that the number of commits says more about the cost than the lines do. Merges of more than 50 agent commits are imported history, not one change, and stay separate.
export function tokensPerCommit(commits: AgentCommit[]): number[] {
  const own = commits.map(tokensOf), groups = new Map<number, number[]>();
  commits.forEach((c, i) => { if (c.pr && !c.squash) { const g = groups.get(c.pr); if (g) g.push(i); else groups.set(c.pr, [i]); } });
  for (const g of groups.values()) {
    if (g.length > 50) continue;
    const sum = g.reduce((a, i) => a + own[i], 0), lines = g.reduce((a, i) => a + commits[i].lines, 0), k = model.merge;
    const whole = Math.exp(k.a + k.b * Math.log(Math.min(MAX_LINES, Math.max(1, lines))) + k.c * Math.log(g.length));
    for (const i of g) own[i] *= whole / sum;
  }
  return own;
}

const priceOfCommit = (c: AgentCommit, tokens: number) => c.det.marks.reduce((a, m) => a + (tokens / c.det.marks.length) * dollarsPerToken(m.tool, m.model, c.date.slice(0, 7)), 0);
// What some of a repo's signed commits cost, for the running figure during a scan. Batches that keep each pull request whole add up to `marked` below.
export function runningUsd(raw: Pick<RawScan, "repo" | "files">, commits: AgentCommit[]): number {
  const k = sizeFactor(raw); return tokensPerCommit(commits).reduce((a, t, i) => a + priceOfCommit(commits[i], t * k), 0);
}

// Agent work that carries no mark, estimated for each ranked repo as a whole from a sample of its unmarked commits
// (research/classify). It says how much of the unmarked work is likely an agent's, never which commit is.
export type Likely = { commits: number; of: number; share: number; usd: number; low: number; high: number; tokens: number; months: Record<string, number> };
export const LIKELY: { meta: any; checked: string[]; repos: Record<string, Likely> } = await Bun.file(`${DATA}/unmarked.json`).json().catch(() => ({ meta: null, checked: [], repos: {} }));
const CHECKED = new Set(LIKELY.checked);
// Commits a repo carries over from another ranked repo it grew out of. They count there, not here.
const SHARED: Record<string, { source: string; commits: number; marked: string[] }> = await Bun.file(`${DATA}/shared.json`).json().catch(() => ({}));

export type Summary = {
  repo: string; scannedAt: string; commits: number; signed: number; usd: number; tokens: number; low: number; high: number;
  fam: number[]; named: number; // dollars by family; share of signed commits that name the model
};
export type Detail = Summary & {
  months: number[][];                                    // [month][family] dollars, January 2025 first
  models: { name: string; usd: number; tokens: number; commits: number }[];
  tools: { name: string; commits: number }[];
  prs: { pr: number | null; sha: string; title: string; usd: number; tokens: number; commits: number; lines: number; date: string }[];
  perPr: { count: number; median: number };
  marked: number; likely: Likely | null; checked: boolean; // dollars that carry a mark; the likely rest; whether its unmarked commits were looked at
  shared: { source: string; commits: number } | null;
  pending: boolean;                                      // branch names, which can change the figure, are not read yet
  effort: number; guessed: number; branchOnly: number;   // dollars resting on an assumed model; commits known only by branch name
};

const monthIndex = (d: string) => (+d.slice(0, 4) - 2025) * 12 + +d.slice(5, 7) - 1;

export function estimate(raw: RawScan): Detail {
  const id = raw.repo.toLowerCase(), from = SHARED[id], theirs = new Set(from?.marked), found = CHECKED.has(id) ? LIKELY.repos[id] ?? null : raw.likely ?? null; // a pasted repo brings its own, from src/unmarked.ts
  if (from) raw = { ...raw, total: Math.max(0, raw.total - from.commits), commits: raw.commits.filter((c) => !theirs.has(c.sha.slice(0, 14))) };
  // Up to the month of the scan. A commit dated later than that, by a wrong clock, counts in the last one.
  const last = monthIndex(raw.scannedAt || new Date().toISOString()), slot = (d: string) => Math.max(0, Math.min(last, monthIndex(d)));
  // With fewer than three marked commits, the unmarked work counts only when its whole range is above zero: one stray mark must not bill someone for a guess.
  const rest = Math.max(0, raw.total - raw.commits.length), likely = found && (found.low > 0 || raw.commits.length >= 3) ? { ...found, of: Math.min(found.of, rest), commits: Math.min(found.commits, rest) } : null; // sampled on another day, it can hold a few commits this scan doesn't
  const fam = FAMILIES.map(() => 0), months = Array.from({ length: last + 1 }, () => FAMILIES.map(() => 0));
  const models = new Map<string, { usd: number; tokens: number; commits: number }>(), tools = new Map<string, number>();
  const prs = new Map<string, Detail["prs"][0]>();
  let usd = 0, tokens = 0, guessed = 0, named = 0, branchOnly = 0;
  const k = sizeFactor(raw), each = tokensPerCommit(raw.commits).map((t) => t * k), size = new Map<number, number>();
  for (const c of raw.commits) if (c.pr && !c.squash) size.set(c.pr, (size.get(c.pr) ?? 0) + 1);
  for (const [i, c] of raw.commits.entries()) {
    const t = each[i], month = c.date.slice(0, 7), w = 1 / c.det.marks.length;
    let cost = 0;
    for (const m of c.det.marks) {
      const d = t * w * dollarsPerToken(m.tool, m.model, month), f = familyOf(m.model, m.tool);
      cost += d; fam[f] += d; if (!m.model) guessed += d;
      months[slot(c.date)][f] += d;
      const k = m.model ?? `${m.tool}, model not named`, e = models.get(k) ?? { usd: 0, tokens: 0, commits: 0 };
      e.usd += d; e.tokens += t * w; e.commits += w; models.set(k, e);
      tools.set(m.tool, (tools.get(m.tool) ?? 0) + w);
    }
    usd += cost; tokens += t; if (c.det.evidence === "model") named++; if (c.det.evidence === "branch") branchOnly++;
    const pr = c.pr && (size.get(c.pr) ?? 0) <= 50 ? c.pr : null, key = pr ? `#${pr}` : c.sha, p = prs.get(key);
    if (p) { p.usd += cost; p.tokens += t; p.commits++; p.lines += c.lines; }
    else prs.set(key, { pr, sha: c.sha, title: (pr && !c.squash && raw.titles?.[pr]) || c.subject.replace(/\s*\(#\d+\)\s*$/, ""), usd: cost, tokens: t, commits: 1, lines: c.lines, date: c.date });
  }
  const marked = usd;
  let low = usd * model.commit.lo, high = usd * model.commit.hi; // eight in ten repos held out of the fit fell inside this
  if (likely) {
    const f = FAMILIES.length - 1; fam[f] += likely.usd; usd += likely.usd; tokens += likely.tokens; low += likely.low * model.commit.lo; high += likely.high * model.commit.hi;
    for (const [k, share] of Object.entries(likely.months)) months[slot(k)][f] += likely.usd * share;
    models.set("Likely agent work, no mark", { usd: likely.usd, tokens: likely.tokens, commits: likely.commits });
  }
  const list = [...prs.values()], withPr = list.filter((p) => p.pr).map((p) => p.usd).sort((a, b) => a - b);
  return {
    repo: raw.repo, scannedAt: raw.scannedAt, commits: raw.total, signed: raw.commits.length, usd, tokens, low, high,
    marked, likely, checked: CHECKED.has(id) || raw.likely !== undefined, shared: from ? { source: from.source, commits: from.commits } : null,
    fam, named: raw.commits.length ? named / raw.commits.length : 0, months,
    models: [...models].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.usd - a.usd).slice(0, 12),
    tools: [...tools].map(([name, commits]) => ({ name, commits })).sort((a, b) => b.commits - a.commits).slice(0, 6),
    prs: list.sort((a, b) => b.usd - a.usd).slice(0, 10), perPr: { count: withPr.length, median: withPr[withPr.length >> 1] ?? 0 },
    effort: raw.stated, guessed, branchOnly, pending: !!raw.pending,
  };
}
