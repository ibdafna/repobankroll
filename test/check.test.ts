import { expect, test } from "bun:test";
import { digits, inWords, long, short, tight, measureWith, payee, press, signature } from "../public/check.js";
import { FAMILIES } from "../src/estimate";

test("the words say what the figure says", () => {
  for (const [u, w] of [[0, "zero dollars"], [.01, "one cent"], [.69, "sixty-nine cents"], [1, "one dollar"], [1.01, "one dollar one cent"], [4.68, "four dollars sixty-eight cents"], [99.999, "one hundred dollars"], [100, "one hundred dollars"], [1945.49, "one thousand nine hundred fifty dollars"], [785403.33, "seven hundred eighty-five thousand dollars"], [1604812, "one million six hundred thousand dollars"], [15194022, "fifteen million two hundred thousand dollars"], [2.5e9, "two billion five hundred million dollars"]] as const) expect([u, inWords(u)]).toEqual([u, w]);
  expect(long(1945.49)).toBe("$1,950");
});
test("a check names the maker with the most marked work, and never calls it the only one when it isn't", () => {
  const fam = (o: Record<string, number>) => FAMILIES.map((f: any) => { const v = o[f.maker] ?? 0; delete o[f.maker]; return v; });
  expect(payee(FAMILIES, fam({}))).toBe("No one");
  expect(payee(FAMILIES, fam({ OpenAI: 5 }))).toBe("OpenAI");
  expect(payee(FAMILIES, fam({ OpenAI: 5, Anthropic: 9, "No mark": 100 }))).toBe("Anthropic and others");
  expect(payee(FAMILIES, fam({ "No mark": 100 }))).toBe("Maker unknown");
  expect(payee(FAMILIES, fam({ "Other makers": 3 }))).toBe("Other model makers");
});
test("the amount fits its line, whatever it is", () => {
  measureWith((t: string) => t.length * .37);
  for (const u of [0, .5, 12.34, 777, 777777, 1.23e6, 77.7e6]) for (const [w, n] of [[300, 3], [1100, 2]]) { const p = press(inWords(u), w, 170, 118, n); expect(p.height).toBeLessThanOrEqual(171); expect(p.lines.join(" ")).toBe(inWords(u).toUpperCase()); for (const l of p.lines) expect(l.length * .37 * p.size).toBeLessThanOrEqual(w); }
  expect(signature([]).includes("NaN")).toBe(false); expect(signature([0, 0]).includes("NaN")).toBe(false);
  expect(digits("c0123456789c a1a", 22).d.length).toBeGreaterThan(1000);
});
test("a figure reads the same however it is written", () => {
  for (const x of [0, 4.68, 99.996, 1290.4, 9995, 39922.25, 999_499, 999_500, 9_995_000, 15_194_023]) {
    const n = +long(x).replace(/[$,]/g, ""), back = (t: string) => +t.replace(/[$,KM]/g, "") * (t.endsWith("M") ? 1e6 : t.endsWith("K") ? 1e3 : 1);
    expect(back(short(x))).toBeCloseTo(n, 2); expect(back(tight(x))).toBeCloseTo(n, 2);
  }
});
