// Clone, read, delete. The raw record keeps what each commit showed; prices and estimates are applied later.
import { clone, readHistory, countFiles, type AgentCommit, type Watch } from "./git";
import { anyPulls, pullsWith, PREFIXES, type Pulls } from "./branches";
import type { Likely } from "./estimate";
import { guarded, check, more } from "./limits";
import { mkdirSync, rmSync, readdirSync, readFileSync, existsSync } from "node:fs";

export type RawScan = { repo: string; scannedAt: string; total: number; bots: number; stated: number; commits: AgentCommit[]; titles?: Record<number, string>; files?: number; likely?: Likely | null }; // files: in the codebase today
export const DATA = process.env.DATA_DIR ?? new URL("../data", import.meta.url).pathname;
const file = (repo: string) => `${DATA}/scans/${repo.toLowerCase().replace("/", "__")}.json.gz`;
mkdirSync(`${DATA}/scans`, { recursive: true });

// What a watched scan says as it goes. share: how far a stage is, 0 to 1. sized: signed commits whose size is now known, with what pricing them needs.
export type Progress = { copying?: (share: number) => void; found?: Watch["found"]; sized?: (batch: AgentCommit[], repo: Pick<RawScan, "repo" | "files">) => void; checking?: (share: number) => void };
// A visitor sees a figure as soon as the history is read: `first` gets that scan. Branch names come from GitHub's search, which allows
// only a few questions a minute, so they are read after that, and the scan returned at the end includes them. `first` returns false to skip them.
// A visitor's scan, the kind with `first`, is held to the limits in limits.ts.
export async function scan(repo: string, on: Progress = {}, known?: Record<number, string>, first?: (raw: RawScan) => Promise<boolean>, unmarked?: (dir: string, raw: RawScan, on?: (share: number) => void) => Promise<Likely | null | undefined>): Promise<RawScan | null> {
  const disk = process.env.WORK_DIR ?? "/tmp", dir = `${disk}/scan-${crypto.randomUUID()}`;
  const work = async () => {
    const got = await clone(repo, dir, on.copying);
    if (got === "missing") return null;
    const files = got === "ok" ? await countFiles(dir) : undefined;
    const read = async (pulls?: Record<number, string>) => {
      const h = got === "quiet" ? { commits: [], total: 0, bots: 0, stated: 0, titles: {} } : await readHistory(dir, true, { found: on.found, sized: on.sized && ((batch) => on.sized!(batch, { repo, files })) }, pulls);
      on.checking?.(0);
      const raw: RawScan = { repo, scannedAt: new Date().toISOString(), ...h, ...(files ? { files } : {}) };
      if (unmarked && got === "ok") { const l = await unmarked(dir, raw, on.checking).catch((e) => { check(); console.log(repo, "unmarked work not read:", String(e)); return undefined; }); if (l !== undefined) raw.likely = l; }
      if (unmarked && got === "quiet") raw.likely = null;
      await Bun.write(file(repo), Bun.gzipSync(JSON.stringify(raw)));
      return raw;
    };
    const branches = async () => {
      const found: Pulls = {};
      try { if (await anyPulls(repo)) for (const p of PREFIXES) await pullsWith(p, [repo], found); } catch (e) { console.log(repo, "branch names not read:", String(e)); }
      return found[repo.toLowerCase()];
    };
    if (known || got === "quiet") { const raw = await read(known); await first?.(raw); return raw; }
    if (!first) return await read(await branches());
    const raw = await read();
    on = {}; // there is a figure, so nobody is watching the second look
    if (!(await first(raw))) return raw;
    more(20); // waiting for GitHub's search takes minutes and costs nothing here
    const pulls = await branches();
    return pulls ? await read(pulls) : raw;
  };
  try { return first ? await guarded(dir, disk, work) : await work(); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
export const hasScan = (repo: string) => existsSync(file(repo));
export function* allScans(): Generator<RawScan> {
  for (const f of readdirSync(`${DATA}/scans`)) if (f.endsWith(".gz")) yield JSON.parse(new TextDecoder().decode(Bun.gunzipSync(readFileSync(`${DATA}/scans/${f}`))));
}
export const savedScan = (repo: string): RawScan | null => (hasScan(repo) ? JSON.parse(new TextDecoder().decode(Bun.gunzipSync(readFileSync(file(repo))))) : null);
