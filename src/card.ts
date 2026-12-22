// The share card: a 1200 by 630 banknote that social sites show when someone posts a repo's link, and the README badge.
import { Resvg } from "@resvg/resvg-js";
import opentype from "opentype.js";
import { FAMILIES } from "./estimate";

export const SITE = process.env.SITE_NAME ?? "Repo Bankroll";
const A = new URL("../assets/", import.meta.url).pathname;
const FONTS = { wide: `${A}anybody-wide-800.ttf`, med: `${A}hanken-500.ttf`, bold: `${A}hanken-700.ttf` };
const metric = Object.fromEntries(Object.entries(FONTS).map(([k, f]) => [k, opentype.loadSync(f)])) as Record<keyof typeof FONTS, opentype.Font>;
const FACE = { wide: `font-family="Anybody ExtraExpanded" font-weight="800"`, med: `font-family="Hanken Grotesk" font-weight="500"`, bold: `font-family="Hanken Grotesk" font-weight="700"` };

// The day theme's paper and inks, the same as the site's.
const PAPER = "#e6ece7", INK = "#0f1d17", SOFT = "#3f5449", HAIR = "#b8c7bd", RULE = "#7e9487", SERIAL = "#b92824";
const INKS = ["#613da1", "#b0307f", "#a069cc", "#7a62a8", "#0b5a70", "#17804e", "#5f8f1c", "#0a7d8c", "#6b4200", "#b8670a", "#988300", "#83683a", "#c4492a", "#6b706d", "#6f8c7b"];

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
  return [...by].map(([maker, usd]) => ({ maker, usd, share: usd / total })).filter((m) => m.usd > 0).sort((a, b) => +(a.maker === "No mark") - +(b.maker === "No mark") || b.usd - a.usd);
}

// An engraved rosette: rings of waves running against each other, each strand in the ink of the money it stands for.
const SEAL_GREY = "#3f6f5a";
const MAKER_INK: Record<string, string> = { Anthropic: "#613da1", OpenAI: "#0a7d8c", Google: "#b8670a", "Other makers": "#c4492a", "Maker unknown": "#6b706d", "No mark": "#6f8c7b" };
function medallion(cx: number, cy: number, fam: number[], k = 0.92, zero = false) {
  const total = fam.reduce((a, b) => a + b, 0), strands: string[] = [];
  const inkFor: string[] = [];
  const order = fam.map((x, i) => [x, i]).filter(([x]) => x > 0).sort((a, b) => b[0] - a[0]);
  const N = 18;
  const sealInk = (i: number) => (i === INKS.length - 2 ? SEAL_GREY : INKS[i]);
  for (const [x, i] of order) for (let n = Math.max(1, Math.round((x / (total || 1)) * N)); n > 0 && inkFor.length < N; n--) inkFor.push(sealInk(i));
  if (zero || !inkFor.length) inkFor.push(SOFT);
  while (inkFor.length < N) inkFor.push(inkFor[inkFor.length % Math.max(1, inkFor.length)]);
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
  ring(196 * k, 16 * k, 30, N, 1.1, 3);
  ring(160 * k, 11 * k, 22, N, 1, 2);
  strands.push(`<circle cx="${cx}" cy="${cy}" r="${132 * k}" fill="${PAPER}" stroke="${RULE}" stroke-width="1.5"/><circle cx="${cx}" cy="${cy}" r="${124 * k}" fill="none" stroke="${HAIR}" stroke-width="1"/>`);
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

export type CardInput = { repo: string; usd: number; rank: number; of: number; fam: number[]; host: string };
// A name too wide for one line breaks after a hyphen, underscore or dot, onto two lines at no less than 28px, then ends in "...".
function nameLines(name: string, room: number): { lines: string[]; size: number } {
  const one = fit("bold", name, 60, room);
  if (one >= 34) return { lines: [name], size: one };
  const parts = name.split(/(?<=[-_.])/), size = 30;
  let a = "", i = 0;
  while (i < parts.length && width("bold", a + parts[i], size) <= room) a += parts[i++];
  if (!a) { a = name; i = parts.length; }
  let b = parts.slice(i).join("");
  while (b && width("bold", b, size) > room) b = b.slice(0, -2);
  if (b && b !== parts.slice(i).join("")) b = b.replace(/[-_.]?$/, "") + "...";
  return { lines: b ? [a, b] : [a], size: b ? size : Math.max(28, fit("bold", a, 60, room)) };
}
// Spend by maker in the bar and its key, biggest maker first, so the two read in the same order.
function barAndKey(fam: number[], x0: number, room: number) {
  const ms = makers(fam), total = ms.reduce((a, m) => a + m.usd, 0) || 1, out: string[] = [];
  let x = x0;
  // One flat colour per maker, the same in the bar and its key. Slivers under 2px are left out.
  const shown = ms.filter((m) => (m.usd / total) * room >= 2), sum = shown.reduce((a, m) => a + m.usd, 0) || 1;
  for (const m of shown) { const w = (m.usd / sum) * room; out.push(`<rect x="${x.toFixed(1)}" y="458" width="${w.toFixed(1)}" height="16" fill="${MAKER_INK[m.maker] ?? RULE}"/>`); x += w; }
  let kx = x0;
  const none = ms.filter((m) => m.maker === "No mark"), named = ms.filter((m) => m.maker !== "No mark").slice(0, 3 - none.length);
  const share = (s: number) => (s < 0.005 ? "<1" : s > 0.995 && s < 1 ? ">99" : Math.round(s * 100));
  for (const m of [...named, ...none]) {
    const label = `${m.maker === "No mark" ? "Likely, no mark" : m.maker} ${share(m.share)}%`;
    if (kx + 20 + width("med", label, 21) > x0 + room) break;
    out.push(`<rect x="${kx}" y="${502 - 13}" width="14" height="14" fill="${MAKER_INK[m.maker] ?? RULE}"/>` + text("med", label, kx + 20, 502, 21, SOFT));
    kx += 20 + width("med", label, 21) + 24;
  }
  return out.join("");
}
export function cardSvg(c: CardInput) {
  const [own, name] = c.repo.split("/"), W = 1200, H = 630, L = 72, ROOM = 600;
  const zero = c.usd <= 0, amount = money(c.usd);
  const ownSize = Math.min(28, fit("med", own + "/", 28, ROOM)), nm = nameLines(name, ROOM);
  const amtSize = fit("wide", amount, 140, ROOM - 20), amtY = 384;
  const full = `${c.host}/${c.repo}`, url = width("med", full, 20) <= 700 && (zero || width("med", full, 20) <= 1136 - 72 - width("med", "Estimate, at list prices", 20) - 40) ? full : c.host;
  const serial = String(c.rank).padStart(4, "0"), CX = 926, CY = 322;
  const nameAt = (i: number) => 180 + (nm.lines.length > 1 ? 8 : 0) + nm.size * 1.08 + i * nm.size * 1.15;
  const dz = zero ? 24 : 0; // the $0 card has room to spare: sit its amount and lines lower
  const inner = zero
    ? [text("wide", "HAND", CX, CY - 7, Math.min(26, fit("wide", "WRITTEN", 40, 200)), SOFT, { anchor: "middle" }), text("wide", "WRITTEN", CX, CY + 25, Math.min(26, fit("wide", "WRITTEN", 40, 200)), SOFT, { anchor: "middle" })]
    : [text("med", "RANK", CX, CY - 56, 20, SOFT, { anchor: "middle", spacing: 3 }), text("wide", `#${num(c.rank)}`, CX, CY + 22, fit("wide", `#${num(c.rank)}`, 76, 190), SERIAL, { anchor: "middle" }), text("med", `of ${num(c.of)} repos`, CX, CY + 66, 22, SOFT, { anchor: "middle" })];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="${PAPER}"/>
<rect x="22" y="22" width="${W - 44}" height="${H - 44}" fill="none" stroke="${INK}" stroke-width="2.5"/>
<rect x="32" y="32" width="${W - 64}" height="${H - 64}" fill="none" stroke="${RULE}" stroke-width="1"/>
${border(44, 46, W - 88)}${border(44, H - 46, W - 88)}
${medallion(CX, CY, c.fam, 0.92, zero)}
${inner.join("")}
${text("wide", SITE.toUpperCase(), L, 112, 24, INK, { spacing: 3 })}
${text("med", `No. ${serial}`, W - 64, 112, 24, SERIAL, { anchor: "end", spacing: 2 })}
${text("med", own + "/", L, 180, ownSize, SOFT)}
${nm.lines.map((l, i) => text("bold", l, L, nameAt(i), nm.size, INK)).join("")}
${text("wide", amount, L - 6, amtY + dz, amtSize, INK)}
${zero
    ? text("bold", "Handwritten, as far as the commits say.", L, 432 + dz, 30, INK) + text("med", "No marked or likely agent work since January 2025", L, 470 + dz, 22, SOFT)
    : text("med", "in AI coding tokens since January 2025", L, 424, 27, SOFT) + barAndKey(c.fam, L, ROOM)}
${zero ? "" : text("med", "Estimate, at list prices", L, 552, 20, SOFT)}
${text("med", url, W - 64, 552, 20, SOFT, { anchor: "end" })}
</svg>`;
}

export type HomeInput = { total: number; repos: number; top: { repo: string; usd: number }[]; fam: number[]; host: string };
export function homeSvg(h: HomeInput) {
  const W = 1200, H = 630, L = 72;
  const head = ["Stars are free.", "Tokens are not."], hs = Math.min(fit("wide", head[0], 54, 600), fit("wide", head[1], 54, 600));
  const rows = h.top.slice(0, 3).map((t, i) => {
    const y = 378 + i * 46, label = `${i + 1}  ${t.repo}`, s = fit("bold", label, 27, 450);
    return text("bold", `${i + 1}`, L, y, 27, SERIAL) + text("bold", t.repo, L + 34, y, s, INK) + text("med", money(t.usd), L + 600, y, 27, INK, { anchor: "end" });
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="${PAPER}"/>
<rect x="22" y="22" width="${W - 44}" height="${H - 44}" fill="none" stroke="${INK}" stroke-width="2.5"/>
<rect x="32" y="32" width="${W - 64}" height="${H - 64}" fill="none" stroke="${RULE}" stroke-width="1"/>
${border(44, 46, W - 88)}${border(44, H - 46, W - 88)}
${medallion(926, 322, h.fam)}
${text("med", "ALL REPOS", 926, 268, 20, SOFT, { anchor: "middle", spacing: 3 })}
${text("wide", money(h.total), 926, 338, fit("wide", money(h.total), 64, 200), INK, { anchor: "middle" })}
${text("med", `across ${num(h.repos)} repos`, 926, 378, 22, SOFT, { anchor: "middle" })}
${text("wide", SITE.toUpperCase(), L, 112, 24, INK, { spacing: 3 })}
${text("wide", head[0], L, 196, hs, INK)}${text("wide", head[1], L, 196 + hs * 1.15, hs, INK)}
${text("med", "GitHub's most starred repos, ranked by AI token cost.", L, 318, 22, SOFT)}
${rows.join("")}
${text("bold", "What did yours cost?", L, 552, 28, INK)}${text("med", h.host, W - 64, 552, 20, SOFT, { anchor: "end" })}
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
<g clip-path="url(#r)"><rect width="${lw}" height="20" fill="#555"/><rect x="${lw}" width="${rw}" height="20" fill="${usd === null ? "#9f9f9f" : usd <= 0 ? "#2e6b4f" : SERIAL}"/><rect width="${w}" height="20" fill="url(#s)"/></g>
<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">
<text x="${lw / 2}" y="15" fill="#010101" fill-opacity=".3">${left}</text><text x="${lw / 2}" y="14">${left}</text>
<text x="${lw + rw / 2}" y="15" fill="#010101" fill-opacity=".3">${esc(right)}</text><text x="${lw + rw / 2}" y="14">${esc(right)}</text></g></svg>`;
}
