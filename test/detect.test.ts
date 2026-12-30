import { expect, test } from "bun:test";
import { detect, parseModel, toolOfBranch } from "../src/detect";
const human = "Ada Smith <ada@example.com>";
const d = (msg: string, a = human) => detect(a, "fix: thing\n\n" + msg);

test("names the model from real trailer formats", () => {
  for (const [msg, model, tool] of [
    ["Co-Authored-By: Claude Opus 4.6 (1M context) <noreply@anthropic.com>", "claude-opus-4.6", "Claude Code"],
    ["Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>", "claude-fable-5.2", "Claude Code"],
    ["Assisted-by: Claude:claude-sonnet-5-5", "claude-sonnet-5.5", "Claude Code"],
    ["Assisted-by: Cursor / claude-4.6-opus-high", "claude-opus-4.6", "Cursor"],
    ["Assisted-by: GitHub Copilot (model: GPT-5.6 Sol)", "gpt-5.6-sol", "Copilot"],
    ["Generated-by: `Gemini 3.1 Pro (High)` on `Antigravity`", "gemini-3.1-pro", "Antigravity"],
    ["Co-authored-by: aider (openai/gemini-3-pro-high) <aider@aider.chat>", "gemini-3-pro", "Aider"],
  ] as const) expect(d(msg)?.marks).toEqual([{ tool, model }]);
});
test("a tool-only mark yields to one that names the model for the same tool, not another tool", () => {
  const r = d("Claude-Session: https://claude.ai/code/x\nCo-authored-by: Claude <noreply@anthropic.com>\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>");
  expect(r?.marks).toEqual([{ tool: "Claude Code", model: "claude-opus-5.5" }]);
  const both = d("Co-Authored-By: Codex <noreply@openai.com>\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>");
  expect(both?.marks).toEqual([{ tool: "Codex", model: null }, { tool: "Claude Code", model: "claude-opus-5.5" }]);
  expect(d("Generated with [Claude Code](https://claude.com/claude-code)")?.evidence).toBe("tool");
});
test("people, reviewers and chore bots are not agents", () => {
  expect(d("Co-authored-by: Claude Dupont <claude.dupont@example.fr>")).toBeNull();
  expect(d("Co-authored-by: Devin Foley <devin@example.com>")).toBeNull();
  expect(d("Co-authored-by: Copilot Autofix powered by AI <175728472+Copilot@users.noreply.github.com>")).toBeNull();
  expect(d("Co-authored-by: gemini-code-assist[bot] <176961590+gemini-code-assist[bot]@users.noreply.github.com>")).toBeNull();
  expect(d("Reviewed-by: Claude Opus 5.5 <noreply@anthropic.com>")).toBeNull();
  expect(d("bump", "dependabot[bot] <49699333+dependabot[bot]@users.noreply.github.com>")).toBeNull();
  expect(d("Was this patch authored or co-authored using generative AI tooling?\nNo")).toBeNull();
  expect(d("Generated-by: protoc 3.1")).toBeNull();
});
test("effort is read only when stated", () => {
  expect(d("Assisted-by: Claude (Opus 5.5 Medium)")?.effort).toBe("medium");
  expect(d("Co-Authored-By: Codex XHigh <noreply@openai.com>")?.effort).toBe("xhigh");
  expect(d("Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>")?.effort).toBeNull();
});
test("models and branches", () => {
  expect(parseModel("claude-opus-4-20250514")).toBe("claude-opus-4");
  expect(parseModel("Codex:gpt-5-5-xhigh")).toBe("gpt-5.5");
  expect(toolOfBranch("Merge pull request #12 from openai/codex/fix-thing")).toBe("Codex");
  expect(toolOfBranch("Merge pull request #12 from me/fix/codex-thing")).toBeNull();
});
