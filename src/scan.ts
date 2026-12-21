// Clone, read, delete. The raw record keeps what each commit showed; prices and estimates are applied later.
import { clone, readHistory, countFiles, type AgentCommit } from "./git";
import { pullsWith, PREFIXES, type Pulls } from "./branches";
import { mkdirSync, rmSync, readdirSync, readFileSync, existsSync } from "node:fs";

export type RawScan = { repo: string; scannedAt: string; total: number; bots: number; stated: number; commits: AgentCommit[]; titles?: Record<number, string>; files?: number }; // files: in the codebase today
export const DATA = process.env.DATA_DIR ?? new URL("../data", import.meta.url).pathname;
const file = (repo: string) => `${DATA}/scans/${repo.toLowerCase().replace("/", "__")}.json.gz`;
mkdirSync(`${DATA}/scans`, { recursive: true });

export type Progress = (state: "copying" | "reading" | "pricing", commits?: number) => void;
export async function scan(repo: string, on: Progress = () => {}, known?: Record<number, string>): Promise<RawScan | null> {
  const dir = `${process.env.WORK_DIR ?? "/tmp"}/scan-${crypto.randomUUID()}`;
  try {
    on("copying");
    const got = await clone(repo, dir);
    if (got === "missing") return null;
    const found: Pulls = {};
    if (!known && got === "ok") for (const p of PREFIXES) await pullsWith(p, [repo], found).catch((e) => console.log(repo, "branch names not read:", String(e)));
    const h = got === "quiet" ? { commits: [], total: 0, bots: 0, stated: 0, titles: {} } : await readHistory(dir, true, (n) => on("reading", n), known ?? found[repo.toLowerCase()]);
    const files = got === "ok" ? await countFiles(dir) : undefined;
    on("pricing");
    const raw: RawScan = { repo, scannedAt: new Date().toISOString(), ...h, ...(files ? { files } : {}) };
    await Bun.write(file(repo), Bun.gzipSync(JSON.stringify(raw)));
    return raw;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
export const hasScan = (repo: string) => existsSync(file(repo));
export function* allScans(): Generator<RawScan> {
  for (const f of readdirSync(`${DATA}/scans`)) if (f.endsWith(".gz")) yield JSON.parse(new TextDecoder().decode(Bun.gunzipSync(readFileSync(`${DATA}/scans/${f}`))));
}
