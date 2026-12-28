// The share images, 1200 by 630: a repo's check, or its front page. Social sites show one when someone posts a link. Also the README badge.
import { renderAsync } from "@resvg/resvg-js";
import opentype from "opentype.js";
import { esc, num, short, tight, long, inWords, press, pressed, ribs, waves, signature, rosette, digits, codes, measureWith } from "../public/check.js";

export const SITE = process.env.SITE_NAME ?? "Repo Bankroll";
const A = new URL("../assets/", import.meta.url).pathname;
const FONTS = { typed: ["courier-700.ttf", "CourierCheck"], sans: ["franklin-500.ttf", "FranklinCheck"], bank: ["grenze-700.ttf", "GrenzeCheck"], press: ["league.ttf", "LeagueCheck"], anton: ["anton.ttf", "AntonNews"], news: ["newsreader-600.ttf", "NewsSix"] } as const;
type Font = keyof typeof FONTS;
const metric = Object.fromEntries(Object.entries(FONTS).map(([k, [f]]) => [k, opentype.loadSync(A + f)])) as Record<Font, opentype.Font>;
// Measuring text is slow and a layout asks for the same words again and again, so each is measured once and scaled.
const seen = new Map<string, number>();
const advance = (font: Font, t: string, size: number) => { const k = font + t; let w = seen.get(k); if (w === undefined) { if (seen.size > 5000) seen.clear(); seen.set(k, (w = metric[font].getAdvanceWidth(t, 1000) / 1000)); } return w * size; };
measureWith((t: string) => advance("press", t, 1));
const COVER = "#10483a", PAPER = "#f8ccd3", LACE = "#eba9b5", INK = "#1a2350", RED = "#c2102c", BLUE = "#1c46b0"; // the same as in style.css

// Letters set closer or wider by `track` ems, as in the page's CSS.
const width = (font: Font, t: string, size: number, track = 0) => advance(font, t, size) + track * size * Math.max(0, t.length - 1);
const fit = (font: Font, t: string, max: number, room: number, track = 0) => Math.min(max, (max * room) / width(font, t, max, track));
const text = (font: Font, t: string, x: number, y: number, size: number, fill: string, o: { anchor?: "end" | "middle"; track?: number } = {}) =>
  `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-family="${FONTS[font][1]}" font-size="${size.toFixed(1)}" fill="${fill}"${o.anchor ? ` text-anchor="${o.anchor}"` : ""}${o.track ? ` letter-spacing="${(o.track * size).toFixed(2)}"` : ""}>${esc(t)}</text>`;
// Lines of about even length, in as few as fit.
function wrap(font: Font, t: string, size: number, room: number, track = 0): string[] {
  const words = t.split(" "), greedy = (w: number) => { const out: string[] = [""]; for (const x of words) { const l = out[out.length - 1], n = l ? l + " " + x : x; if (l && width(font, n, size, track) > w) out.push(x); else out[out.length - 1] = n; } return out; };
  const n = greedy(room).length; let w = room; while (w > 80 && greedy(w - 8).length === n && greedy(w - 8).every((l) => width(font, l, size, track) <= room)) w -= 8;
  return greedy(w);
}
const frame = (inner: string, bg: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="${bg}"/>${inner}</svg>`;

export type CardInput = { repo: string; usd: number; rank: number; of: number; pasted?: boolean; host: string; months: number[]; payee: string; commits: number; tokens: number; date: string };
const AIR = [[-150, 26, 58, -22, 12], [-122, -46, 44, 16, -12], [128, -52, 50, 24, -14]], FLOOR = 72;
const cut = (font: Font, t: string, size: number, room: number) => { if (width(font, t, size) <= room) return t; while (t && width(font, t + "...", size) > room) t = t.slice(0, -1); return t + "..."; };
// A repo's name in one line, or in two broken at a slash, a hyphen or the like. What still does not fit is cut.
function nameLines(font: Font, repo: string, size: number, room: number): string[] {
  if (width(font, repo, size) <= room) return [repo];
  let at = 0; for (const m of repo.matchAll(/[/\-_.]/g)) if (width(font, repo.slice(0, m.index + 1), size) <= room) at = m.index + 1;
  return at ? [repo.slice(0, at), cut(font, repo.slice(at), size, room)] : [cut(font, repo, size, room)];
}
type Check = { who: string[]; no: string; date: string; payee: string; usd: number | null; /* null: not known yet */ memo: string; months: number[]; codes: string; address: string };
function checkSvg(c: Check) {
  const L = 70, R = 1130, out: string[] = [], rule = (x1: number, x2: number, y: number) => out.push(`<path d="M${x1} ${y}H${x2}" stroke="${INK}" stroke-width="2"/>`), amount = c.usd === null ? "$" : long(c.usd);
  c.who.forEach((l, i) => out.push(text("typed", l, L, c.who.length > 1 ? 82 + i * 38 : 108, c.who.length > 1 ? 34 : fit("typed", l, 42, 740), INK))); rule(L, 830, 130);
  if (c.no) out.push(text("typed", c.no, R, 92, fit("typed", c.no, 42, 270), INK, { anchor: "end" })); out.push(text("typed", c.date, R, 128, 24, INK, { anchor: "end" }));
  out.push(text("sans", "Pay to the", L, 190, 22, INK), text("sans", "order of", L, 214, 22, INK), text("typed", c.payee, 190, 213, fit("typed", c.payee, 38, 480), INK)); rule(190, 676, 226);
  out.push(`<rect x="701" y="153" width="428" height="82" fill="${PAPER}" stroke="${INK}" stroke-width="3"/>`, c.usd === null ? text("typed", amount, 722, 215, 66, INK) : text("typed", amount, R - 18, 215, fit("typed", amount, 66, 394), INK, { anchor: "end" }));
  const p = press(c.usd === null ? "What did this repo cost?" : inWords(c.usd), R - L, 158, 136, 2); out.push(pressed(p, "ribs", L, 252 + (158 - p.height) / 2, FONTS.press[1]));
  out.push(text("bank", SITE, L - 2, 476, 56, INK), text("typed", c.memo, L, 512, fit("typed", c.memo, 26, 566), INK)); rule(L, 640, 524);
  out.push(`<path transform="translate(682 418) scale(.995 1.2)" d="${signature(c.months)}" fill="none" stroke="${BLUE}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`); rule(690, R, 524);
  out.push(text("sans", c.address, R, 552, fit("sans", c.address, 24, 440), INK, { anchor: "end" }));
  const d = digits(c.codes, 22); out.push(`<path transform="translate(${L} 554)" d="${d.d}" fill="${INK}"/>`);
  return frame(`<defs>${waves("waves", LACE)}${ribs("ribs", RED)}<clipPath id="paper"><rect x="30" y="30" width="1140" height="570"/></clipPath></defs><g clip-path="url(#paper)"><rect x="30" y="30" width="1140" height="570" fill="${PAPER}"/><rect x="30" y="30" width="1140" height="570" fill="url(#waves)"/><path d="${rosette(c.months, 620, 320, 330)}" fill="none" stroke="${LACE}" stroke-width="1.1"/></g>${out.join("")}`, COVER);
}
const address = (c: { host: string; repo: string }) => (width("sans", `${c.host}/${c.repo}`, 24) <= 560 ? `${c.host}/${c.repo}` : c.host);
export function cardSvg(c: CardInput) {
  const some = c.usd > 0;
  return checkSvg({ who: width("typed", c.repo, 34) <= 740 ? [c.repo] : nameLines("typed", c.repo, 34, 740), no: some && !c.pasted && c.rank <= c.of ? `No. ${num(c.rank)}` : "", date: c.date, payee: c.payee, usd: c.usd, memo: some ? "AI tokens since January 2025, estimate" : "No sign of AI agents since Jan 2025", months: c.months, codes: codes(some ? c.rank : 0, c.commits, c.tokens), address: address(c) });
}
export type HomeInput = { total: number; repos: number; host: string; months: number[]; payee: string; commits: number; tokens: number; date: string };
// For a repo whose scan isn't done: no amount, and no name either, since anyone can make up an address.
export const blankSvg = (host: string) => checkSvg({ who: [], no: "", date: "", payee: "", usd: null, memo: "AI tokens since January 2025", months: [], codes: "", address: host });
export const homeSvg = (h: HomeInput) => checkSvg({ who: [`GitHub's ${num(h.repos)} top repos`], no: "", date: h.date, payee: h.payee, usd: h.total, memo: "AI tokens since January 2025, estimate", months: h.months, codes: codes(h.repos, h.commits, h.tokens), address: h.host });

/* ---------- The front page ---------- */
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// _ holds words together on one line. The jokes are on the bill, never on the people.
export const HEADLINES = 4;
function headline(name: string, usd: number, n: number) {
  const N = name.length > 28 ? "THIS REPO" : name.toUpperCase(), u = tight(usd), k = ((n % HEADLINES) + HEADLINES) % HEADLINES;
  const T = usd > 0 ? [`${N} ${usd < 500 ? "SPENDS" : "BURNS"} ${u}`, `WHO ORDERED ${u} OF_TOKENS?`, `ROBOTS_AT_WORK! ${N} BILL_HITS ${u}`, `${u}_TAB! AND_COUNTING AT_${N}`] : [`${N} SPENDS NOTHING!`, `HUMANS STILL_AT_WORK AT_${N}`, `NO_ROBOTS HERE! ${N} BILL: $0`, `$0_TAB! HOW_DOES ${N} DO_IT?`];
  return T[k].split(" ").map((w) => (w.includes(N) ? w.replace(/^AT_/, "AT ") : w.replace(/_/g, " ")));
}
// Break a headline where its lines come closest to filling the column, and never let it get taller than the page allows.
function setHead(words: string[], W: number, cap: number, maxH: number, most: number) {
  let win: { score: number; lines: string[]; z: number[] } | null = null;
  const go = (from: number, lines: string[]) => {
    if (from === words.length) {
      if (lines.length < 2 && words.length > 1) return;
      const z = lines.map((t) => fit("anton", t, cap, W * .995, -.012)), H = z.reduce((a, x) => a + x * 1.03, 0), k = Math.min(1, maxH / H), fill = lines.map((t, i) => width("anton", t, z[i] * k, -.012) / W);
      const score = Math.min(...fill) + fill.reduce((a, x) => a + x, 0) / fill.length + (.5 * H * k) / maxH; if (!win || score > win.score) win = { score, lines, z: z.map((x) => x * k) }; return;
    }
    if (lines.length < most) for (let to = from + 1; to <= words.length; to++) go(to, [...lines, words.slice(from, to).join(" ")]);
  };
  go(0, []); return win!;
}
// The monthly bars against a sunburst, printed as newspaper dots, with the biggest month in a starburst.
function halftone(all: number[], W: number, H: number, usd: number) {
  const mx0 = Math.max(...all), i0 = Math.min(16, Math.max(0, all.findIndex((x) => x > mx0 * .005))), m = usd > 0 ? all.slice(i0) : [0], mx = Math.max(...m, 1e-9), best = all.indexOf(mx0), k0 = usd > 0 ? best - i0 : 0, q = 5.5, bw = W / m.length, tallK = .62, px = (k0 + .5) * bw, py = H * (1 - tallK), d: string[] = [];
  for (let y = 0, k = 0; y < H + q; y += q * .72, k++) for (let x = (k % 2) * q * .72; x < W + q; x += q * 1.44) {
    const i = Math.min(m.length - 1, Math.floor(x / bw)), h = (m[i] / mx) * H * tallK, edge = Math.min(1, Math.max(0, (h - H + y) / 13 + .5)) * (usd > 0 ? 1 : 0), f = (x % bw) / bw, body = f > .06 && f < .94 ? 1 : .2;
    const ray = Math.sin(Math.atan2(y - py, x - px) * 13 + 1.1) > 0 ? .5 - (Math.hypot(x - px, y - py) / Math.hypot(W, H)) * .22 : .06, r = q * .78 * Math.min(1.05, Math.max(ray * (1 - edge), edge * body * (f < .3 ? 1.05 : .84)));
    if (r >= .2) d.push(`M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(2 * r).toFixed(2)} 0a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(-2 * r).toFixed(2)} 0`);
  }
  const R = W * .3, cx = usd > 0 && k0 / m.length <= .5 ? W - R * 1.12 : usd > 0 ? R * 1.12 : W / 2, cy = usd > 0 ? R * 1.14 : H * .4, top = mx0 >= 1e4 && mx0 < 1e6 ? "$" + Math.round(mx0 / 1e3) + "K" : short(mx0), z = Math.min(R * .7, fit("anton", top, 200, R * 1.5)), some = usd > 0, small = R * .24, cap = metric.anton.charToGlyph("H").getMetrics().yMax / metric.anton.unitsPerEm; // how much of the letter size a capital takes up
  const star = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * 6.2832, r = i % 2 ? R * .84 : R; return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`; }).join(" ");
  return `<rect width="${W}" height="${H}" fill="#e8121f"/><path d="${d.join("")}" fill="#0d0d0d"/><g transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(-8)"><polygon points="${star}" fill="#fff"/>${text("anton", top, 0, z * cap / 2 - (some ? 0 : small * .6), z, "#0d0d0d", { anchor: "middle" })}${some ? text("anton", "ABOUT", 0, -z * cap / 2 - small * .38, small, "#0d0d0d", { anchor: "middle" }) : ""}${text("anton", some ? `IN ${MON[best % 12].toUpperCase()} ALONE` : "NOT A CENT", 0, z * cap / 2 + small * (some ? .38 + cap : cap - .1), small, "#0d0d0d", { anchor: "middle" })}</g>`;
}
export function frontSvg(c: CardInput, n: number) {
  const ink = "#0d0d0d", name = c.repo.split("/")[1], h = setHead(headline(name, c.usd, n), 730, 230, 372, 3), out: string[] = [];
  const deckText = c.usd > 0 ? `AI agents have run up an estimated ${long(c.usd)} on ${c.repo} since January 2025.` : `No commit to ${c.repo} since January 2025 looks like an AI agent's work.`;
  // The line under the headline is as large as the page has room for: it is where the figure is called an estimate.
  const head = h.z.reduce((a, z) => a + z * 1.03, 0), flow = (z: number) => wrap("news", deckText, z, 730).map((l) => cut("news", l, z, 730)), dz = [46, 42, 38, 34].find((z) => { const d = flow(z); return d.length < 4 && head + 22 + d.length * z * 1.2 <= 500; }) ?? 32, deck = flow(dz);
  let y = 74 + (556 - 10 - head - 22 - deck.length * dz * 1.2) / 2;
  h.lines.forEach((l, i) => { const z = h.z[i]; y += z * 1.03; out.push(text("anton", l, 40, y - z * .13, z, ink, { track: -.012 })); }); y += 22;
  for (const l of deck) { y += dz * 1.2; out.push(text("news", l, 40, y - dz * .3, dz, ink)); }
  return frame(`<rect width="1200" height="74" fill="#e8121f"/>${text("anton", `The ${SITE}`, 40, 57, 54, "#fff", { track: -.01 })}${text("news", address(c), 1160, 46, fit("news", address(c), 25, 620), "#fff", { anchor: "end" })}${out.join("")}<g transform="translate(820 74)"><clipPath id="p"><rect width="380" height="556"/></clipPath><g clip-path="url(#p)">${halftone(c.months, 380, 556, c.usd)}</g></g>`, "#f4f4f1");
}

export const png = async (svg: string) => (await renderAsync(svg, { font: { fontFiles: Object.values(FONTS).map(([f]) => A + f), loadSystemFonts: false, defaultFontFamily: "FranklinCheck" }, fitTo: { mode: "original" } })).asPng();

// A README badge in the usual flat style. The widths follow Verdana at 11px, which is what badges are drawn in.
const V: Record<string, number> = { " ": 3.9, $: 7, ".": 3.6, ",": 3.6, K: 7.6, M: 8.6, A: 7.5, I: 4.2 };
const vw = (s: string) => [...s].reduce((a, ch) => a + (V[ch] ?? (/[0-9]/.test(ch) ? 7 : /[a-z]/.test(ch) ? (/[ilj]/.test(ch) ? 3.1 : /[mw]/.test(ch) ? 9.7 : 6.6) : 7.5)), 0);
export function badgeSvg(usd: number | null) {
  const left = "AI tokens", right = usd === null ? "not scanned" : tight(usd), lw = Math.round(vw(left) + 12), rw = Math.round(vw(right) + 12), w = lw + rw;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="20" role="img" aria-label="${left}: ${esc(right)}"><title>${left}: ${esc(right)}</title>
<linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#bbb" stop-opacity=".1"/><stop offset="1" stop-opacity=".1"/></linearGradient>
<clipPath id="r"><rect width="${w}" height="20" rx="3" fill="#fff"/></clipPath>
<g clip-path="url(#r)"><rect width="${lw}" height="20" fill="#555"/><rect x="${lw}" width="${rw}" height="20" fill="${usd === null ? "#6e6e6e" : usd <= 0 ? "#14603a" : "#c2102c"}"/><rect width="${w}" height="20" fill="url(#s)"/></g>
<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">
<text x="${lw / 2}" y="15" fill="#010101" fill-opacity=".3">${left}</text><text x="${lw / 2}" y="14">${left}</text>
<text x="${lw + rw / 2}" y="15" fill="#010101" fill-opacity=".3">${esc(right)}</text><text x="${lw + rw / 2}" y="14">${esc(right)}</text></g></svg>`;
}
