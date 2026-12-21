// bun research/branches.ts [prefix ...]   asks GitHub which merged pull requests in every scanned repo came from an agent's branch. Writes data/pulls.json as it goes.
import { allScans, DATA } from "../src/scan";
import { pullsWith, PREFIXES, type Pulls } from "../src/branches";
const f = `${DATA}/pulls.json`, saved: { done: string[]; pulls: Pulls } = (await Bun.file(f).exists()) ? await Bun.file(f).json() : { done: [], pulls: {} };
const repos = [...allScans()].map((r) => r.repo).sort(), STEP = 20;
for (const prefix of process.argv.length > 2 ? process.argv.slice(2) : PREFIXES)
  for (let i = 0; i < repos.length; i += STEP) {
    const key = `${prefix}${i}`; if (saved.done.includes(key)) continue;
    try { console.log(key, await pullsWith(prefix, repos.slice(i, i + STEP), saved.pulls)); saved.done.push(key); await Bun.write(f, JSON.stringify(saved)); }
    catch (e) { console.log("FAIL", key, String(e)); }
  }
console.log("FINISHED");
