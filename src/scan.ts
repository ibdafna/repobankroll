// Clone, read, delete. The caller keeps what it needs. The raw record keeps what each commit showed; prices and estimates are applied later.
import { clone, readHistory, countFiles, type AgentCommit, type Watch } from "./git";
import { anyPulls, branchesOf, pullsWith, PREFIXES, type Pulls } from "./branches";
import type { Likely } from "./estimate";
import { guarded, check, timed, more as extend, type Spent } from "./limits";
import { rm } from "node:fs/promises";
import { rmSync, readdirSync, readFileSync, renameSync, existsSync } from "node:fs";

export type RawScan = { repo: string; scannedAt: string; total: number; bots: number; stated: number; commits: AgentCommit[]; titles?: Record<number, string>; files?: number; likely?: Likely | null; about?: About; pending?: boolean }; // files: in the codebase today; about: for a pasted repo; pending: branch names, which can change the figure, are not read yet
export type About = { stars: number; lang: string | null; about: string | null };
export const DATA = new URL("../data", import.meta.url).pathname; // what this version came with: the ranking and what it is worked out from
const file = (repo: string) => `${DATA}/scans/${repo.toLowerCase().replace("/", "__")}.json.gz`;
export const saveScan = (raw: RawScan) => saveAs(file(raw.repo), raw);
// Written beside the old file and then put in its place, so a full disk or a restart partway leaves the old one whole.
export async function saveAs(to: string, what: unknown) {
  const part = `${to}.${crypto.randomUUID()}.part`;
  try { await Bun.write(part, Bun.gzipSync(JSON.stringify(what))); renameSync(part, to); } catch (e) { rmSync(part, { force: true }); throw e; }
}
export function readSaved<T>(from: string): T | null {
  if (!existsSync(from)) return null;
  try { return JSON.parse(new TextDecoder().decode(Bun.gunzipSync(readFileSync(from)))); } catch (e) { console.error(from, "can't be read, so it counts as not scanned:", String(e)); return null; }
}

// What a watched scan says as it goes. share: how far a stage is, 0 to 1. sized: signed commits whose size is now known, with what pricing them needs.
export type Progress = { spent?: Spent; copying?: (share: number) => void; found?: Watch["found"]; sized?: (batch: AgentCommit[], repo: Pick<RawScan, "repo" | "files">) => void; checking?: (share: number) => void };
// A visitor sees a figure as soon as the history is read: `first` gets that scan. Branch names are part of it when GitHub gives them the quick way. If not,
// they come from its search, which allows only a few questions a minute, so they are read after that, and the scan returned at the end includes them. `first` returns false to skip them.
// A visitor's scan, the kind with `first`, is held to the limits in limits.ts.
export async function scan(repo: string, on: Progress = {}, known?: Record<number, string>, first?: (raw: RawScan) => Promise<boolean>, unmarked?: (dir: string, raw: RawScan, on?: (share: number) => void) => Promise<Likely | null | undefined>, about?: About): Promise<RawScan | null> {
  const disk = process.env.WORK_DIR ?? "/tmp", dir = `${disk}/scan-${crypto.randomUUID()}`;
  const work = async () => {
    const got = await timed("clone", () => clone(repo, dir, on.copying));
    if (got === "missing") return null;
    const files = got === "ok" ? await countFiles(dir) : undefined;
    let more = false; // whether branch names are still to come, from search
    const quick = async (prs: number[]) => { const b = await timed("names", () => branchesOf(repo, prs)); more = !b; return b ?? {}; };
    const read = async (pulls?: Record<number, string> | typeof quick) => {
      const h = got === "quiet" ? { commits: [], total: 0, bots: 0, stated: 0, titles: {} } : await readHistory(dir, true, { found: on.found, sized: on.sized && ((batch) => on.sized!(batch, { repo, files })) }, pulls);
      on.checking?.(0);
      const raw: RawScan = { repo, scannedAt: new Date().toISOString(), ...h, ...(files ? { files } : {}), ...(about ? { about } : {}), ...(more ? { pending: true } : {}) };
      if (unmarked && got === "ok") { const l = await timed("sample", () => unmarked(dir, raw, on.checking)).catch((e) => { check(); console.log(repo, "unmarked work not read:", String(e)); return undefined; }); if (l !== undefined) raw.likely = l; }
      if (unmarked && got === "quiet") raw.likely = null;
      return raw;
    };
    const branches = async () => {
      const found: Pulls = {}; // undefined at the end: GitHub wouldn't say
      try { if (await anyPulls(repo)) for (const p of PREFIXES) await pullsWith(p, [repo], found); } catch (e) { check(); console.log(repo, "branch names not read:", String(e)); return; }
      return found[repo.toLowerCase()] ?? {};
    };
    if (known || got === "quiet") { const raw = await read(known); await first?.(raw); return raw; }
    if (!first) return await read(await branches());
    const raw = await read(quick);
    if (!more) { await first(raw); return raw; }
    on = {}; // there is a figure, so nobody is watching the second look
    if (!(await first(raw))) return raw;
    extend(20); // waiting for GitHub's search takes minutes and costs nothing here
    const pulls = await branches(); if (!pulls) return raw; // still pending, so it is asked again later
    more = false; if (Object.keys(pulls).length) return await read(pulls);
    const { pending, ...same } = raw; return same;
  };
  try { return first ? await guarded(dir, disk, work, on.spent) : await work(); }
  finally { await rm(dir, { recursive: true, force: true }).catch((e) => console.error(dir, "not deleted:", String(e))); }
}
export const hasScan = (repo: string) => existsSync(file(repo));
export function* allScans(): Generator<RawScan> {
  for (const f of readdirSync(`${DATA}/scans`)) if (f.endsWith(".gz")) yield JSON.parse(new TextDecoder().decode(Bun.gunzipSync(readFileSync(`${DATA}/scans/${f}`))));
}
export const savedScan = (repo: string) => readSaved<RawScan>(file(repo));
