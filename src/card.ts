// The share images, 1200 by 630: a repo's pile of bills, or its front page. Social sites show one when someone posts a link. Also the README badge.
import { Resvg } from "@resvg/resvg-js";
import opentype from "opentype.js";
import { esc, num, short, long, height, compare, wall, measureWith } from "../public/stack.js";

export const SITE = process.env.SITE_NAME ?? "Repo Bankroll";
const A = new URL("../assets/", import.meta.url).pathname;
const FONTS = { wide: ["archivo-wide-900.ttf", "ArchivoWide"], mid: ["archivo-mid-900.ttf", "ArchivoMid"], six: ["archivo-600.ttf", "ArchivoSix"], nine: ["archivo-900.ttf", "ArchivoNine"], anton: ["anton.ttf", "AntonNews"], news: ["newsreader-600.ttf", "NewsSix"] } as const;
type Font = keyof typeof FONTS;
const metric = Object.fromEntries(Object.entries(FONTS).map(([k, [f]]) => [k, opentype.loadSync(A + f)])) as Record<Font, opentype.Font>;
measureWith((w: number, size: number, t: string) => metric[w >= 700 ? "nine" : "six"].getAdvanceWidth(t, size));
const DAY: Record<string, string> = { wall: "#ff6a2b", floor: "#f4530f", rule: "#1c0b02", obj: "#d8440a", obj2: "#b93503", bill: "#cff3d3", edge: "#14603a", side: "#7cc796", band: "#fff3cf", gap: "#ff6a2b" }, INK = "#1c0b02";

// Letters set closer or wider by `track` ems, as in the page's CSS.
const width = (font: Font, t: string, size: number, track = 0) => metric[font].getAdvanceWidth(t, size) + track * size * Math.max(0, t.length - 1);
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

export type CardInput = { repo: string; usd: number; rank: number; of: number; host: string; months: number[] };
const AIR = [[-150, 26, 58, -22, 12], [-122, -46, 44, 16, -12], [128, -52, 50, 24, -14]];
function stackSvg(who: string[], name: string, key: string, usd: number, say: string, foot: string) {
  const L = 48, art = wall(usd, name, key, { W: 1200, H: 630, x0: 650, x1: 1092, room: 510, floor: 60, sw: 156, lab: 19, edge: 40, air: AIR })
    .replace(/^<svg[^>]*>/, `<g color="${INK}">`).replace(/<\/svg>$/, "</g>").replace(/currentColor/g, INK).replace(/var\(--rule\)"/g, `${DAY.rule}" stroke-opacity=".28"`).replace(/var\(--(\w+)\)/g, (_, k) => DAY[k])
    .replace(/font-weight="(\d+)"/g, (_, w) => `font-family="${FONTS[+w >= 700 ? "nine" : "six"][1]}"`);
  const out: string[] = []; let y = 44;
  for (const l of who) { const s = fit("nine", l, 32, 590); y += s * 1.18; out.push(text("nine", l, L, y - s * .28, s, INK)); }
  const big = height(usd), bs = fit("wide", big, 172, 596, -.055); y += 22 + bs * .75; out.push(text("wide", big, L - 6, y, bs, INK, { track: -.055 })); y += 34;
  const cmp = compare(usd) + ".", cs = wrap("mid", cmp, 48, 600, -.03).length > 3 ? 40 : 48; for (const l of wrap("mid", cmp, cs, 600, -.03)) { y += cs * 1.02; out.push(text("mid", l, L, y - cs * .2, cs, INK, { track: -.03 })); } y += 16;
  for (const l of wrap("six", say, 27, 580)) { y += 27 * 1.3; out.push(text("six", l, L, y - 8, 27, INK)); }
  const fs = fit("nine", foot, 24, 560); out.push(text("nine", foot, L, 608, fs, INK));
  return frame(art + out.join(""), DAY.wall);
}
const address = (c: { host: string; repo: string }) => (width("nine", `${c.host}/${c.repo}`, 24) <= 760 ? `${c.host}/${c.repo}` : c.host);
export function cardSvg(c: CardInput) {
  const [own, name] = c.repo.split("/"), who = width("nine", c.repo, 32) <= 660 ? [c.repo] : [own + "/", name];
  const say = c.usd > 0 ? `An estimated ${long(c.usd)} in AI tokens since 2025, stacked in $1 bills. Number ${num(c.rank)} of ${num(c.of)} repos.` : "No commit since January 2025 looks like an AI agent's work. Handwritten, as far as we can tell.";
  return stackSvg(who, name, c.repo, c.usd, say, address(c));
}
export type HomeInput = { total: number; repos: number; host: string };
export const homeSvg = (h: HomeInput) => stackSvg([`GitHub's ${num(h.repos)} top repos`], "Their AI bill", "all", h.total, `Their AI agents ran up an estimated ${short(h.total)} in tokens since 2025. In $1 bills, it looks like this. How tall is yours?`, h.host);

/* ---------- The front page ---------- */
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// _ holds words together on one line. The jokes are on the bill, never on the people.
export const HEADLINES = 4;
function headline(name: string, usd: number, n: number) {
  const N = name.toUpperCase(), u = short(usd), k = ((n % HEADLINES) + HEADLINES) % HEADLINES;
  const T = usd > 0 ? [`${N} BURNS ${u}`, `WHO ORDERED ${u} OF_TOKENS?`, `ROBOTS_AT_WORK! ${N} BILL_HITS ${u}`, `${u}_TAB! AND_COUNTING AT_${N}`] : [`${N} SPENDS NOTHING!`, `HUMANS STILL_AT_WORK AT_${N}`, `NO_ROBOTS HERE! ${N} BILL: $0`, `$0_TAB! HOW_DOES ${N} DO_IT?`];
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
  const R = W * .27, cx = usd > 0 && k0 / m.length <= .5 ? W - R * 1.12 : usd > 0 ? R * 1.12 : W / 2, cy = usd > 0 ? R * 1.14 : H * .4, top = mx0 >= 1e4 && mx0 < 1e6 ? "$" + Math.round(mx0 / 1e3) + "K" : short(mx0), z = Math.min(R * .74, fit("anton", top, 100, R * 1.42));
  const star = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * 6.2832, r = i % 2 ? R * .84 : R; return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`; }).join(" ");
  return `<rect width="${W}" height="${H}" fill="#e8121f"/><path d="${d.join("")}" fill="#0d0d0d"/><g transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(-8)"><polygon points="${star}" fill="#fff"/>${text("anton", top, 0, z * .5, z, "#0d0d0d", { anchor: "middle" })}${text("anton", usd > 0 ? `IN ${MON[best % 12].toUpperCase()} ALONE` : "ALL BY HAND", 0, -z * .56, R * .27, "#0d0d0d", { anchor: "middle" })}</g>`;
}
export function frontSvg(c: CardInput, n: number) {
  const ink = "#0d0d0d", name = c.repo.split("/")[1], h = setHead(headline(name, c.usd, n), 730, 230, 372, 3), out: string[] = [];
  const deckText = c.usd > 0 ? `AI agents have run up an estimated ${long(c.usd)} on ${c.repo} since January 2025.` : `No commit to ${c.repo} since January 2025 looks like an AI agent's work.`;
  const deck = wrap("news", deckText, 29, 744), all = h.z.reduce((a, z) => a + z * 1.03, 0) + 18 + deck.length * 36; let y = 74 + (556 - 14 - all) / 2;
  h.lines.forEach((l, i) => { const z = h.z[i]; y += z * 1.03; out.push(text("anton", l, 40, y - z * .13, z, ink, { track: -.012 })); }); y += 18;
  for (const l of deck) { y += 36; out.push(text("news", l, 40, y - 10, 29, ink)); }
  return frame(`<rect width="1200" height="74" fill="#e8121f"/>${text("anton", `The ${SITE}`, 40, 56, 54, "#fff", { track: -.01 })}${text("news", address(c), 1160, 46, fit("news", address(c), 25, 620), "#fff", { anchor: "end" })}${out.join("")}<g transform="translate(820 74)"><clipPath id="p"><rect width="380" height="556"/></clipPath><g clip-path="url(#p)">${halftone(c.months, 380, 556, c.usd)}</g></g>`, "#f4f4f1");
}

export const png = (svg: string) => new Resvg(svg, { font: { fontFiles: Object.values(FONTS).map(([f]) => A + f), loadSystemFonts: false, defaultFontFamily: "ArchivoSix" }, fitTo: { mode: "original" } }).render().asPng();

// A README badge in the usual flat style. The widths follow Verdana at 11px, which is what badges are drawn in.
const V: Record<string, number> = { " ": 3.9, $: 7, ".": 3.6, ",": 3.6, K: 7.6, M: 8.6, A: 7.5, I: 4.2 };
const vw = (s: string) => [...s].reduce((a, ch) => a + (V[ch] ?? (/[0-9]/.test(ch) ? 7 : /[a-z]/.test(ch) ? (/[ilj]/.test(ch) ? 3.1 : /[mw]/.test(ch) ? 9.7 : 6.6) : 7.5)), 0);
export function badgeSvg(usd: number | null) {
  const left = "AI tokens", right = usd === null ? "not scanned" : short(usd), lw = Math.round(vw(left) + 12), rw = Math.round(vw(right) + 12), w = lw + rw;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="20" role="img" aria-label="${left}: ${esc(right)}"><title>${left}: ${esc(right)}</title>
<linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#bbb" stop-opacity=".1"/><stop offset="1" stop-opacity=".1"/></linearGradient>
<clipPath id="r"><rect width="${w}" height="20" rx="3" fill="#fff"/></clipPath>
<g clip-path="url(#r)"><rect width="${lw}" height="20" fill="#555"/><rect x="${lw}" width="${rw}" height="20" fill="${usd === null ? "#9f9f9f" : usd <= 0 ? "#14603a" : "#d8440a"}"/><rect width="${w}" height="20" fill="url(#s)"/></g>
<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">
<text x="${lw / 2}" y="15" fill="#010101" fill-opacity=".3">${left}</text><text x="${lw / 2}" y="14">${left}</text>
<text x="${lw + rw / 2}" y="15" fill="#010101" fill-opacity=".3">${esc(right)}</text><text x="${lw + rw / 2}" y="14">${esc(right)}</text></g></svg>`;
}
