import { expect, test } from "bun:test";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { $ } from "bun";
process.env.SCAN_PROTOCOLS = "https:file"; // these repos are on this disk
import { guarded, LIMITS, TooBig, spawnGit } from "../src/limits";
import { each, run, readHistory } from "../src/git";

const dir = () => mkdtempSync(tmpdir() + "/lim-");
async function repo(fast: string) { const d = dir() + "/r.git"; await $`git init -q --bare -b main ${d}`; await $`git -C ${d} fast-import --quiet < ${new Response(fast)}`.quiet(); return d; }
const commit = (msg: string, body = "") => `commit refs/heads/main\ncommitter A <a@b.c> 1767225600 +0000\ndata ${Buffer.byteLength(msg)}\n${msg}\n${body}\n`;
const why = (p: Promise<unknown>) => p.then(() => "finished", (e) => (e instanceof TooBig ? e.message : "other: " + e));

test("a scan that runs too long, fills the disk or says too much is stopped, and git with it", async () => {
  const d = dir(), was = { ...LIMITS };
  try {
    LIMITS.minutes = 0.01;
    const t = Date.now(); let pid = 0;
    expect(await why(guarded(d, d, async () => { const p = spawnGit(["git", "cat-file", "--batch"], {}); await run(["sh", "-c", "sleep 30 & sleep 30"]); await p.done; }))).toBe("time");
    expect(Date.now() - t).toBeLessThan(5000);
    LIMITS.minutes = 1; LIMITS.disk = 20e6;
    expect(await why(guarded(d, d, () => run(["sh", "-c", `for i in 1 2 3 4 5 6; do head -c 10000000 /dev/zero > ${d}/$i; done; sleep 30`])))).toBe("disk");
    LIMITS.disk = was.disk; LIMITS.record = 1e6; LIMITS.commits = 50;
    const long = await repo(commit("x".repeat(3e6)));
    expect(await why(guarded(long, d, () => readHistory(long)))).toBe("one commit's size");
    const many = await repo(Array.from({ length: 80 }, (_, i) => commit("c" + i)).join(""));
    expect(await why(guarded(many, d, () => readHistory(many)))).toBe("commits");
    expect((await readHistory(many)).total).toBe(80); // our own scans are not held to it
    LIMITS.free = 1e18; expect(await why(guarded(d, d, async () => 1))).toStartWith("other: Error: the disk is nearly full");
  } finally { Object.assign(LIMITS, was); }
});
test("git gets none of the server's keys, and only talks https", async () => {
  process.env.GITHUB_TOKEN ??= "test-token"; const d = dir();
  const env = (await guarded(d, d, () => run(["env"]))).out;
  expect(env).not.toContain("GITHUB_TOKEN"); expect(env).toContain("GIT_ALLOW_PROTOCOL=");
  process.env.SCAN_PROTOCOLS = "https";
  const r = await guarded(d, d, () => run(["git", "clone", "file://" + d, d + "/x"])); process.env.SCAN_PROTOCOLS = "https:file";
  expect(r.code).not.toBe(0); expect(r.err).toContain("not allowed"); expect(existsSync(d + "/x/HEAD")).toBe(false);
});
