import { allScans } from "../src/scan";
import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { $ } from "bun";
import { readHistory, reachBack } from "../src/git";
import { estimate, runningUsd, FAMILIES, familyOf, tokensOf, tokensPerCommit, dollarsPerToken } from "../src/estimate";

// A small repo with every shape the scanner has to tell apart, cloned the way the scanner clones GitHub.
async function fixture() {
  const src = mkdtempSync(tmpdir() + "/src-"), dst = mkdtempSync(tmpdir() + "/dst-") + "/r.git";
  const g = (...a: string[]) => $`git -C ${src} -c user.name=Ada -c user.email=ada@example.com -c commit.gpgsign=false ${a}`.quiet();
  const commit = async (file: string, lines: number, msg: string) => { await Bun.write(`${src}/${file}`, Array.from({ length: lines }, (_, i) => `${file} ${i}`).join("\n") + "\n"); await g("add", "-A"); await g("commit", "-q", "-m", msg); };
  const by = "\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>";
  await g("init", "-q", "-b", "main"); await g("config", "uploadpack.allowFilter", "true"); await g("config", "uploadpack.allowAnySHA1InWant", "true");
  await commit("a.ts", 10, "human work"); await commit("f.ts", 4, "fix: squashed from an agent branch (#8)");
  await commit("b.ts", 20, "feat: squash (#7)" + by);
  await commit("package-lock.json", 5000, "chore: lockfile only" + by);
  await g("checkout", "-q", "-b", "codex/fix"); await commit("c.ts", 5, "unsigned work on an agent branch"); await commit("d.ts", 7, "signed work in the same pull request" + by);
  await g("checkout", "-q", "main"); await commit("e.ts", 3, "more human work"); await g("merge", "-q", "--no-ff", "codex/fix", "-m", "Merge pull request #9 from ada/codex/fix");
  await $`git clone -q --bare --single-branch --no-tags --filter=blob:none file://${src} ${dst}`.quiet();
  return dst;
}

test("reads signatures, pull requests and sizes from a partial clone", async () => {
  const h = await readHistory(await fixture());
  expect(h.total).toBe(7);
  const got = Object.fromEntries(h.commits.map((c) => [c.subject.split(" ").slice(0, 2).join(" "), [c.lines, c.pr, c.squash, c.det.evidence]]));
  expect(got).toEqual({
    "feat: squash": [20, 7, true, "model"], "chore: lockfile": [0, null, false, "model"],
    "unsigned work": [5, 9, false, "branch"], "signed work": [7, 9, false, "model"],
  });
  const d = estimate({ repo: "a/b", scannedAt: "", ...h });
  expect(d.signed).toBe(4);
  expect(d.fam.reduce((a, b) => a + b)).toBeCloseTo(d.usd, 6);
  expect(d.months.flat().reduce((a, b) => a + b)).toBeCloseTo(d.usd, 6);
  expect(d.prs.find((p) => p.pr === 9)?.commits).toBe(2);
});
test("a watched scan reads the same history, and its running figure ends at the marked total", async () => {
  const dir = await fixture(), plain = await readHistory(dir), seen: string[] = []; let usd = 0, found: number[] = [];
  const h = await readHistory(dir, true, { found: (...n) => (found = n), sized: (batch) => { seen.push(...batch.map((c) => c.sha)); usd += runningUsd({ repo: "a/b" }, batch); } });
  expect(h).toEqual(plain); expect(found).toEqual([8, 4]);
  expect(seen.sort()).toEqual(h.commits.map((c) => c.sha).sort());
  expect(usd).toBeCloseTo(estimate({ repo: "a/b", scannedAt: "", ...h }).marked, 9);
});
test("a squashed pull request takes its branch's tool from GitHub, unless the commit already says more", async () => {
  const dir = await fixture(), unsigned = (await readHistory(dir)).commits.some((c) => c.pr === 8);
  const h = await readHistory(dir, true, {}, { 7: "Codex", 8: "Codex" });
  const mark = (pr: number) => h.commits.find((c) => c.pr === pr)?.det;
  expect(unsigned).toBe(false);
  expect(mark(8)).toEqual({ marks: [{ tool: "Codex", model: null }], evidence: "branch", effort: null });
  expect(mark(7)?.marks[0].model).toBe("claude-opus-5.5");
});
test("bigger changes cost more, but far less than in proportion", () => {
  const t = (lines: number) => tokensOf({ lines, squash: true });
  expect(t(1000)).toBeGreaterThan(t(100)); expect(t(1000)).toBeLessThan(t(100) * 10); expect(t(1e6)).toBe(t(8000));
});
test("a pull request merged commit by commit is one change: more commits cost more, but less than one by one", () => {
  const make = (n: number, pr: number | null) => Array.from({ length: n }, (_, i) => ({ sha: String(i), date: "2026-10-01", subject: "", pr, squash: false, det: { marks: [], evidence: "model", effort: null }, lines: 400 / n, files: 1 }) as any);
  const sum = (n: number, pr: number | null) => tokensPerCommit(make(n, pr)).reduce((a, b) => a + b, 0);
  expect(sum(8, 3)).toBeGreaterThan(sum(2, 3)); expect(sum(8, 3)).toBeLessThan(sum(8, null));
  expect(sum(80, 3)).toBeCloseTo(sum(80, null), 0); // imported history stays separate commits
});

test("a maker's own tool counts as that maker's even when the model is missing", () => {
  const maker = (m: string | null, tool: string) => FAMILIES[familyOf(m, tool)].maker;
  expect(maker(null, "Codex")).toBe("OpenAI");
  expect(maker(null, "Claude Code")).toBe("Anthropic");
  expect(maker(null, "Jules")).toBe("Google");
  expect(["gemini-4-neon", "gemini-4", "gemini-3.1-pro"].map((m) => FAMILIES[familyOf(m, "Gemini CLI")].name)).toEqual(["Gemini 4 Neon", "Other Gemini 4", "Gemini 3, 2.5"]);
  expect(maker("grok-4.6", "Cursor")).toBe("Other makers");
  expect(maker(null, "Copilot")).toBe("Maker unknown");
  expect(maker("claude-opus-5.5", "Codex")).toBe("Anthropic"); // the named model wins over the tool
  expect(["gpt-6.3-astra", "gpt-6", "gpt-5.6-sol"].map((m) => FAMILIES[familyOf(m, "Codex")].name)).toEqual(["GPT-6 Astra", "Other GPT-6", "GPT-5"]);
});

test("unmarked work is added to a repo's figure, and borrowed commits are not", async () => {
  const { estimate, LIKELY, FAMILIES } = await import("../src/estimate");
  const id = Object.keys(LIKELY.repos).find((r) => LIKELY.repos[r].low > 0)!, l = LIKELY.repos[id], bare = { repo: id, scannedAt: "", total: l.of, bots: 0, stated: 0, commits: [] };
  const e = estimate(bare);
  expect(e.usd).toBeCloseTo(l.usd, 2); expect(e.marked).toBe(0); expect(e.fam[FAMILIES.length - 1]).toBeCloseTo(l.usd, 2);
  expect(e.months.flat().reduce((a, b) => a + b, 0)).toBeCloseTo(l.usd, -2);
  const none = estimate({ ...bare, repo: "nobody/unknown" }); expect(none.usd).toBe(0); expect(none.likely).toBeNull(); expect(none.checked).toBe(false);
  expect(estimate({ ...bare, repo: "anywhere-labs/dsh-desktop", total: 10_000 }).shared?.source).toBe("deepseek-ai/deepseek-harness");
});

test("the oldest commit since January 2025 counts, though its parent is older", async () => {
  const src = mkdtempSync(tmpdir() + "/src-"), dst = mkdtempSync(tmpdir() + "/dst-") + "/r.git";
  const commit = async (n: number, when: string, msg: string) => { await Bun.write(`${src}/a.ts`, "x\n".repeat(n)); await $`git -C ${src} add -A && git -C ${src} -c user.name=Ada -c user.email=ada@example.com commit -q -m ${msg}`.env({ ...process.env, GIT_COMMITTER_DATE: when, GIT_AUTHOR_DATE: when }).quiet(); };
  await $`git -C ${src} init -q -b main && git -C ${src} config uploadpack.allowFilter true && git -C ${src} config uploadpack.allowAnySHA1InWant true`.quiet();
  await commit(1, "2023-05-01T12:00:00Z", "older still"); await commit(500, "2024-05-01T12:00:00Z", "old"); await commit(503, "2026-05-01T12:00:00Z", "new\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>");
  await $`git clone -q --bare --single-branch --no-tags --filter=blob:none --shallow-since=2025-01-01T00:00:00Z file://${src} ${dst}`.quiet();
  expect((await readHistory(dst)).total).toBe(0);
  await reachBack(dst); const h = await readHistory(dst);
  expect([h.total, h.commits.length, h.commits[0].lines]).toEqual([1, 1, 3]);
});
test("when that older layer can't be fetched the scan fails, instead of leaving work out", async () => {
  const src = mkdtempSync(tmpdir() + "/src-"), dst = mkdtempSync(tmpdir() + "/dst-") + "/r.git";
  for (const [n, when] of [["1", "2024-05-01T12:00:00Z"], ["2", "2026-05-01T12:00:00Z"]]) { if (n === "1") await $`git -C ${src} init -q -b main`.quiet(); await Bun.write(`${src}/a.ts`, n); await $`git -C ${src} add -A && git -C ${src} -c user.name=Ada -c user.email=ada@example.com commit -q -m ${n}`.env({ ...process.env, GIT_COMMITTER_DATE: when, GIT_AUTHOR_DATE: when }).quiet(); }
  await $`git clone -q --bare --shallow-since=2025-01-01T00:00:00Z file://${src} ${dst} && rm -rf ${src}`.quiet();
  await expect(reachBack(dst)).rejects.toThrow("oldest commits not copied");
});
test("no ranked repo has more agent commits than commits", () => {
  for (const raw of allScans()) { const e = estimate(raw); expect(e.signed + (e.likely?.commits ?? 0)).toBeLessThanOrEqual(e.commits); }
}, 60_000);
test("a history git can't finish reading is an error, not a small bill", async () => {
  const dir = await fixture(), first = (await $`git -C ${dir} rev-list --max-parents=0 HEAD`.text()).trim();
  const packs = (await $`ls ${dir}/objects/pack`.text()).split("\n").filter((f) => f.endsWith(".pack")), tmp = mkdtempSync(tmpdir() + "/pack-");
  await $`mv ${dir}/objects/pack ${tmp}/pack && mkdir ${dir}/objects/pack`; for (const p of packs) await $`git -C ${dir} unpack-objects -q < ${tmp}/pack/${p}`.quiet();
  await $`rm -f ${dir}/objects/${first.slice(0, 2)}/${first.slice(2)}`;
  await expect(readHistory(dir)).rejects.toThrow("reading the history failed");
});
test("months run up to the scan, past 2026 too", () => {
  const c = { sha: "a", date: "2027-02-03", subject: "x", pr: null, squash: false, det: { marks: [{ tool: "Claude Code", model: null }], evidence: "tool", effort: null }, lines: 50, files: 1 } as any;
  const d = estimate({ repo: "a/b", scannedAt: "2027-02-10T00:00:00Z", total: 1, bots: 0, stated: 0, commits: [c] });
  expect(d.months.length).toBe(26); expect(d.usd).toBeGreaterThan(0); expect(d.months[25].reduce((a, b) => a + b)).toBeCloseTo(d.usd, 6);
});
test("bare gpt-5 monthly fallback only applies to Codex", () => {
  expect(dollarsPerToken("Cursor", "gpt-5", "2026-06")).toBeCloseTo(dollarsPerToken("Cursor", "gpt-5", "2025-10"), 12);
  expect(dollarsPerToken("Codex", "gpt-5", "2026-06")).not.toBeCloseTo(dollarsPerToken("Codex", "gpt-5", "2025-10"), 12);
});
