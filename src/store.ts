// The ranking is GitHub's most starred repos and nothing else: anyone can make a repo with forged agent commits, or a rude name, and paste it in.
// A pasted repo gets its own page, images and place, "where it would stand", but never a row others see, and it moves nobody else's number.
import { savedScan, DATA, type RawScan } from "./scan";
import { estimate, type Detail } from "./estimate";

export type Meta = { stars: number; lang: string | null; about: string | null; starRank: number | null; added: boolean };
export type Entry = Detail & Meta & { rank: number };
type Top = { full_name: string; stargazers_count: number; language: string | null; description: string | null };

const top: Top[] = await Bun.file(`${DATA}/top.json`).json();
top.sort((a, b) => b.stargazers_count - a.stargazers_count);
const metaFile = Bun.file(`${DATA}/added.json`);
const added: Record<string, Omit<Meta, "starRank" | "added">> = (await metaFile.exists()) ? await metaFile.json() : {};
const starred = new Map(top.map((t, i) => [t.full_name.toLowerCase(), { stars: t.stargazers_count, lang: t.language, about: t.description, starRank: i + 1, added: false } as Meta]));

const entries = new Map<string, Entry>(), pasted = new Map<string, Entry>(); // pasted: read from disk when asked for, the latest 1,000 kept
let ranked: Entry[] = [];
export const TOP_COUNT = top.length;

function entryOf(raw: RawScan): Entry {
  const key = raw.repo.toLowerCase(), a = added[key];
  const meta = starred.get(key) ?? { stars: a?.stars ?? 0, lang: a?.lang ?? null, about: a?.about ?? null, starRank: null, added: true };
  return { ...estimate(raw), ...meta, rank: 0 };
}
function rank() { ranked = [...entries.values()].sort((a, b) => b.usd - a.usd || b.stars - a.stars); ranked.forEach((e, i) => (e.rank = i + 1)); }
for (const t of top) { const raw = savedScan(t.full_name); if (raw) entries.set(raw.repo.toLowerCase(), entryOf(raw)); }
rank();

export const getRanked = () => ranked;
const stand = (e: Entry) => { const i = ranked.findIndex((x) => x.usd < e.usd); e.rank = i < 0 ? ranked.length + 1 : i + 1; return e; };
const keep = (key: string, e: Entry) => { pasted.delete(key); pasted.set(key, e); if (pasted.size > 1000) pasted.delete(pasted.keys().next().value!); return e; };
export function getEntry(repo: string): Entry | undefined {
  const key = repo.toLowerCase(), e = entries.get(key) ?? pasted.get(key); if (e) return e.added ? stand(e) : e;
  const raw = starred.has(key) ? null : savedScan(key); return raw ? stand(keep(key, entryOf(raw))) : undefined;
}
export async function addScan(raw: RawScan, info?: any) { // info: what GitHub said about the repo, if it was asked already
  const key = raw.repo.toLowerCase();
  if (!starred.has(key)) {
    const r = info ? null : await fetch(`https://api.github.com/repos/${raw.repo}`, { headers: { "User-Agent": "repobankroll", ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) } }).catch(() => null);
    const d: any = info ?? (r?.ok ? await r.json() : null);
    added[key] = { stars: d?.stargazers_count ?? 0, lang: d?.language ?? null, about: d?.description ?? null };
    await Bun.write(metaFile, JSON.stringify(added));
  }
  if (starred.has(key)) { entries.set(key, entryOf(raw)); rank(); } else keep(key, entryOf(raw));
  return starred.has(key);
}
// One short row per repo for the table: the page asks for the rest when a row opens.
export const row = (e: Entry) => ({
  r: e.repo, n: e.rank, s: e.starRank, st: e.stars, u: Math.round(e.usd * 100) / 100, t: Math.round(e.tokens / 1e6), c: e.commits, a: e.signed + (e.likely?.commits ?? 0),
  f: e.fam.map((x) => Math.round(x)), m: e.months.map((m) => m.map((x) => Math.round(x))), l: e.lang, ...(e.added ? { x: 1 } : {}),
});
