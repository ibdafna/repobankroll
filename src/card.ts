// The share card: a 1200 by 630 banknote that social sites show when someone posts a repo's link, and the README badge.
import { Resvg } from "@resvg/resvg-js";
import opentype from "opentype.js";
import { FAMILIES } from "./estimate";

export const SITE = process.env.SITE_NAME ?? "Costbasis";
const A = new URL("../assets/", import.meta.url).pathname;
const FONTS = { wide: `${A}anybody-wide-800.ttf`, med: `${A}hanken-500.ttf`, bold: `${A}hanken-700.ttf` };
const metric = Object.fromEntries(Object.entries(FONTS).map(([k, f]) => [k, opentype.loadSync(f)])) as Record<keyof typeof FONTS, opentype.Font>;
const FACE = { wide: `font-family="Anybody ExtraExpanded" font-weight="800"`, med: `font-family="Hanken Grotesk" font-weight="500"`, bold: `font-family="Hanken Grotesk" font-weight="700"` };

// The day theme's paper and inks, the same as the site's.
const PAPER = "#e6ece7", INK = "#0f1d17", SOFT = "#3f5449", HAIR = "#b8c7bd", RULE = "#7e9487", SERIAL = "#b92824";
const INKS = ["#613da1", "#b0307f", "#a069cc", "#7a62a8", "#0b5a70", "#17804e", "#5f8f1c", "#0a7d8c", "#6b4200", "#b8670a", "#988300", "#83683a", "#c4492a", "#6b706d"];

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const width = (font: keyof typeof FONTS, text: string, size: number, spacing = 0) => metric[font].getAdvanceWidth(text, size) + spacing * Math.max(0, text.length - 1);
const fit = (font: keyof typeof FONTS, text: string, max: number, room: number) => Math.min(max, (max * room) / width(font, text, max));
function text(font: keyof typeof FONTS, s: string, x: number, y: number, size: number, fill: string, o: { anchor?: "end" | "middle"; spacing?: number } = {}) {
  return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" ${FACE[font]} font-size="${size.toFixed(1)}" fill="${fill}"${o.anchor ? ` text-anchor="${o.anchor}"` : ""}${o.spacing ? ` letter-spacing="${o.spacing}"` : ""}>${esc(s)}</text>`;
}

const sig = (x: number, n = 3) => (x ? +x.toPrecision(n) : 0);
export const money = (x: number) => (x >= 1e6 ? "$" + sig(x / 1e6) + "M" : x >= 1e4 ? "$" + sig(x / 1e3) + "K" : x >= 100 ? "$" + Math.round(sig(x)).toLocaleString("en-US") : x > 0 ? "$" + x.toFixed(2) : "$0");
const num = (n: number) => Math.round(n).toLocaleString("en-US");

// Spend by maker, biggest first, from spend by model family.
export function makers(fam: number[]) {
  const by = new Map<string, number>();
  FAMILIES.forEach((f, i) => by.set(f.maker, (by.get(f.maker) ?? 0) + (fam[i] ?? 0)));
  const total = [...by.values()].reduce((a, b) => a + b, 0) || 1;
  return [...by].map(([maker, usd]) => ({ maker, usd, share: usd / total })).filter((m) => m.usd > 0).sort((a, b) => b.usd - a.usd);
}

// An engraved rosette: rings of waves running against each other, each strand in the ink of the money it stands for.
function medallion(cx: number, cy: number, fam: number[]) {
  const total = fam.reduce((a, b) => a + b, 0), strands: string[] = [];
  const inkFor: string[] = [];
  const order = fam.map((x, i) => [x, i]).filter(([x]) => x > 0).sort((a, b) => b[0] - a[0]);
  const N = 18;
  for (const [x, i] of order) for (let k = Math.max(1, Math.round((x / (total || 1)) * N)); k > 0 && inkFor.length < N; k--) inkFor.push(INKS[i]);
  while (inkFor.length < N) inkFor.push(total ? inkFor[inkFor.length % Math.max(1, inkFor.length)] ?? RULE : RULE);
  const ring = (r0: number, amp: number, lobes: number, n: number, sw: number, twist: number) => {
    for (let s = 0; s < n; s++) {
      const ph = (s / n) * Math.PI * 2, pts: string[] = [];
      for (let t = 0; t <= 720; t++) {
        const a = (t / 720) * Math.PI * 2, r = r0 + amp * Math.sin(lobes * a + ph) * Math.cos(twist * a - ph / 2);
        pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
      }
      strands.push(`<polyline points="${pts.join(" ")}" fill="none" stroke="${inkFor[s % N]}" stroke-width="${sw}" stroke-opacity=".85"/>`);
    }
  };
  ring(196, 16, 30, N, 1.1, 3);
  ring(160, 11, 22, N, 1, 2);
  strands.push(`<circle cx="${cx}" cy="${cy}" r="132" fill="${PAPER}" stroke="${RULE}" stroke-width="1.5"/><circle cx="${cx}" cy="${cy}" r="124" fill="none" stroke="${HAIR}" stroke-width="1"/>`);
  return strands.join("");
}

// A strip of fine waves, as along the edge of a note.
function border(x: number, y: number, w: number) {
  const out: string[] = [];
  for (let s = 0; s < 4; s++) {
    const pts: string[] = [];
    for (let t = 0; t <= w; t += 3) pts.push(`${(x + t).toFixed(0)},${(y + 5 * Math.sin(t / 9 + (s * Math.PI) / 2)).toFixed(1)}`);
    out.push(`<polyline points="${pts.join(" ")}" fill="none" stroke="${RULE}" stroke-width=".9" stroke-opacity=".7"/>`);
  }
  return out.join("");
}

export type CardInput = { repo: string; usd: number; rank: number; of: number; fam: number[]; signed: number; host: string };
export function cardSvg(c: CardInput) {
  const [own, name] = c.repo.split("/"), W = 1200, H = 630, L = 72, ROOM = 600;
  const zero = !c.signed || c.usd <= 0, amount = money(c.usd);
  const nameSize = fit("bold", name, 60, ROOM), ownSize = Math.min(30, fit("med", own + "/", 30, ROOM));
  const amtSize = fit("wide", amount, 150, ROOM);
  const ms = makers(c.fam), bar: string[] = [];
  let bx = L; const total = c.fam.reduce((a, b) => a + b, 0) || 1;
  c.fam.forEach((x, i) => { if (x > 0) { const w = (x / total) * ROOM; bar.push(`<rect x="${bx.toFixed(1)}" y="512" width="${Math.max(1, w).toFixed(1)}" height="16" fill="${INKS[i]}"/>`); bx += w; } });
  const legend = zero ? "" : ms.slice(0, 3).map((m) => `${m.maker} ${Math.round(m.share * 100) || "<1"}%`).join("     ");
  const url = `${c.host}/${c.repo}`, urlSize = fit("med", url, 20, 330);
  const serial = String(c.rank).padStart(4, "0");
  const inner = zero
    ? [text("wide", "NO", 930, 305, 40, SERIAL, { anchor: "middle" }), text("wide", "MARKS", 930, 352, 40, SERIAL, { anchor: "middle" })]
    : [text("med", "RANK", 930, 262, 20, SOFT, { anchor: "middle", spacing: 3 }), text("wide", `#${num(c.rank)}`, 930, 340, fit("wide", `#${num(c.rank)}`, 78, 210), SERIAL, { anchor: "middle" }), text("med", `of ${num(c.of)} repos`, 930, 384, 22, SOFT, { anchor: "middle" })];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="${PAPER}"/>
<rect x="22" y="22" width="${W - 44}" height="${H - 44}" fill="none" stroke="${INK}" stroke-width="2.5"/>
<rect x="32" y="32" width="${W - 64}" height="${H - 64}" fill="none" stroke="${RULE}" stroke-width="1"/>
${border(44, 46, W - 88)}${border(44, H - 46, W - 88)}
${medallion(930, 318, c.fam)}
${inner.join("")}
${text("wide", SITE.toUpperCase(), L, 112, 24, INK, { spacing: 3 })}
${text("med", `No. ${serial}`, W - 64, 112, 24, SERIAL, { anchor: "end", spacing: 2 })}
${text("med", own + "/", L, 182, ownSize, SOFT)}
${text("bold", name, L, 182 + nameSize * 1.05, nameSize, INK)}
${text("wide", amount, L, 420, amtSize, INK)}
${text("med", zero ? "No agent signed a commit since January 2025" : "in AI coding tokens since January 2025", L, 466, 27, SOFT)}
${zero ? text("med", "Handwritten, as far as the commits say.", L, 504, 22, SOFT) : bar.join("") + text("med", legend, L, 562, 20, SOFT)}
${text("med", url, W - 64, 590, urlSize, SOFT, { anchor: "end" })}
${zero ? "" : text("med", "Estimated minimum at list prices", L, 590, 20, SOFT)}
</svg>`;
}

export type HomeInput = { total: number; repos: number; top: { repo: string; usd: number }[]; fam: number[]; host: string };
export function homeSvg(h: HomeInput) {
  const W = 1200, H = 630, L = 72;
  const head = ["Stars are free.", "Tokens are not."], hs = Math.min(fit("wide", head[0], 54, 600), fit("wide", head[1], 54, 600));
  const rows = h.top.slice(0, 3).map((t, i) => {
    const y = 380 + i * 50, label = `${i + 1}  ${t.repo}`, s = fit("bold", label, 27, 450);
    return text("bold", `${i + 1}`, L, y, 27, SERIAL) + text("bold", t.repo, L + 34, y, s, INK) + text("med", money(t.usd), L + 600, y, 27, INK, { anchor: "end" });
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="${PAPER}"/>
<rect x="22" y="22" width="${W - 44}" height="${H - 44}" fill="none" stroke="${INK}" stroke-width="2.5"/>
<rect x="32" y="32" width="${W - 64}" height="${H - 64}" fill="none" stroke="${RULE}" stroke-width="1"/>
${border(44, 46, W - 88)}${border(44, H - 46, W - 88)}
${medallion(930, 318, h.fam)}
${text("med", "ALL REPOS", 930, 268, 20, SOFT, { anchor: "middle", spacing: 3 })}
${text("wide", money(h.total), 930, 336, fit("wide", money(h.total), 64, 220), INK, { anchor: "middle" })}
${text("med", `across ${num(h.repos)}`, 930, 378, 22, SOFT, { anchor: "middle" })}
${text("wide", SITE.toUpperCase(), L, 112, 24, INK, { spacing: 3 })}
${text("wide", head[0], L, 196, hs, INK)}${text("wide", head[1], L, 196 + hs * 1.15, hs, INK)}
${text("med", "GitHub's most starred repos, ranked by AI tokens.", L, 318, 22, SOFT)}
${rows.join("")}
${text("med", `What did yours cost?  ${h.host}`, L, 590, 22, SOFT)}
</svg>`;
}

export const png = (svg: string) => new Resvg(svg, { font: { fontFiles: Object.values(FONTS), loadSystemFonts: false, defaultFontFamily: "Hanken Grotesk" }, fitTo: { mode: "original" } }).render().asPng();

// A README badge in the usual flat style. The widths follow Verdana at 11px, which is what badges are drawn in.
const V: Record<string, number> = { " ": 3.9, $: 7, ".": 3.6, ",": 3.6, K: 7.6, M: 8.6, A: 7.5, I: 4.2 };
const vw = (s: string) => [...s].reduce((a, ch) => a + (V[ch] ?? (/[0-9]/.test(ch) ? 7 : /[a-z]/.test(ch) ? (/[ilj]/.test(ch) ? 3.1 : /[mw]/.test(ch) ? 9.7 : 6.6) : 7.5)), 0);
export function badgeSvg(usd: number | null) {
  const left = "AI tokens", right = usd === null ? "not scanned" : money(usd), lw = Math.round(vw(left) + 12), rw = Math.round(vw(right) + 12), w = lw + rw;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="20" role="img" aria-label="${left}: ${esc(right)}"><title>${left}: ${esc(right)}</title>
<linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#bbb" stop-opacity=".1"/><stop offset="1" stop-opacity=".1"/></linearGradient>
<clipPath id="r"><rect width="${w}" height="20" rx="3" fill="#fff"/></clipPath>
<g clip-path="url(#r)"><rect width="${lw}" height="20" fill="#555"/><rect x="${lw}" width="${rw}" height="20" fill="${usd === null ? "#9f9f9f" : SERIAL}"/><rect width="${w}" height="20" fill="url(#s)"/></g>
<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">
<text x="${lw / 2}" y="15" fill="#010101" fill-opacity=".3">${left}</text><text x="${lw / 2}" y="14">${left}</text>
<text x="${lw + rw / 2}" y="15" fill="#010101" fill-opacity=".3">${esc(right)}</text><text x="${lw + rw / 2}" y="14">${esc(right)}</text></g></svg>`;
}
