// Everything the page needs, held in memory: scans on disk, estimates computed at start, stars from GitHub.
import { allScans, DATA, type RawScan } from "./scan";
import { estimate, type Detail } from "./estimate";

export type Meta = { stars: number; lang: string | null; about: string | null; starRank: number | null; added: boolean };
export type Entry = Detail & Meta & { rank: number };
type Top = { full_name: string; stargazers_count: number; language: string | null; description: string | null };

const top: Top[] = await Bun.file(`${DATA}/top.json`).json();
top.sort((a, b) => b.stargazers_count - a.stargazers_count);
const metaFile = Bun.file(`${DATA}/added.json`);
const added: Record<string, Omit<Meta, "starRank" | "added">> = (await metaFile.exists()) ? await metaFile.json() : {};
const starred = new Map(top.map((t, i) => [t.full_name.toLowerCase(), { stars: t.stargazers_count, lang: t.language, about: t.description, starRank: i + 1, added: false } as Meta]));

const entries = new Map<string, Entry>();
let ranked: Entry[] = [];
export const TOP_COUNT = top.length;

function put(raw: RawScan) {
  const key = raw.repo.toLowerCase(), a = added[key];
  const meta = starred.get(key) ?? { stars: a?.stars ?? 0, lang: a?.lang ?? null, about: a?.about ?? null, starRank: null, added: true };
  entries.set(key, { ...estimate(raw), ...meta, rank: 0 });
}
function rank() { ranked = [...entries.values()].sort((a, b) => b.usd - a.usd || b.stars - a.stars); ranked.forEach((e, i) => (e.rank = i + 1)); }
for (const raw of allScans()) put(raw);
rank();

export const getRanked = () => ranked;
export const getEntry = (repo: string) => entries.get(repo.toLowerCase());
export async function addScan(raw: RawScan) {
  const key = raw.repo.toLowerCase();
  if (!starred.has(key)) {
    const r = await fetch(`https://api.github.com/repos/${raw.repo}`, { headers: { "User-Agent": "repobankroll", ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) } }).catch(() => null);
    const d: any = r?.ok ? await r.json() : null;
    added[key] = { stars: d?.stargazers_count ?? 0, lang: d?.language ?? null, about: d?.description ?? null };
    await Bun.write(metaFile, JSON.stringify(added));
  }
  put(raw); rank();
}
// One short row per repo for the table: the page asks for the rest when a row opens.
export const row = (e: Entry) => ({
  r: e.repo, n: e.rank, s: e.starRank, st: e.stars, u: Math.round(e.usd * 100) / 100, t: Math.round(e.tokens / 1e6), c: e.commits, a: e.signed + (e.likely?.commits ?? 0),
  f: e.fam.map((x) => Math.round(x)), m: e.months.map((m) => m.map((x) => Math.round(x))), l: e.lang, ...(e.added ? { x: 1 } : {}),
});
