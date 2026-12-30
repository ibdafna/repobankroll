import { expect, test } from "bun:test";
import { branchesOf } from "../src/branches";

test("branch names come for just the pull requests asked about, or not at all", async () => {
  const real = globalThis.fetch, key = process.env.GITHUB_TOKEN, asked: number[] = []; let answer = (n: number): unknown => ({ headRefName: n % 2 ? "codex/fix" : "feature/x", merged: n !== 3 });
  process.env.GITHUB_TOKEN = "test-token";
  globalThis.fetch = (async (_: string, o: any) => {
    const ns = [...JSON.parse(o.body).query.matchAll(/p(\d+):pullRequest\(number:\1\)/g)].map((m: any) => +m[1]); asked.push(ns.length);
    return Response.json(answer(0) === "refuse" ? { data: null, errors: [{ message: "API rate limit exceeded" }] } : { data: { repository: Object.fromEntries(ns.map((n) => ["p" + n, answer(n)])) }, errors: [{ type: "NOT_FOUND" }] });
  }) as any;
  try {
    const old = answer; answer = (n) => (n === 5 ? null : old(n)); // 3 was never merged, 5 is an issue
    expect(await branchesOf("a/b", [1, 2, 3, 5, 7, 99999999999, Infinity])).toEqual({ 1: "Codex", 7: "Codex" });
    expect(asked).toEqual([5]); expect(await branchesOf("a/b", [1, 7])).toEqual({ 1: "Codex", 7: "Codex" });
    asked.length = 0; await branchesOf("a/b", Array.from({ length: 250 }, (_, i) => i + 1)); expect(asked.sort()).toEqual([100, 100, 50]);
    answer = () => "refuse"; expect(await branchesOf("a/b", [1])).toBeNull();
    globalThis.fetch = (async () => Response.json({ data: { repository: { p1: null } }, errors: [{ type: "RATE_LIMITED", message: "API rate limit exceeded" }] })) as any;
    expect(await branchesOf("a/b", [1])).toBeNull();
    delete process.env.GITHUB_TOKEN; expect(await branchesOf("a/b", [1])).toBeNull();
  } finally { globalThis.fetch = real; if (key === undefined) delete process.env.GITHUB_TOKEN; else process.env.GITHUB_TOKEN = key; }
});
