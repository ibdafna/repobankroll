// The likely agent work among commits nobody marked, for a repo a visitor pastes in. The ranked repos have theirs in data/unmarked.json,
// from the full method; this is the same method with only the classifier that runs here, so it costs nothing and sends nothing out.
// research/classify/free.py trains it, checks it and writes data/classifier.json. It never says which commit is an agent's.
import { detect } from "./detect";
import { isGenerated, run, each, commitOf } from "./git";
import { model, sizeFactor, type Likely } from "./estimate";
import { DATA, type RawScan } from "./scan";
import { clean } from "./clean";
import { existsSync, readFileSync } from "node:fs";

type Words = Record<string, [number, number]>; // word -> how rare it is, what it says
type Classifier = { message: Words; diff: Words; num: { mean: number[]; sd: number[]; coef: number[] }; bias: number; found: number[]; false: number[]; wave: Record<string, number>; perToken: Record<string, number> };
let loaded: { message: Map<string, [number, number]>; diff: Map<string, [number, number]>; c: Classifier } | null | undefined;
export async function classifier() {
  if (loaded !== undefined) return loaded;
  const f = Bun.file(`${DATA}/classifier.json.gz`); if (!(await f.exists())) return (loaded = null);
  const c: Classifier = JSON.parse(new TextDecoder().decode(Bun.gunzipSync(await f.bytes())));
  return (loaded = { message: new Map(Object.entries(c.message)), diff: new Map(Object.entries(c.diff)), c });
}
// The same sums as scikit-learn's TfidfVectorizer with sublinear counts, then one weight per word.
function words(text: string, v: Map<string, [number, number]>, pairs: boolean) {
  const ws = text.toLowerCase().match(/[a-z_]{2,}/g) ?? [], n = new Map<string, number>(), add = (w: string) => { if (v.has(w)) n.set(w, (n.get(w) ?? 0) + 1); };
  ws.forEach((w, i) => { add(w); if (pairs && i) add(ws[i - 1] + " " + w); });
  let sum = 0, sq = 0; for (const [w, k] of n) { const [idf, coef] = v.get(w)!, x = (1 + Math.log(k)) * idf; sum += x * coef; sq += x * x; }
  return sq ? sum / Math.sqrt(sq) : 0;
}
export type Sampled = { message: string; diff: string; lines: number; files: unknown[]; date?: string; squash?: boolean };
export async function score(r: Sampled): Promise<number> {
  const k = (await classifier())!, m = r.message, ls = m.split("\n");
  const num = [Math.sqrt([...m].length), ls.length, ls.filter((l) => /^\s*[-*]/.test(l)).length, Math.log1p(r.lines), Math.min(r.files.length, 40),
    /^(feat|fix|chore|docs|refactor|test|perf|ci|build|style)(\(.+?\))?!?:/.test(m) ? 1 : 0, m.split("`").length - 1, (r.diff.match(/^\s*#/gm) ?? []).length];
  return k.c.bias + words(m, k.message, true) + words(r.diff, k.diff, false) + num.reduce((a, x, i) => a + ((x - k.c.num.mean[i]) / k.c.num.sd[i]) * k.c.num.coef[i], 0);
}

// Never fetches a missing file one at a time, nor needs .gitattributes (hence the empty tree). A patch too long to be worth reading is skipped.
const git = (dir: string, args: string[], stdin?: string, max = 64e6) => run(["git", "-C", dir, "-c", "core.quotePath=false", ...args], { stdin, timeout: 60_000, max, env: { GIT_NO_LAZY_FETCH: "1", GIT_ATTR_SOURCE: "4b825dc642cb6eb9a060e54bf8d69288fbee4904" } });
// A random sample of the unmarked commits, read from the copy the scan already made. The same rules as research/classify/sample.ts.
async function sample(dir: string, counted: Set<string>, per: number, on: (share: number) => void) {
  const edge = new Set(existsSync(dir + "/shallow") ? readFileSync(dir + "/shallow", "utf8").split("\n") : []); // these have no parent here, so git would show the whole project as their change
  let pick: { sha: string; date: string; body: string }[] = [], unmarked = 0;
  // A commit's id is random, so the first ones by id are a fair sample, and the next scan of this repo picks nearly the same.
  const trim = () => { pick = pick.sort((a, b) => (a.sha < b.sha ? -1 : 1)).slice(0, per); };
  const log = await each(["git", "-C", dir, "log", "--no-mailmap", "--no-merges", "--since=2025-01-01T00:00:00Z", "--format=%x01%H%x02%x02%cs%x02%an <%ae>%x02%B", "HEAD"], (rec) => {
    const r = commitOf(rec); if (!r) return; const { sha, date, author, body } = r;
    if (edge.has(sha) || counted.has(sha) || /\[bot\]|-bot\b|bot@|dependabot|renovate|github-actions/i.test(author) || /^Revert "|^Merge /.test(body) || detect(author, body)) return;
    unmarked++; pick.push({ sha, date, body: body.slice(0, 20_000) }); if (pick.length > per + 1000) trim();
  });
  if (log.code) throw new Error("reading the history failed");
  trim();
  const chosen = pick, read = new Map<string, Sampled>(); if (!chosen.length) return { of: 0, got: [] as Sampled[] };
  const raw = await git(dir, ["log", "--no-mailmap", "--no-walk=unsorted", "--stdin", "--raw", "--no-abbrev", "--no-renames", "--format=%x01%H"], chosen.map((x) => x.sha).join("\n") + "\n");
  if (raw.code) throw new Error("the sample could not be listed");
  const blobs = new Set<string>(), paths = new Map<string, string[]>();
  for (const rec of raw.out.split("\x01").slice(1)) {
    const [sha, ...ls] = rec.split("\n"), ps: string[] = [], bs: string[] = [];
    for (const l of ls) { const m = l.match(/^:(\d+) (\d+) (\w+) (\w+) \w+\t(.*)$/); if (!m || isGenerated(m[5])) continue; ps.push(m[5]); if (/^1[02]/.test(m[1])) bs.push(m[3]); if (/^1[02]/.test(m[2])) bs.push(m[4]); }
    paths.set(sha.trim(), ps); if (ps.length <= 400) bs.forEach((b) => blobs.add(b));
  }
  blobs.delete("0".repeat(40)); on(0.2);
  if (blobs.size) await run(["git", "-C", dir, "-c", "fetch.negotiationAlgorithm=noop", "fetch", "-q", "origin", "--no-tags", "--no-write-fetch-head", "--filter=blob:none", "--stdin"], { stdin: [...blobs].join("\n") + "\n", timeout: 120_000 });
  on(0.6); let seen = 0;
  const one = async (x: (typeof chosen)[0]) => {
    const ps = paths.get(x.sha) ?? []; if (!ps.length || ps.length > 400) { seen++; return; }
    const r = await git(dir, ["show", "--no-mailmap", "--no-renames", "--format=", "--numstat", "-p", "--unified=1", x.sha, "--", ...ps.map((p) => ":(literal)" + p)], undefined, 16e6); if (r.code) return;
    const at = r.out.search(/^diff --git /m), files = (at < 0 ? r.out : r.out.slice(0, at)).split("\n").filter(Boolean).map((l) => l.split("\t")).map(([a, d, p]) => [p, a === "-" ? 0 : +a, d === "-" ? 0 : +d]);
    const diff = (at < 0 ? "" : r.out.slice(at, at + 1e6)).split("\n").filter((l) => !/^(index |diff --git|--- |\+\+\+ )/.test(l)).slice(0, 160).map((l) => l.slice(0, 200)).join("\n");
    seen++; read.set(x.sha, { message: clean(x.body).slice(0, 2000), diff, files: files.slice(0, 40), lines: files.reduce((a, f) => a + (f[1] as number) + (f[2] as number), 0), date: x.date.slice(0, 7), squash: /\(#\d+\)\s*$/.test(x.body.split("\n", 1)[0]) });
  };
  for (let i = 0; i < chosen.length; i += 6) { await Promise.all(chosen.slice(i, i + 6).map(one)); on(0.6 + (0.4 * seen) / chosen.length); }
  const got = chosen.flatMap((x) => read.get(x.sha) ?? []); // in a fixed order, whichever git finished first, so the range comes out the same every time
  return { of: (unmarked * got.length) / Math.max(1, seen), got }; // commits with real files in them
}

const group = (lines: number) => (lines < 10 ? 0 : lines < 60 ? 1 : lines < 300 ? 2 : 3), clip = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
// How often the repo is flagged, corrected for how often the classifier flags people and finds agents. See research/classify/share.py.
export function likelyShare(ps: number[], rows: { lines: number; date?: string }[], cost: number[], c: Pick<Classifier, "found" | "false">, boots = 200) {
  const b = rows.map((r) => group(r.lines)), mean = c.false.reduce((a, x) => a + x, 0) / 4, prior = 40 * mean; let flagged = 0, expected = 0;
  rows.forEach((r, i) => { if (r.date && r.date <= "2025-03") { flagged += ps[i] > 0 ? 1 : 0; expected += c.false[b[i]]; } }); // almost nobody used agents then, so flags in those months show how often this repo's own style is mistaken
  const own = c.false.map((x) => Math.min(0.6, (x * (flagged + prior)) / (expected + prior)));
  const est = (idx: number[], f: number[], t: number[]) => { let s = 0, sc = 0, all = 0; for (const i of idx) { const w = ((ps[i] > 0 ? 1 : 0) - f[b[i]]) / (t[b[i]] - f[b[i]]); s += w; sc += w * cost[i]; all += cost[i]; } return [clip(s / idx.length), clip(sc / Math.max(all, 1e-9))]; };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
  const every = ps.map((_, i) => i), runs: number[][] = [];
  for (let k = 0; k < boots; k++) { const wide = Math.exp(gauss() * 0.5), shift = gauss() * 0.1, t = c.found.map((x) => clip(x + shift, 0.3, 0.99)), f = own.map((x, i) => Math.min(x * wide, t[i] - 0.1)); runs.push(est(every.map(() => Math.floor(rnd() * ps.length)), f, t)); }
  const at = (j: number, q: number) => { const v = runs.map((r) => r[j]).sort((x, y) => x - y); return v[Math.round(q * (v.length - 1))]; };
  const [share, ofCost] = est(every, own, c.found);
  return { share, ofCost, shareLow: at(0, 0.1), low: at(1, 0.1), high: at(1, 0.9) };
}
// null: nothing likely was found, or too little to say.
export async function findLikely(dir: string, raw: RawScan, on: (share: number) => void = () => {}, per = 150): Promise<Likely | null | undefined> {
  const k = await classifier(); if (!k) return undefined;
  const { of, got } = await sample(dir, new Set(raw.commits.map((c) => c.sha)), per, on); if (!got.length || of < 1) return null;
  const size = sizeFactor(raw), ps = await Promise.all(got.map(score)), tok = got.map((r) => { const m = r.squash ? model.squash : model.commit; return Math.exp(m.a + m.b * Math.log(Math.min(8000, Math.max(1, r.lines)))) * size; });
  const last = Object.keys(k.c.perToken).sort().at(-1)!, cost = got.map((r, i) => tok[i] * (k.c.perToken[r.date!] ?? k.c.perToken[last])), sum = (x: number[]) => x.reduce((a, v) => a + v, 0);
  const s = likelyShare(ps, got, cost, k.c), t = likelyShare(ps, got, tok, k.c, 1), whole = (sum(cost) / got.length) * of;
  // A repo with no mark at all gets a figure only when its whole range is above zero: people who avoid agents must not be billed for a guess.
  if (s.share <= 0 || s.ofCost <= 0 || (!raw.commits.length && !(s.shareLow > 0 && s.low > 0))) return null;
  // Too few commits to say how it moved month by month, so the money follows the repo's own activity and how common agents were by then.
  const months: Record<string, number> = {}; got.forEach((r, i) => { months[r.date!] = (months[r.date!] ?? 0) + cost[i]; });
  let by = Object.entries(months).map(([m, v]) => [m, v * (k.c.wave[m] ?? k.c.wave[last] ?? 1)] as const).filter(([, v]) => v > 0); if (!by.length) by = Object.entries(months);
  const all = by.reduce((a, [, v]) => a + v, 0), n = Math.round(of);
  return { commits: Math.round(s.share * n), of: n, share: s.share, usd: s.ofCost * whole, low: s.low * whole, high: s.high * whole, tokens: t.ofCost * (sum(tok) / got.length) * of, months: Object.fromEntries(by.sort().map(([m, v]) => [m, v / all])) };
}
