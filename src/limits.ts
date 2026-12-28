// A visitor picks what git reads here, so a scan runs inside limits: how long it takes, how much disk and memory it uses, how much it may say.
// Only visitors' scans are held to them (`guarded`). src/bulk.ts reads repos we chose, some of them huge.
import { AsyncLocalStorage } from "node:async_hooks";
import { readdir, stat, statfs } from "node:fs/promises"; // a busy disk can take seconds to answer, and the site must not wait for it

const GB = 1e9, env = (k: string, d: number) => +(process.env[k] ?? d);
export const LIMITS = {
  minutes: env("SCAN_MINUTES", 6),       // to the first figure; branch names get their own clock after it
  disk: env("SCAN_DISK_GB", 3) * GB,     // one scan's copy
  free: env("DISK_FREE_GB", 3) * GB,     // always left free on the disk
  memory: env("SCAN_MEMORY_GB", 1) * GB, // each git process
  output: 700e6, record: 64e6,           // what one command may print, and one commit of it
  commits: 400_000, files: 1_000_000,    // since January 2025, and changed by marked commits
};
export class TooBig extends Error {}
export type Spent = Record<string, number>; // seconds a scan waited for each thing, for the log
type Guard = { stop: AbortController; clock: (minutes: number) => void; spent: Spent };
const current = new AsyncLocalStorage<Guard>();
export const inGuard = () => !!current.getStore();
export const check = () => current.getStore()?.stop.signal.throwIfAborted();
export const more = (minutes: number) => current.getStore()?.clock(minutes);
export async function timed<T>(what: string, work: () => Promise<T>): Promise<T> { const g = current.getStore(), t = performance.now(); try { return await work(); } finally { if (g) g.spent[what] = (g.spent[what] ?? 0) + (performance.now() - t) / 1000; } }
export const cap = (n: number, max: number, what: string) => { if (n > max && inGuard()) throw new TooBig(what); };

// Output that is ready is handed over without a break, so whatever reads a lot of it calls this now and then to let the site answer visitors.
let rested = 0;
export async function breathe() { if (performance.now() - rested > 20) { await new Promise((r) => setImmediate(r)); rested = performance.now(); } }

async function sizeOf(dir: string) {
  let n = 0;
  try { for (const f of (await readdir(dir, { recursive: true })) as string[]) try { n += (await stat(`${dir}/${f}`)).blocks * 512; } catch {} } catch {}
  return n;
}
export const freeDisk = async (dir: string) => { const s = await statfs(dir); return s.bavail * s.bsize; };

export async function guarded<T>(dir: string, disk: string, work: () => Promise<T>, spent: Spent = {}): Promise<T> {
  if ((await freeDisk(disk)) < LIMITS.free + LIMITS.disk) throw new Error("the disk is nearly full"); // room for this scan before it starts
  const stop = new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined;
  const clock = (minutes: number) => { clearTimeout(timer); timer = setTimeout(() => stop.abort(new TooBig("time")), minutes * 60_000); };
  let looking = false;
  const watch = setInterval(async () => { if (looking) return; looking = true; try { if ((await sizeOf(dir)) > LIMITS.disk || (await freeDisk(disk)) < LIMITS.free) stop.abort(new TooBig("disk")); } catch {} looking = false; }, 500);
  clock(LIMITS.minutes);
  try { return await current.run({ stop, clock, spent }, work); }
  catch (e) { throw stop.signal.aborted ? stop.signal.reason : e; }
  finally { clearTimeout(timer); clearInterval(watch); }
}

// Every git process starts here. It gets no key and no settings of ours, runs behind the website in line for the processor, and is the first
// thing the system ends if memory runs out. With SCAN_USER it also runs as that user, who can write only to the copies.
const USER = process.env.SCAN_USER, LINUX = process.platform === "linux";
const SETTINGS: [string, string][] = [["core.hooksPath", "/dev/null"], ["http.lowSpeedLimit", "1000"], ["http.lowSpeedTime", "150"]];
export function spawnGit(args: string[], o: { stdin?: string; env?: Record<string, string>; timeout?: number; onLine?: (line: string) => void } = {}) {
  const g = current.getStore(); g?.stop.signal.throwIfAborted();
  const set = g ? [...SETTINGS, ["core.bigFileThreshold", "50m"], ["pack.threads", "2"]] : SETTINGS; // a file over 50 MB counts as binary
  const box = !LINUX ? [] : [
    ...(USER ? ["setpriv", `--reuid=${USER}`, `--regid=${USER}`, "--clear-groups", "--no-new-privs", "--"] : []),
    "choom", "-n", "1000", "--", "nice", "-n", "10",
    ...(g ? ["prlimit", "--core=0", `--data=${LIMITS.memory}`, `--fsize=${LIMITS.disk}`, "--"] : []),
  ];
  const p = Bun.spawn([...box, ...args], {
    stdin: o.stdin !== undefined ? new Blob([o.stdin]) : "ignore", stdout: "pipe", stderr: "pipe", detached: true,
    env: {
      PATH: process.env.PATH!, HOME: "/nonexistent", LC_ALL: "C.UTF-8", GIT_TERMINAL_PROMPT: "0", GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_ALLOW_PROTOCOL: g ? process.env.SCAN_PROTOCOLS ?? "https" : "https:file",
      GIT_CONFIG_COUNT: String(set.length), ...Object.fromEntries(set.flatMap(([k, v], i) => [[`GIT_CONFIG_KEY_${i}`, k], [`GIT_CONFIG_VALUE_${i}`, v]])), ...o.env,
    },
  });
  const kill = () => { try { process.kill(-p.pid, 9); } catch {} try { p.kill(9); } catch {} }; // git starts helpers of its own: end the whole group
  const t = o.timeout ? setTimeout(kill, o.timeout) : undefined;
  g?.stop.signal.addEventListener("abort", kill, { once: true });
  const done = p.exited.then((code) => { clearTimeout(t); g?.stop.signal.removeEventListener("abort", kill); return code; });
  return { out: p.stdout, err: head(p.stderr, o.onLine), done, kill };
}
// The start of what a command complained about; the rest is read and dropped, so it can't fill memory.
// With onLine, progress goes there instead, a line at a time, and only the rest is kept.
async function head(s: ReadableStream<Uint8Array>, onLine?: (line: string) => void) {
  let t = "", part = ""; const d = new TextDecoder();
  const line = (l: string) => { if (/^(remote: )?[A-Z][a-z]+ [a-z]+: +\d+/.test(l)) onLine!(l); else if (t.length < 4000 && l.trim()) t += l + "\n"; };
  for await (const c of s) {
    const x = d.decode(c, { stream: true });
    if (!onLine) { if (t.length < 4000) t += x; continue; }
    const ls = (part + x).split(/[\r\n]/); part = ls.pop()!.slice(-4000); ls.forEach(line);
  }
  if (part && onLine) line(part);
  return t.slice(0, 4000).replace(/[^\P{Cc}\n]/gu, " "); // a server can say anything here, and it ends up in our log
}
