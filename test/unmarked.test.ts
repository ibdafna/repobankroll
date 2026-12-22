import { test, expect } from "bun:test";
import { likelyShare } from "../src/unmarked";
const rates = { found: [0.7, 0.8, 0.9, 0.9], false: [0.04, 0.08, 0.15, 0.17] };
const repo = (agents: number, people: number, date = "2026-06") => ({ ps: Array.from({ length: agents + people }, (_, i) => (i < agents ? 1 : -1)), rows: Array.from({ length: agents + people }, () => ({ lines: 30, date })), cost: Array(agents + people).fill(1) });
test("a repo's flags are corrected for mistakes both ways, and a few flags are not taken for agent work", () => {
  const all = repo(80, 20), s = likelyShare(all.ps, all.rows, all.cost, rates); expect(s.share).toBeCloseTo(1, 1); expect(s.shareLow).toBeGreaterThan(0.6);
  const half = repo(44, 56), h = likelyShare(half.ps, half.rows, half.cost, rates); expect(h.share).toBeCloseTo(0.5, 1); expect(h.low).toBeLessThan(h.ofCost); expect(h.high).toBeGreaterThan(h.ofCost);
  const few = repo(8, 92), f = likelyShare(few.ps, few.rows, few.cost, rates); expect(f.share).toBeCloseTo(0, 5); expect(f.shareLow).toBe(0);
});
test("flags on work from before agents were common raise the bar for the rest of that repo", () => {
  const a = repo(20, 30), old = repo(15, 35, "2025-02"), mix = { ps: [...a.ps, ...old.ps], rows: [...a.rows, ...old.rows], cost: [...a.cost, ...old.cost] };
  const recent = mix.rows.map((r) => ({ ...r, date: "2026-06" }));
  expect(likelyShare(mix.ps, mix.rows, mix.cost, rates).share).toBeLessThan(likelyShare(mix.ps, recent, mix.cost, rates).share - 0.08);
});
