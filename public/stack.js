// The pile of $1 bills and the things that stand beside it, drawn as SVG. The page and the share images both use this file, so they always match.
// Colours are CSS variables: --bill --edge --side --band for the money, --obj --obj2 --gap for everything else, --rule for the wall.
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), num = (n) => Math.round(n).toLocaleString("en-US");
export const sig = (x, n = 3) => (x ? +x.toPrecision(n) : 0);
export const short = (x) => (x >= 1e6 ? "$" + sig(x / 1e6) + "M" : x >= 1e4 ? "$" + sig(x / 1e3) + "K" : x >= 100 ? "$" + num(sig(x)) : x > 0 ? "$" + x.toFixed(2) : "$0");
export const long = (x) => (x >= 100 ? "$" + num(sig(x)) : x > 0 ? "$" + x.toFixed(2) : "$0");
const seed = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822519) ^ Math.imul(h ^ (h >>> 13), 3266489917); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; };
export { seed };
let wide = () => 0; // how wide text is, by the page's canvas or the server's font files: (weight, size, text) => pixels
export const measureWith = (f) => { wide = f; };

/* ---------- 1. Stacked: spend as a stack of $1 bills, 0.0043 inches each ---------- */
const one = (x) => x.toFixed(1).replace(/\.0$/, "");
export const inch = (u) => u * 0.0043, tall = (i) => (i >= 120 ? num(i / 12) + " ft" : i >= 24 ? one(i / 12) + " ft" : i >= 0.1 ? one(i) + " in" : i.toFixed(2) + " in");
export const says = (i) => (i >= 120 ? num(i / 12) + " feet" : i >= 24 ? one(i / 12) + " feet" : (i >= 0.1 ? one(i) : i.toFixed(2)) + " inches");
const P = (d, x = "") => `<path d="${d}" fill="var(--obj)" ${x}/>`, box = (x, y, w, h, f = "var(--obj)", e = "") => `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${f}" ${e}/>`;
const G = "var(--gap)";
// A path in shares of the height h, so every drawing below reads in the same units: "M-.1,0L.1,-1" is a tenth left of centre on the ground, up to the top.
const S = (h, d) => d.replace(/-?\d*\.?\d+/g, (n) => +(n * h).toFixed(2)), Q = (h, d, f = "var(--obj)", x = "") => `<path d="${S(h, d)}" fill="${f}" ${x}/>`, SH = "var(--obj2)";
const bx = (h, x, y, w, t, f, e) => box(x * h, y * h, w * h, t * h, f, e), dot = (h, x, y, r, f = SH) => `<circle cx="${(x * h).toFixed(1)}" cy="${(y * h).toFixed(1)}" r="${(r * h).toFixed(1)}" fill="${f}"/>`;
const word = (h, t, x, y, z, turn = 0, f = G) => `<text transform="translate(${x * h} ${y * h}) rotate(${turn})" text-anchor="middle" font-size="${(z * h).toFixed(1)}" font-weight="900" fill="${f}">${t}</text>`;
// Each thing: name in a sentence, short label (two lines), height in inches, width as a share of its height, and how to draw it on the ground at 0,0 with height h.
export const THINGS = [
  ["a penny", ["Penny"], 0.75, 1, (h) => dot(h, 0, -.5, .5, "var(--obj)") + `<circle cy="${-h / 2}" r="${h * .435}" fill="none" stroke="${SH}" stroke-width="${h * .022}"/>` + word(h, "1", 0, -.29, .58, 0, SH) + word(h, "CENT", 0, -.16, .1, 0, SH)],
  ["a golf ball", ["Golf ball"], 1.68, 1, (h) => { let o = dot(h, 0, -.5, .5, "var(--obj)"); for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const x = (i + (j % 2 ? .5 : 0)) * .118, y = j * .102, d = Math.hypot(x, y); if (d < .45) o += `<ellipse cx="${(x * h).toFixed(1)}" cy="${((y - .5) * h).toFixed(1)}" rx="${(h * .04 * (1 - d * d * 1.6)).toFixed(1)}" ry="${(h * .04 * (1 - d * d)).toFixed(1)}" fill="${SH}"/>`; } return o; }],
  ["a soda can", ["Soda can"], 4.83, .54, (h) => Q(h, "M-.2,-1H.2L.215,-.975L.27,-.9V-.08L.21,0H-.21L-.27,-.08V-.9L-.215,-.975Z") + Q(h, "M-.27,-.34C-.1,-.2 .08,-.62 .27,-.5V-.26C.1,-.36 -.1,.02 -.27,-.12Z", SH) + bx(h, -.215, -.978, .43, .012, G) + bx(h, -.27, -.9, .54, .01, G) + bx(h, -.27, -.085, .54, .01, G) + word(h, "SODA", 0, -.665, .155)],
  ["a wine bottle", ["Wine bottle"], 12, .25, (h) => Q(h, "M-.042,-1H.042V-.965H.036V-.72C.04,-.62 .125,-.63 .125,-.52V-.02Q.125,0 .105,0H-.105Q-.125,0 -.125,-.02V-.52C-.125,-.63 -.04,-.62 -.036,-.72V-.965H-.042Z") + bx(h, -.042, -.93, .084, .16, SH) + bx(h, -.105, -.42, .21, .26, G) + bx(h, -.07, -.36, .14, .014) + bx(h, -.07, -.32, .14, .014) + bx(h, -.04, -.25, .08, .04)],
  ["a desk", ["Desk"], 29, 1.5, (h) => bx(h, -.75, -1, 1.5, .07) + bx(h, -.7, -.94, .06, .94) + bx(h, .2, -.94, .5, .94) + [-.88, -.6, -.32].map((y) => bx(h, .235, y, .43, .24, SH) + bx(h, .39, y + .1, .12, .035, G)).join("")],
  ["the average adult", ["Average", "adult"], 67, .27, (h) => dot(h, 0, -.932, .066, "var(--obj)") + Q(h, "M-.135,-.79Q-.135,-.852 -.075,-.852H.075Q.135,-.852 .135,-.79V-.47Q.135,-.448 .115,-.448Q.095,-.448 .095,-.47V-.75H.083V-.025Q.083,0 .05,0Q.012,0 .012,-.025V-.42H-.012V-.025Q-.012,0 -.05,0Q-.083,0 -.083,-.025V-.75H-.095V-.47Q-.095,-.448 -.115,-.448Q-.135,-.448 -.135,-.47Z")],
  ["a front door", ["Front door"], 80, .45, (h) => bx(h, -.225, -1, .45, 1) + [[-.175, -.94, .39], [.015, -.94, .39], [-.175, -.4, .34], [.015, -.4, .34]].map(([x, y, t]) => bx(h, x, y, .16, t, SH)).join("") + dot(h, .19, -.475, .018, G)],
  ["a giraffe", ["Giraffe"], 216, .53, (h) => Q(h, "M-.2,-.49L-.12,-.4L-.147,-.22L-.143,0H-.178L-.186,-.22L-.21,-.42ZM.07,-.44L.128,-.44L.113,-.2L.12,0H.085L.085,-.2Z") + Q(h, "M-.15,-.42L-.07,-.4L-.103,-.2L-.098,0H-.132L-.14,-.2ZM.02,-.4L.08,-.4L.062,-.2L.065,0H.031L.034,-.2Z", SH) + Q(h, "M-.215,-.49C-.2,-.555 -.1,-.56 -.01,-.578C.06,-.61 .1,-.76 .132,-.915L.088,-.945Q.11,-.965 .142,-.95L.146,-.995Q.155,-1.005 .164,-.995L.166,-.955C.2,-.955 .24,-.92 .272,-.9C.295,-.885 .288,-.862 .262,-.862C.235,-.86 .21,-.872 .186,-.862C.178,-.75 .155,-.6 .137,-.49C.13,-.43 .12,-.395 .08,-.385C0,-.36 -.1,-.36 -.16,-.385C-.215,-.41 -.22,-.45 -.215,-.49Z") + Q(h, "M-.21,-.5C-.25,-.46 -.236,-.38 -.246,-.33L-.25,-.29H-.225L-.228,-.33C-.222,-.38 -.226,-.43 -.2,-.46Z") + Q(h, "M-.18,-.5L-.13,-.535L-.105,-.49L-.15,-.455ZM-.085,-.535L-.03,-.55L-.015,-.5L-.07,-.48ZM-.12,-.44L-.075,-.455L-.055,-.405L-.11,-.395ZM.01,-.545L.06,-.57L.09,-.51L.03,-.485ZM-.03,-.46L.02,-.465L.03,-.405L-.02,-.4ZM.055,-.465L.105,-.48L.1,-.42L.055,-.415ZM.075,-.615L.11,-.68L.135,-.65L.115,-.575ZM.115,-.72L.135,-.785L.155,-.76L.145,-.695ZM.143,-.815L.155,-.87L.17,-.85L.165,-.8Z", SH) + dot(h, .2, -.918, .007, G)],
  ["a telephone pole", ["Telephone", "pole"], 480, .24, (h) => bx(h, -.014, -1, .028, 1) + bx(h, -.12, -.94, .24, .022) + bx(h, -.09, -.85, .18, .022) + Q(h, "M-.08,-.92L0,-.81L.08,-.92H.065L0,-.835L-.065,-.92Z", SH) + [-.115, -.062, .042, .095].map((x) => bx(h, x, -.968, .02, .03)).join("") + [-.085, .065].map((x) => bx(h, x, -.876, .02, .028)).join("")],
  ["a ten-story building", ["Ten-story", "building"], 1200, .36, (h) => bx(h, -.18, -.985, .36, .985) + bx(h, -.19, -1, .38, .02) + bx(h, .1, -.965, .08, .965, SH) + Array.from({ length: 27 }, (_, i) => bx(h, -.15 + (i % 3) * .083, -.945 + Math.floor(i / 3) * .094, .055, .055, G)).join("") + bx(h, -.075, -.085, .07, .085, G)],
  ["the Leaning Tower of Pisa", ["Tower", "of Pisa"], 2196, .36, (h) => `<g transform="translate(${-.03 * h}) rotate(4)">` + bx(h, -.145, -.16, .29, .16) + [-.115, -.055, .005, .065].map((x) => bx(h, x + .005, -.13, .04, .13, SH, `rx="${.02 * h}"`)).join("") + Array.from({ length: 6 }, (_, i) => { const y = -.175 - i * .115; return bx(h, -.145, y, .29, .017) + bx(h, -.122, y - .1, .244, .1) + Array.from({ length: 7 }, (_, k) => bx(h, -.112 + k * .033, y - .08, .024, .078, G, `rx="${.012 * h}"`)).join(""); }).join("") + bx(h, -.145, -.865, .29, .017) + bx(h, -.09, -.985, .18, .122) + [-.07, -.015, .04].map((x) => bx(h, x, -.955, .03, .09, G, `rx="${.015 * h}"`)).join("") + bx(h, -.1, -.998, .2, .016) + "</g>"],
  ["the Statue of Liberty", ["Statue of", "Liberty"], 3660, .32, (h) => Q(h, "M-.16,0V-.05H-.135V-.095H-.1L-.082,-.4H-.098V-.435H-.085V-.465H-.07V-.5H.07V-.465H.085V-.435H.098V-.4H.082L.1,-.095H.135V-.05H.16V0Z") + [-.045, -.012, .021].map((x) => bx(h, x, -.37, .024, .15, SH)).join("") + bx(h, -.025, -.095, .05, .06, SH) + Q(h, "M-.066,-.5C-.062,-.6 -.05,-.66 -.052,-.735C-.053,-.775 -.035,-.788 -.016,-.795H.02C.042,-.79 .056,-.772 .058,-.745C.062,-.7 .056,-.67 .056,-.64C.06,-.6 .066,-.55 .07,-.5Z") + Q(h, "M-.05,-.72L-.08,-.92L-.058,-.924L-.018,-.79Z") + Q(h, "M-.092,-.94H-.046L-.052,-.918H-.086ZM-.08,-.942C-.094,-.962 -.07,-.975 -.068,-1C-.056,-.982 -.044,-.962 -.058,-.942Z") + `<ellipse cx="${.002 * h}" cy="${-.822 * h}" rx="${.021 * h}" ry="${.03 * h}" fill="var(--obj)"/>` + [-75, -50, -25, 0, 25, 50, 75].map((a) => `<path transform="translate(${.002 * h} ${-.838 * h}) rotate(${a})" d="${S(h, "M-.006,-.018L0,-.056L.006,-.018Z")}" fill="var(--obj)"/>`).join("") + `<g transform="rotate(10 ${.05 * h} ${-.69 * h})">${bx(h, .035, -.735, .04, .07, SH)}</g>` + `<path d="${S(h, "M-.03,-.5C-.02,-.6 -.028,-.68 -.005,-.76M.005,-.5C.01,-.58 .005,-.63 .035,-.66M.038,-.5C.038,-.55 .036,-.58 .046,-.61")}" fill="none" stroke="${SH}" stroke-width="${.007 * h}"/>`],
  ["the Washington Monument", ["Washington", "Monument"], 6660, .1, (h) => Q(h, "M-.05,0L-.032,-.9L0,-1L.032,-.9L.05,0Z") + Q(h, "M.014,0L.009,-.9L0,-1L.032,-.9L.05,0Z", SH) + bx(h, -.018, -.89, .007, .009, G) + bx(h, -.004, -.89, .007, .009, G)],
  ["the Eiffel Tower", ["Eiffel", "Tower"], 12996, .4, (h) => Q(h, "M-.2,0C-.13,-.13 -.09,-.24 -.065,-.38C-.04,-.52 -.022,-.68 -.016,-.87H.016C.022,-.68 .04,-.52 .065,-.38C.09,-.24 .13,-.13 .2,0H.12C.105,-.12 .06,-.15 0,-.15C-.06,-.15 -.105,-.12 -.12,0Z") + Q(h, "M-.045,-.24H.045L.03,-.36H-.03ZM-.024,-.42H.024L.004,-.72H-.004Z", G) + bx(h, -.115, -.215, .23, .022) + bx(h, -.07, -.395, .14, .018) + bx(h, -.024, -.885, .048, .02) + Q(h, "M-.012,-.88L-.004,-.94L0,-1L.004,-.94L.012,-.88Z")],
  ["the Burj Khalifa", ["Burj", "Khalifa"], 32604, .2, (h) => Q(h, "M-.1,0V-.2H-.075V-.42H-.05V-.6H-.028V-.76H-.01L0,-1L.01,-.8H.028V-.66H.05V-.5H.075V-.3H.1V0Z") + Q(h, "M.02,0V-.8H.028V-.66H.05V-.5H.075V-.3H.1V0Z", SH)],
];
// One dollar bill, printed flat in a 100 by 43 box, then laid onto a face with a matrix.
export const note = `<rect width="100" height="43" fill="var(--bill)"/><rect x="4" y="4" width="92" height="35" fill="none" stroke="var(--edge)" stroke-width="1.8"/><ellipse cx="50" cy="21.5" rx="13" ry="14.5" fill="var(--edge)"/><circle cx="50" cy="18" r="4.6" fill="var(--bill)"/><path d="M41 31q9-10 18 0z" fill="var(--bill)"/>` + [[14, 15], [86, 15], [14, 36], [86, 36]].map(([x, y]) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="12" font-weight="900" fill="var(--edge)">1</text>`).join("");
export const loose = (x, y, z, turn, lean = 0) => `<g transform="translate(${x} ${y}) rotate(${turn}) skewX(${lean}) scale(${z / 100})">${note}</g>`;
// A pile of notes, w wide, on the ground at 0,0. The height is to scale. Notes are strapped in bundles of a hundred when there is room to draw them.
export function pile(u, w, px, key, drop) {
  const H = Math.max(1.5, inch(u) * px), rnd = seed(key), real = 0.43 * px, strapped = real > 16, want = strapped ? real : Math.max(13, w * .19), n = H < 14 ? 1 : strapped ? Math.max(1, Math.ceil(H / real - .02)) : Math.max(1, Math.round(H / want)), bh = strapped && n > 1 ? real : H / n, d = w * .3, dy = w * .13, out = [];
  const line = Math.max(2.6, Math.min(6, 0.0043 * px * (real > 60 ? 4 : 8)));
  for (let i = 0; i < n; i++) {
    const h = i === n - 1 ? H - bh * (n - 1) : bh, y = -bh * i - h, j = n > 1 && i ? (rnd() - .5) * w * .1 : 0, last = i === n - 1;
    let s = `<path d="M${w / 2} ${y}l${d} ${-dy}v${h}l${-d} ${dy}z" fill="var(--side)"/>` + box(-w / 2, y, w, h, "var(--bill)"), front = "", flank = "";
    for (let k = line; k < h - 1; k += line) { front += `M${-w / 2} ${(y + k).toFixed(1)}h${w}`; flank += `M${w / 2} ${(y + k).toFixed(1)}l${d} ${-dy}`; }
    if (front) s += `<path d="${front}" stroke="var(--edge)" stroke-width="${Math.min(1.1, line * .3)}" fill="none" opacity=".5"/><path d="${flank}" stroke="var(--edge)" stroke-width="${Math.min(1.1, line * .3)}" fill="none" opacity=".7"/>`;
    if (h > 9) s += `<path d="M${-w * .11} ${y}h${w * .22}v${h}h${-w * .22}z" fill="var(--band)"/><path d="M${w * .5 + d * .39} ${y - dy * .39}l${d * .22} ${-dy * .22}v${h}l${-d * .22} ${dy * .22}z" fill="var(--band)" opacity=".85"/>`;
    s += `<path d="M${-w / 2} ${y + h}h${w}l${d} ${-dy}" stroke="var(--edge)" stroke-width="${w > 80 ? 2 : 1.4}" fill="none"/>`;
    // Every bundle has a top, so a crooked pile shows paper at each step.
    s += last ? `<g transform="matrix(${w / 100} 0 ${-d / 43} ${dy / 43} ${-w / 2 + d} ${y - dy})">${note}</g><path d="M${-w / 2} ${y}l${d} ${-dy}h${w}l${-d} ${dy}z" fill="none" stroke="var(--edge)" stroke-width="1.2"/>` : `<path d="M${-w / 2} ${y}l${d} ${-dy}h${w}l${-d} ${dy}z" fill="var(--bill)"/>`;
    out.push(`<g transform="translate(${j.toFixed(1)} 0)"><g${drop ? ` class="drop" style="animation-delay:${Math.round((i / n) * 900)}ms"` : ""}>${s}</g></g>`);
  }
  return out.join("");
}
const nice = (max) => { const p = 10 ** Math.floor(Math.log10(max)); return [1, 2, 5, 10].map((k) => k * p).find((k) => max / k <= 5) ?? p; };
function heights(max, px, y0, x1, x2, z = 15) { // the ruled wall behind the stacks
  const ft = max >= 24, unit = ft ? 12 : 1, st = nice(max / unit), out = [];
  for (let v = st; v * unit <= max * 1.001; v += st) { const y = y0 - v * unit * px; out.push(`<path d="M${x1.toFixed(1)} ${y.toFixed(1)}H${x2}" stroke="var(--rule)" stroke-width="1.5"/><text x="${x2}" y="${(y - 6).toFixed(1)}" text-anchor="end" font-size="${z}" font-weight="600" fill="currentColor">${v >= 1000 ? num(v) : +v.toFixed(3)} ${ft ? "ft" : "in"}</text>`); }
  return out.join("");
}
// What to stand beside the pile, how many of it on top of each other, and the sentence that goes with it.
export function match(u) {
  const i = inch(u), low = THINGS.filter((t) => t[2] <= i), up = THINGS.find((t) => t[2] > i), t = low.at(-1);
  if (up && i >= up[2] * .85) return { t: up, n: 1, say: `Almost as tall as ${up[0]}` };
  if (!t) return { t: up, n: 1, say: `Not even as tall as ${up[0]}` };
  const x = i / t[2]; return x < 1.9 ? { t, n: 1, say: `Taller than ${t[0]}` } : { t, n: Math.floor(x + .05), say: x >= 1.95 && x < 2.05 ? `Twice the height of ${t[0]}` : `${x >= 2.95 ? num(x) : x.toFixed(1)} times the height of ${t[0]}` };
}
export const labels = (l, y, z, w = 600) => `<text text-anchor="middle" font-size="${z}" font-weight="${w}" fill="currentColor">${l.map((t, i) => `<tspan x="0" y="${y + i * z * 1.12}">${esc(t)}</tspan>`).join("")}</text>`;

export const height = (u) => (u <= 0 ? "$0" : u < 15 ? Math.ceil(u) + (u > 1 ? " bills" : " bill") : tall(inch(u))); // a few bills are too thin to measure
export const compare = (u) => (u > 0 ? match(u).say : "Not one bill to stack");

// The wall behind the headline: the pile, what it is compared with, and the ruled heights. o: { W, H, x0, x1 (where things stand), room (the tallest anything gets), floor, sw (pile width), lab (label size), drop, edge, air, pending (whose empty spot it is, while a scan has no bills yet) }
export function wall(u, name, key, o) {
  const { W, H, x0, x1, room, lab } = o, y0 = H - o.floor, ih = inch(u), gap = lab < 16 ? 14 : 26, rl = Math.max(14, lab - 2), lw = (l) => Math.max(...l.map((t) => wide(600, lab, t)));
  const sw = u > 0 ? Math.min(o.sw, (x1 - x0 - gap - lw(match(u).t[1])) / 1.34) : o.sw, full = sw * 1.34; // a narrow wall gets a narrower pile, so the label beside it still fits
  if (u <= 0) { // nothing to stack: an empty wall, and someone to show how big it is
    const t = THINGS.find((x) => x[0] === "the average adult"), px = (room * .62) / t[2], x = x0 + (x1 - x0) * .62;
    return svg(o, `${heights(room / px, px, y0, x0, W - o.edge, rl)}<path d="M0 ${y0}H${W}" stroke="currentColor" stroke-width="3"/><g transform="translate(${x.toFixed(1)} ${y0})">${t[4](t[2] * px)}${labels(t[1], lab + 7, lab)}</g><g transform="translate(${(x - (x1 - x0) * .42).toFixed(1)} ${y0})"><path d="M${-sw / 2} -4l${sw * .3} ${-sw * .13}h${sw}l${-sw * .3} ${sw * .13}z" fill="none" stroke="currentColor" stroke-width="2.5" stroke-dasharray="9 7"/>${labels([o.pending ?? "No bills"], lab + 7, lab, 900)}</g>`, y0);
  }
  // Stand the match next to the pile, plus the next thing down if it fits, and zoom the wall out until they all have room.
  const m = match(u), plan = (refs) => { let px = room / Math.max(ih, ...refs.map((x) => x.t[2] * x.n)); const need = () => full + refs.reduce((a, x) => a + gap + Math.max(lw(x.t[1]), x.t[2] * x.t[3] * px), 0); const least = full + refs.reduce((a, x) => a + gap + lw(x.t[1]), 0); while (need() > Math.max(x1 - x0, least + .5)) px *= .985; return { refs, px, need: need() }; };
  const solo = plan([m]), next = THINGS[THINGS.indexOf(m.t) - 1], two = next && m.n === 1 ? plan([{ t: next, n: 1 }, m]) : null, p = two && two.px > solo.px * .94 && next[2] * two.px > 60 ? two : solo, px = p.px;
  let x = x0 + (x1 - x0 - p.need) / (lab < 16 ? 2 : 1.2), sx = 0, art = "";
  const start = x, stand = (k) => { const w = Math.max(lw(k.t[1]), k.t[2] * k.t[3] * px), h = k.t[2] * px; art += `<g transform="translate(${(x + w / 2).toFixed(1)} ${y0})">${Array.from({ length: k.n }, (_, i) => `<g transform="translate(0 ${(-h * i).toFixed(1)})">${k.t[4](h)}</g>`).join("")}${labels(k.t[1], lab + 7, lab)}</g>`; x += w + gap; };
  stand(p.refs[0]); sx = x + sw / 2 + sw * .03; x += full + gap; if (p.refs[1]) stand(p.refs[1]);
  const unit = room / px >= 24 ? 12 : 1, gapY = nice(room / px / unit) * unit * px, marks = [1, 2, 3, 4, 5].map((k) => y0 - k * gapY), top = y0 - ih * px;
  // Loose bills drift beside the top of the pile. One that would cover the thing on its left goes above it, or is left out.
  const l = p.refs[0], lx = start + Math.max(lw(l.t[1]), l.t[2] * l.t[3] * px) / 2, lr = (l.t[2] * l.t[3] * px) / 2, lt = y0 - l.t[2] * l.n * px; let moved = null;
  const clear = ([a, b, z, t, k]) => { if (a > 0) return !marks.some((y) => Math.abs(y - top - b - 10) < 46) && [a, b, z, t, k]; const low = .47 * z; if (sx + a > lx + lr + 4 || top + b + low < lt - 4) return [a, b, z, t, k]; const up = lt - 8 - low - top; return top + up - z * .4 > 4 && !moved && (moved = [a, up, z, t, k]); };
  const air = ih * px > 200 ? o.air.map(clear).filter((b) => b && (!moved || b === moved || b[0] > 0)).map(([a, b, z, t, k], i) => `<g${o.drop ? ` class="flutter" style="animation-delay:${900 + i * 180}ms"` : ""}>${loose((sx + a).toFixed(1), Math.max(14, top + b).toFixed(1), z, t, k)}</g>`).join("") : "";
  return svg(o, `${heights(room / px, px, y0, start - 10, W - o.edge, rl)}${art}<path d="M0 ${y0}H${W}" stroke="currentColor" stroke-width="3"/><g transform="translate(${sx.toFixed(1)} ${y0})">${pile(u, sw, px, key, o.drop)}${labels([shortName(name)], lab + 7, lab, 900)}</g>${air}`, y0);
}
const shortName = (name) => (name.length > 18 ? "This repo" : name);
// The wall during a scan. The pile climbs toward the next thing up at a steady scale, and once it passes it the view zooms out to the one after.
// view: what the last frame showed, moved on by dt seconds; without it, the wall jumps to where it should be. Returns the drawing, the new view, and whether it has settled.
export function climb(u, name, key, o, view, dt) {
  const { W, H, x0, x1, room, lab } = o, y0 = H - o.floor, full = o.sw * 1.34, gap = lab < 16 ? 16 : 30, side = Math.min(x1 - x0 - full - gap, W * .42), at = THINGS.findIndex((t) => t[2] > inch(u)), next = at < 0 ? THINGS.length - 1 : at;
  const [, , h, w] = THINGS[next], to = Math.min(room * .94 / Math.max(h, at < 0 ? inch(u) : 0), side / (h * w)), k = view ? 1 - Math.exp(-dt / .22) : 1, px = view ? view.px * (to / view.px) ** k : to, cast = new Map(view?.cast);
  for (const i of new Set([...cast.keys(), next])) { const was = cast.get(i) ?? 0, a = was + ((i === next ? 1 : 0) - was) * k; if (a < .02 && i !== next) cast.delete(i); else cast.set(i, a); }
  const fits = ([i, a]) => [i, a * Math.max(0, Math.min(1, (1.25 - Math.max((THINGS[i][2] * THINGS[i][3] * px) / side, (THINGS[i][2] * px) / room)) * 5))]; // the next thing comes into view once the wall has zoomed out far enough to hold it
  const art = [...cast].map(fits).filter(([, a]) => a > .02).map(([i, a]) => `<g opacity="${a.toFixed(2)}" transform="translate(${(x1 - side / 2).toFixed(1)} ${y0})">${THINGS[i][4](THINGS[i][2] * px)}${labels(THINGS[i][1], lab + 7, lab)}</g>`).join("");
  return { view: { px, cast }, still: Math.abs(Math.log(px / to)) < .004 && cast.size === 1, svg: svg(o, `${heights(room / px, px, y0, x0 - 10, W - o.edge, Math.max(14, lab - 2))}${art}<path d="M0 ${y0}H${W}" stroke="currentColor" stroke-width="3"/><g transform="translate(${(x1 - side - gap - full / 2).toFixed(1)} ${y0})">${pile(u, o.sw, px, key)}${labels([shortName(name)], lab + 7, lab, 900)}</g>`, y0) };
}
const svg = (o, inner, y0) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${o.W} ${o.H}" width="${o.W}" height="${o.H}" style="--gap:var(--wall)" aria-hidden="true"><path d="M0 ${y0}H${o.W}V${o.H}H0Z" fill="var(--floor)"/>${inner}</svg>`;

// The biggest repos from tallest to shortest, with real landmarks in line between them. reps: [{ r: "owner/repo", u }]
export function skyline(reps, marks, W, small) {
  const all = [...reps.map((r) => ({ r, h: inch(r.u) })), ...marks.map((k) => THINGS.find((t) => t[0] === k)).map((t) => ({ t, h: t[2] }))].sort((a, b) => b.h - a.h);
  const H = small ? 560 : 760, g = H - (small ? 84 : 84), px = (g - (small ? 48 : 70)) / all[0].h, edge = small ? 10 : 40, step = (W - edge * 2) / all.length, bw = Math.min(small ? 46 : 70, step * .62), z = small ? 14 : 17;
  const line = all.map((o, i) => {
    const cx = (edge + step * (i + .5)).toFixed(1), top = `<text y="${(-o.h * px - (o.r ? bw * .13 : 0) - 12).toFixed(1)}" text-anchor="middle" font-size="${small ? 16 : 23}" font-weight="900" fill="currentColor">${tall(o.h)}</text>`;
    if (o.t) return `<g class="mark" transform="translate(${cx} ${g})">${o.t[4](o.h * px)}${top}${labels(o.t[1], z + 11, z)}</g>`;
    const nm = o.r.r.split("/")[1], fits = (t) => (step - (small ? 4 : 10)) / wide(800, z, t), cut = fits(nm) < 1 ? [...nm.matchAll(/[-_.]/g)].map((x) => x.index + 1).sort((a, b) => Math.abs(a - nm.length / 2) - Math.abs(b - nm.length / 2))[0] : 0; // a long name breaks at a hyphen before it shrinks
    const ls = cut ? [nm.slice(0, cut), nm.slice(cut)] : [nm], f = z * Math.min(1, ...ls.map(fits));
    return `<g class="hit" role="button" tabindex="0" aria-label="${esc(o.r.r)}, ${tall(o.h)}, ${long(o.r.u)}" data-r="${esc(o.r.r)}" transform="translate(${cx} ${g})">${box(-step / 2, -g, step, g + 70, "transparent")}<g transform="translate(${-bw * .13} 0)">${pile(o.r.u, bw, px, o.r.r)}</g>${top}<text class="nm" text-anchor="middle" font-size="${f.toFixed(1)}" font-weight="800" fill="currentColor">${ls.map((t, k) => `<tspan x="0" y="${(z * (1 + k * 1.12) + 11).toFixed(1)}">${esc(t)}</tspan>`).join("")}</text><text y="${(z * (1.08 + ls.length * 1.12) + 11).toFixed(1)}" text-anchor="middle" font-size="${z}" font-weight="600" fill="currentColor">${short(o.r.u)}</text></g>`;
  }).join("");
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="--gap:var(--bg1)">${line}<path d="M0 ${g}H${W}" stroke="currentColor" stroke-width="3"/></svg>`;
}
