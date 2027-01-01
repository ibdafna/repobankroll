// How a repo's bill is written as a check: the amount in words, who it is made out to, and the drawing that comes from its own numbers.
// The page and the share images both use this file, so they always match. Paths come back plain; each side puts them on its own paper.
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), num = (n) => Math.round(n).toLocaleString("en-US");
export const sig = (x, n = 3) => (x ? +x.toPrecision(n) : 0);
export const long = (x) => (x >= 100 ? "$" + num(sig(x)) : x > 0 ? "$" + x.toFixed(2) : "$0");
export const short = (x) => (sig(x) >= 1e6 ? "$" + sig(sig(x) / 1e6) + "M" : long(x)), tight = (x) => (sig(x) >= 1e4 && sig(x) < 1e6 ? "$" + sig(sig(x) / 1e3) + "K" : short(x)); // in a sentence; where every letter counts
export const checkDate = (iso) => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/Los_Angeles", dateStyle: "long" });
export function estimateText(d) {
  const basis = d.likely ? (d.signed ? "marked commits and estimated unmarked work" : "estimated unmarked work") : "marked commits only";
  return ` ranks #${num(d.rank)} with an estimated ${num(sig(d.tokens))} AI tokens (${long(d.usd)} at list prices) from January 2025 through ${checkDate(d.scannedAt)}. This includes ${basis}. We estimate tokens from the size of each change and the codebase. This estimate does not measure actual spending.`;
}
let ems = () => 0; // how wide text is in the press type, in ems: by the page's canvas or the server's font file
export const measureWith = (f) => { ems = f; };

const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" "), TENS = "x x twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const part = (n, by, name) => `${spell(Math.floor(n / by))} ${name}${n % by ? " " + spell(n % by) : ""}`;
const spell = (n) => (n < 20 ? ONES[n] : n < 100 ? TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : "") : n < 1e3 ? part(n, 100, "hundred") : n < 1e6 ? part(n, 1e3, "thousand") : n < 1e9 ? part(n, 1e6, "million") : part(n, 1e9, "billion"));
// The same rounding as the figure: three digits from $100 up, to the cent below that.
export function inWords(usd) {
  const cents = usd >= 100 ? sig(usd) * 100 : Math.round(usd * 100), d = Math.floor(cents / 100), c = Math.round(cents % 100);
  return [d || !c ? `${spell(d)} dollar${d === 1 ? "" : "s"}` : "", c ? `${spell(c)} cent${c === 1 ? "" : "s"}` : ""].filter(Boolean).join(" ");
}
// Who the check is made out to: the model maker with the most marked work. Most agent work names no maker, so it is rarely the only one.
export function payee(families, fam) {
  const by = new Map(); families.forEach((f, i) => { if (fam[i] > 0) by.set(f.maker, (by.get(f.maker) ?? 0) + fam[i]); });
  if (!by.size) return "No one";
  const known = [...by].filter(([k]) => k !== "Maker unknown" && k !== "No mark").sort((a, b) => b[1] - a[1]);
  return !known.length ? "Maker unknown" : known[0][0] === "Other makers" ? "Other model makers" : known[0][0] + (by.size > 1 ? " and others" : "");
}

// Words as a check protector presses them, as large as the space allows. A second or third line has to earn its place by making them clearly larger.
export function press(text, width, height, most, lines) {
  const w = text.toUpperCase().split(" "), n = w.length, cut = (a, b) => w.slice(a, b).join(" "), tall = (k) => .86 * (k - 1) + .74; let best = null;
  const take = (l) => { const wide = Math.max(...l.map(ems)) || 1, size = Math.min(most, (width / wide) * .995, height / tall(l.length)), more = best && l.length > best.lines.length; if (!best || size > best.size * (more ? 1.12 : 1.001) || (!more && size > best.size * .999 && wide < best.wide)) best = { size, lines: l, wide }; }; // of two breaks as large, the more even one
  take([cut(0, n)]); if (lines > 1) for (let i = 1; i < n; i++) take([cut(0, i), cut(i, n)]); if (lines > 2) for (let i = 1; i < n; i++) for (let j = i + 1; j < n; j++) take([cut(0, i), cut(i, j), cut(j, n)]);
  return { ...best, height: best.size * tall(best.lines.length) };
}
export const pressed = (p, id, x = 0, y = 0, font = "League Gothic") => p.lines.map((l, i) => `<text x="${x}" y="${(y + p.size * (.735 + .86 * i)).toFixed(1)}" font-family="${font}" font-size="${p.size.toFixed(1)}" fill="url(#${id})">${esc(l)}</text>`).join("");
export const ribs = (id, color) => `<pattern id="${id}" width="4" height="4.4" patternUnits="userSpaceOnUse"><rect width="4" height="3.1" fill="${color}"/></pattern>`;

// The signature: one loop a month, as tall as that month's spend. 450 wide, on a line at 88.
export function signature(months) {
  if (!months.some((v) => v > 0)) return "M0 0"; // nothing spent, so nobody signs
  const top = Math.max(...months, .01), dx = 372 / Math.max(1, months.length), y = 88, f = (v) => v.toFixed(1); let x = 26, d = "M4 84C10 60 20 58 26 88";
  for (const v of months) { const h = 5 + 74 * Math.sqrt(v / top); d += `C${f(x + dx * 1.2)} ${f(y - h * .35)} ${f(x + dx * 1.35)} ${f(y - h * 1.12)} ${f(x + dx * .72)} ${f(y - h)}C${f(x + dx * .2)} ${f(y - h * .86)} ${f(x + dx * .35)} ${y + 1} ${f(x + dx)} ${y}`; x += dx; }
  return d + `C${f(x + 14)} 86 ${f(x + 26)} 70 ${f(x + 44)} 66`;
}
// The rosette on the safety paper. Its edge follows the same months, once around.
export function rosette(months, cx, cy, radius) {
  const top = Math.max(...months, .01), n = months.length || 1, v = (i) => (months[i % n] ?? 0) / top; let p = "";
  for (let k = 0; k < 16; k++) for (let i = 0; i <= 240; i++) {
    const a = (i / 240) * Math.PI * 2, m = (i / 240) * n, j = Math.floor(m), s = v(j) * (1 - m + j) + v(j + 1) * (m - j), r = radius * (.5 + .34 * Math.sqrt(s) * Math.abs(Math.sin(a * 6 + k * .2)) + .13 * Math.sin(a * 12 + k * .39));
    p += (i ? "L" : "M") + (cx + r * Math.cos(a)).toFixed(1) + " " + (cy + r * Math.sin(a)).toFixed(1);
  }
  return p;
}
// The digits banks print along the bottom, on a grid 7 by 9, a byte a row. a and c are the two marks between them.
const GLYPH = { 0: "3e222222222222223e", 1: "3808080808" + "3e3e3e3e", 2: "3c0404043c2030303c", 3: "3c04043c0e0e0e0e3e", 4: "3030303036363f0606", 5: "1e1010101e0202021e", 6: "382820203e2222223e", 7: "3e3202060c08080808", 8: "1c14141c363636363e", 9: "3e22223e0606060606", a: "404c4c40404c4c4040", c: "505050565656505050" };
export function digits(text, height) {
  const q = height / 9; let x = 0, d = "";
  for (const ch of text) { const g = GLYPH[ch]; if (g) for (let y = 0; y < 9; y++) { const b = parseInt(g.slice(y * 2, y * 2 + 2), 16); for (let i = 0; i < 7; i++) if (b & (64 >> i)) d += `M${((x + i) * q).toFixed(1)} ${(y * q).toFixed(1)}h${q.toFixed(1)}v${q.toFixed(1)}h-${q.toFixed(1)}z`; } x += 8.4; }
  return { d, width: x * q };
}
// Its place in the ranking, the commits read, and its tokens in millions.
export const codes = (rank, commits, tokens) => `c${String(rank || 0).padStart(4, "0")}c a${String(commits).padStart(9, "0")}a ${String(Math.round(tokens / 1e6)).padStart(8, "0")}c`;
