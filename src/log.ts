// What the site did, in a file on the volume as well: the host shows only its last lines, and a busy day has to be read afterwards. Never who asked.
import { appendFile, rename, stat } from "node:fs/promises";
const FILE = process.env.DATA_DIR ? `${process.env.DATA_DIR}/site.log` : null, MOST = 5e6; // two files of this size at most
let last: Promise<unknown> = Promise.resolve();
export function logLine(text: string) {
  const line = text.replace(/\p{Cc}/gu, " "); console.log(line); if (!FILE) return;
  last = last.then(async () => { if (((await stat(FILE).catch(() => null))?.size ?? 0) > MOST) await rename(FILE, FILE + ".1"); await appendFile(FILE, `${new Date().toISOString()} ${line}\n`); }).catch((e) => console.error("log not written:", String(e)));
}
