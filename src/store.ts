// The ranking is GitHub's most starred repos and nothing else: anyone can make a repo with forged agent commits, or a rude name, and paste it in.
// A pasted repo gets its own page, images and place, "where it would stand", but never a row others see, and it moves nobody else's number.
import { savedScan, saveAs, readSaved, DATA, type RawScan } from "./scan";
import { mkdirSync } from "node:fs";
import { estimate, type Detail } from "./estimate";

export type Meta = { stars: number; lang: string | null; about: string | null; starRank: number | null; added: boolean };
export type Entry = Detail & Meta & { rank: number };
type Top = { full_name: string; stargazers_count: number; language: string | null; description: string | null };

const top: Top[] = await Bun.file(`${DATA}/top.json`).json();
top.sort((a, b) => b.stargazers_count - a.stargazers_count);
const starred = new Map(top.map((t, i) => [t.full_name.toLowerCase(), { stars: t.stargazers_count, lang: t.language, about: t.description, starRank: i + 1, added: false } as Meta]));

const entries = new Map<string, Entry>(), pasted = new Map<string, Entry>(); // pasted: the last 1,000 asked for; all are on disk
// Only the finished result of a visitor's scan is kept, a few KB. Every commit of a huge repo would fill the disk, and take seconds to read back.
const KEPT = `${process.env.DATA_DIR ?? DATA}/pasted`, file = (key: string) => `${KEPT}/${key.replace("/", "__")}.json.gz`; mkdirSync(KEPT, { recursive: true });
let ranked: Entry[] = [];
export const TOP_COUNT = top.length;

function entryOf(raw: RawScan): Entry {
  const meta = starred.get(raw.repo.toLowerCase()) ?? { stars: 0, lang: null, about: null, ...raw.about, starRank: null, added: true };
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
  const saved = starred.has(key) ? null : readSaved<Entry>(file(key)); return saved ? stand(keep(key, saved)) : undefined;
}
export const isRanked = (repo: string) => starred.has(repo.toLowerCase());
export async function addScan(raw: RawScan) { const key = raw.repo.toLowerCase(), e = keep(key, entryOf(raw)); await saveAs(file(key), e); } // a visitor's scan. The ranked repos are only ever scanned by us
// One short row per repo for the table: the page asks for the rest when a row opens.
export const row = (e: Entry) => ({
  r: e.repo, n: e.rank, s: e.starRank, st: e.stars, u: Math.round(e.usd * 100) / 100, t: Math.round(e.tokens / 1e6), c: e.commits, a: e.signed + (e.likely?.commits ?? 0),
  f: e.fam.map((x) => Math.round(x)), m: e.months.map((m) => m.map((x) => Math.round(x))), l: e.lang, ...(e.added ? { x: 1 } : {}),
});
