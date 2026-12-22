const D = JSON.parse(document.getElementById("data").textContent);
const $ = (s) => document.querySelector(s), css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const root = document.documentElement, dark = () => (root.dataset.light ? root.dataset.light === "uv" : matchMedia("(prefers-color-scheme: dark)").matches);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, F = D.families.length, M = 24;
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const el = (t, p = {}, ...kids) => { const n = Object.assign(document.createElement(t), p); n.append(...kids.filter((k) => k != null)); return n; };
const swatch = (f) => { const s = el("i"); s.style.setProperty("--c", ink(f)); return s; };
const ink = (f) => `var(--ink${f})`, hatch = (f) => (!D.families[f].open ? "" : f === F - 2 ? "un any" : "un");

// Estimates are shown to two or three figures, never more than they deserve.
const sig = (x, n = 3) => (x ? +x.toPrecision(n) : 0);
const usd = (x) => (x >= 1e6 ? "$" + sig(x / 1e6) + "M" : x >= 100 ? "$" + sig(x).toLocaleString("en-US") : x > 0 ? "$" + x.toFixed(2) : "$0");
const tok = (t) => (t >= 1e12 ? sig(t / 1e12) + "T" : t >= 1e9 ? sig(t / 1e9) + "B" : sig(t / 1e6, 2) + "M");
const num = (n) => Math.round(n).toLocaleString("en-US");
const pct = (x) => (x > 0 && x < 0.01 ? "under 1%" : Math.round(x * 100) + "%");

const rows = D.rows, all = { r: "All repos together", u: D.totals.usd, t: D.totals.tokens / 1e6, m: Array.from({ length: M }, (_, i) => Array.from({ length: F }, (_, f) => rows.reduce((a, r) => a + r.m[i][f], 0))) };

/* ---------- The rosette: angle is time, radius is spend that month, each ink is a model family ---------- */
const rosette = (() => {
  const cv = $("#rosette"), cx = cv.getContext("2d"), P = 1440, GAP = (30 * Math.PI) / 180, ORDER = D.families.map((_, f) => F - 1 - f);
  let W = 0, dpr = 1, inks = [], from, to, t0 = 0, shown = null, raf = 0;
  const angle = (u) => -Math.PI / 2 + GAP / 2 + u * (Math.PI * 2 - GAP); // the dial opens at the top, between the last month and the first
  const COS = new Float32Array(P + 1), SIN = new Float32Array(P + 1); for (let i = 0; i <= P; i++) { COS[i] = Math.cos(angle(i / P)); SIN[i] = Math.sin(angle(i / P)); }
  // Smooth monthly totals into cumulative radii for every angle. Square root keeps small months visible.
  function shape(m) {
    const max = Math.max(1e-9, ...m.map((x) => x.reduce((a, b) => a + b, 0))), out = Array.from({ length: F + 1 }, () => new Float32Array(P + 1));
    for (let i = 0; i <= P; i++) {
      const pos = (i / P) * M - 0.5, a = Math.max(0, Math.min(M - 1, Math.floor(pos))), b = Math.max(0, Math.min(M - 1, Math.floor(pos) + 1));
      let k = Math.min(1, Math.max(0, pos - a)); k = k * k * (3 - 2 * k);
      const mix = ORDER.map((f) => m[a][f] * (1 - k) + m[b][f] * k), sum = mix.reduce((x, y) => x + y, 0), R = Math.sqrt(sum / max); let c = 0;
      mix.forEach((v, o) => { c += v; out[o + 1][i] = sum ? (R * c) / sum : 0; });
    }
    return out;
  }
  function draw(now) {
    raf = 0; if (!W || !to) return;
    const k = calm ? 1 : Math.min(1, (now - t0) / 700), e = 1 - Math.pow(1 - k, 3), rest = !from || k === 1, step = rest ? 1 : 4;
    const S = rest ? to : to.map((b, f) => b.map((v, i) => from[f][i] + (v - from[f][i]) * e));
    if (rest) from = null;
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, W);
    const C = W / 2, r0 = W * 0.2, span = W * 0.235, big = W > 520, edge = r0 + span, hair = css("--hair"), rule = css("--rule"), soft = css("--soft");
    const ray = (u, r1, r2) => { const c = Math.cos(angle(u)), s = Math.sin(angle(u)); cx.moveTo(C + c * r1, C + s * r1); cx.lineTo(C + c * r2, C + s * r2); };
    const ring = (r) => { cx.moveTo(C + Math.cos(angle(0)) * r, C + Math.sin(angle(0)) * r); cx.arc(C, C, r, angle(0), angle(1)); };
    cx.lineWidth = 0.75; cx.strokeStyle = hair; cx.beginPath(); ring(r0); ring(edge); for (let i = 0; i <= M; i++) ray(i / M, r0, edge); cx.stroke();
    // Each ink is laid down as braided strands. A strand is pairs of waves running against each other, as on an engraving lathe.
    const uv = dark(); cx.lineWidth = big ? 0.5 : 0.45;
    ORDER.forEach((f, o) => {
      const lo = S[o], hi = S[o + 1]; let thick = 0; for (let i = 0; i <= P; i += 8) thick = Math.max(thick, hi[i] - lo[i]);
      thick *= span; if (thick < 0.4) return;
      const strands = Math.max(1, Math.min(4, Math.round(thick / (W * 0.045)))), pairs = thick < 6 ? 1 : big ? 4 : 3, waves = 72;
      cx.strokeStyle = inks[f]; cx.beginPath();
      for (let s = 0; s < strands; s++) for (let p = 0; p < pairs; p++) for (const way of [1, -1]) {
        const ph = (p / pairs) * Math.PI + (s % 2) * (Math.PI / 2);
        for (let i = 0, down = false; i <= P; i += step) {
          if (hi[i] - lo[i] < 0.002) { down = false; continue; } // nothing spent: lift the pen
          const w = (hi[i] - lo[i]) / strands, mid = lo[i] + w * (s + 0.5);
          const r = r0 + span * (mid + w * 0.5 * Math.sin((waves * i * Math.PI * 2) / P * way + ph)), x = C + COS[i] * r, y = C + SIN[i] * r;
          down ? cx.lineTo(x, y) : cx.moveTo(x, y); down = true;
        }
      }
      if (uv && rest) { cx.shadowColor = inks[f]; cx.shadowBlur = 5 * dpr; }
      cx.globalAlpha = D.families[f].open ? 0.5 : 0.78; cx.stroke(); cx.globalAlpha = 1; cx.shadowBlur = 0;
    });
    // Time runs clockwise. Every month has a tick, every quarter a longer one.
    cx.strokeStyle = rule; cx.lineWidth = 1; cx.beginPath(); for (let i = 0; i <= M; i++) ray(i / M, edge + 3, edge + (i % 3 ? 6 : 10)); cx.stroke();
    cx.fillStyle = soft; cx.textAlign = "center"; cx.textBaseline = "middle"; cx.font = `500 ${big ? 12.5 : 11}px "Hanken Grotesk"`;
    for (let i = 3; i < M; i += 3) { const r = edge + (big ? 22 : 17), t = angle(i / M); cx.fillText(i === 12 ? "2026" : MONTH[i % 12], C + Math.cos(t) * r, C + Math.sin(t) * r); }
    // In the opening: how much money the outer ring stands for.
    const peak = shown.peak >= 1e6 ? "$" + sig(shown.peak / 1e6, 2) + "M" : "$" + (shown.peak >= 1000 ? (sig(shown.peak, 2) / 1000).toLocaleString("en-US") + "K" : Math.round(shown.peak)); cx.font = `600 ${big ? 12.5 : 11}px "Hanken Grotesk"`; cx.fillText(peak, C, C - edge - (big ? 10 : 8)); cx.fillText("$0", C, C - r0 - (big ? 8 : 6)); cx.font = `500 ${big ? 12.5 : 11}px "Hanken Grotesk"`; cx.fillText("a month", C, C - edge + (big ? 6 : 5));
    cx.strokeStyle = rule; cx.beginPath(); cx.moveTo(C, C - edge + (big ? 18 : 15)); cx.lineTo(C, C - r0 - (big ? 19 : 15)); cx.stroke();
    if (!rest) raf = requestAnimationFrame(draw);
  }
  const kick = () => { raf ||= requestAnimationFrame(draw); };
  function show(d) {
    if (shown === d) return;
    d.peak ??= Math.max(...d.m.map((x) => x.reduce((a, b) => a + b, 0)));
    shown = d; from = to; to = shape(d.m); t0 = performance.now(); kick();
    $("#v-name").textContent = d.r; $("#v-usd").textContent = usd(d.u); $("#v-tok").textContent = tok(d.t * 1e6) + " tokens";
  }
  const paint = () => { inks = D.families.map((_, f) => css("--ink" + f)); kick(); };
  new ResizeObserver(() => { W = cv.clientWidth; dpr = Math.min(2, devicePixelRatio); cv.width = cv.height = W * dpr; kick(); }).observe(cv);
  document.fonts.ready.then(kick);
  return { show, paint };
})();

/* ---------- The ranking ---------- */
const list = $("#rows"), nodes = new Map(); let sort = "cost", limit = 50, open = null, filter = "";
const order = { cost: (a, b) => a.n - b.n, stars: (a, b) => b.st - a.st, share: (a, b) => b.a / b.c - a.a / a.c };
const maxU = Math.max(1, ...rows.map((r) => r.u));
function bar(f, u, scale) {
  const w = el("span", { className: "ink" }), T = f.reduce((a, b) => a + b, 0) || 1; w.style.width = Math.max(1.2, scale * 100) + "%";
  f.forEach((x, i) => { if (x / T > 0.004) { const s = el("i"); s.style.cssText = `flex-grow:${x / T};--c:${ink(i)}`; s.className = scale * (x / T) < 0.08 ? "" : hatch(i); w.append(s); } });
  return w;
}
function node(r) {
  let n = nodes.get(r.r); if (n) return n;
  const [own, name] = r.r.split("/");
  const b = el("button", { type: "button", className: "row" },
    el("span", { className: "rank" }), el("span", { className: "repo" }, el("small", { textContent: own + "/" }), el("wbr"), el("b", { textContent: name })),
    el("span", { className: "spend" }, bar(r.f, r.u, Math.sqrt(r.u / maxU))),
    el("span", { className: "cost", textContent: usd(r.u) }), el("span", { className: "tok", textContent: tok(r.t * 1e6) }),
    el("span", { className: "share", textContent: pct(r.a / r.c) }), el("span", { className: r.s ? "srank" : "srank off", textContent: r.s ? num(r.s) : "Not in top " + num(D.totals.top) }));
  b.setAttribute("aria-expanded", "false");
  b.onclick = () => toggle(r);
  b.onpointerenter = (e) => { if (e.pointerType === "mouse") rosette.show(r); }; b.onfocus = () => rosette.show(r);
  n = el("li", {}, b); nodes.set(r.r, n); return n;
}
function render(move) {
  list.dataset.sort = sort;
  const q = filter.toLowerCase(), vis = rows.filter((r) => !q || r.r.toLowerCase().includes(q)).sort(order[sort]), was = new Map();
  if (move && !calm) for (const n of list.children) was.set(n, n.getBoundingClientRect().top);
  const show = vis.slice(0, limit);
  list.replaceChildren(...show.map(node));
  show.forEach((r) => { node(r).querySelector(".rank").textContent = q ? (sort === "stars" ? r.s ?? "" : r.n) : vis.indexOf(r) + 1; });
  $("#more").hidden = vis.length <= limit;
  if (move && !calm) for (const n of list.children) {
    const y = n.getBoundingClientRect().top; if (y > innerHeight * 1.5) break;
    const d = was.has(n) ? was.get(n) - y : 60; if (Math.abs(d) > 1) n.animate([{ transform: `translateY(${Math.max(-1400, Math.min(1400, d))}px)`, opacity: was.has(n) ? 1 : 0 }, { transform: "none", opacity: 1 }], { duration: 750, easing: "cubic-bezier(.2,.8,.2,1)" });
  }
  return vis;
}
async function toggle(r, force) {
  const n = node(r), b = n.firstChild;
  if (open && open !== r) { const o = node(open); o.firstChild.setAttribute("aria-expanded", "false"); o.querySelector(".open")?.remove(); }
  if (n.querySelector(".open") && !force) { n.querySelector(".open").remove(); b.setAttribute("aria-expanded", "false"); open = null; address(); return; }
  open = r; address(r.r); b.setAttribute("aria-expanded", "true"); rosette.show(r);
  const box = el("div", { className: "open" }, el("p", { className: "wait", textContent: "Reading the ledger" })); n.append(box);
  try { r.d ??= await fetch("/api/repo/" + r.r).then((x) => { if (!x.ok) throw 0; return x.json(); }); box.replaceChildren(...detail(r, r.d)); }
  catch { box.replaceChildren(el("p", { textContent: "This repo's detail did not load. Close the row and open it again." })); }
}
function detail(r, d) {
  const gh = "https://github.com/" + d.repo, last = d.months.map((m) => m.reduce((a, b) => a + b, 0)), top = Math.max(...last, 1e-9);
  const chart = el("div", { className: "months", role: "img", ariaLabel: `Spend by month, highest ${usd(top)}` },
    ...d.months.map((m, i) => { const c = el("span", { title: `${MONTH[i % 12]} ${2025 + (i > 11)}: ${usd(last[i])}` }), s = el("i"); s.style.height = (last[i] / top) * 100 + "%"; m.forEach((x, f) => { if (x) { const k = el("u"); k.style.cssText = `flex-grow:${x / last[i]};--c:${ink(f)}`; k.className = hatch(f); s.append(k); } }); c.append(s); return c; }));
  const tbl = (cap, head, body) => el("table", {}, el("caption", { textContent: cap }), el("thead", {}, el("tr", {}, ...head.map((h, i) => el("th", { textContent: h, scope: "col", className: i ? "r" : "" })))), el("tbody", {}, ...body));
  return [
    share(d),
    d.usd > 0 ? el("dl", { className: "split" },
      el("div", {}, el("dt", { textContent: "Marked by an agent" }), el("dd", {}, el("b", { textContent: usd(d.marked) }), el("small", { textContent: `${num(d.signed)} commits` }))),
      el("div", {}, el("dt", { }, swatch(F - 1), "Likely agent work, no mark"), el("dd", {}, el("b", { textContent: d.likely ? usd(d.likely.usd) : d.checked ? "None found" : "Not checked yet" }), d.likely ? el("small", { textContent: `${d.likely.share > 0.985 ? "nearly all" : "about " + pct(d.likely.share)} of ${num(d.likely.of)} unmarked commits` }) : null))) : null,
    d.usd > 0 ? el("div", { className: "parts", role: "img", ariaLabel: `${pct(d.marked / d.usd)} marked, the rest likely` }, ...d.fam.map((x, i) => { if (!x) return null; const k = el("i"); k.style.cssText = `flex-grow:${x / d.usd};--c:${ink(i)}`; k.className = hatch(i); return k; }).filter(Boolean)) : null,
    el("p", { className: "sum" }, `The total is probably between ${usd(d.low)} and ${usd(d.high)}. `,
      d.likely ? `The unmarked part is an estimate for the whole repo, from a sample of its commits. It does not say who wrote any one of them. ` : d.checked ? "" : "Its unmarked commits could not be checked, so only the marked ones are counted. ",
      d.shared ? `${num(d.shared.commits)} commits came from ${d.shared.source} and count there. ` : "",
      d.branchOnly ? `${num(d.branchOnly)} of the marked commits are known only by a branch name. ` : "",
      !d.signed ? "" : d.guessed > 0.02 * d.marked ? `${d.guessed > 0.99 * d.marked ? `All of the marked ${usd(d.marked)}` : `${usd(d.guessed)} of the marked ${usd(d.marked)}`} rests on our assumption about which model the tool ran. ` : "Nearly every marked commit names its model. ",
      d.perPr.count > 5 ? `A typical pull request with agent work cost ${usd(d.perPr.median)}. ` : "", el("a", { href: gh, target: "_blank", rel: "noopener", textContent: "Open on GitHub" })),
    el("div", { className: "two" },
      el("div", {}, el("h3", { textContent: "Spend by month" }), chart, el("div", { className: "ends" }, el("span", { textContent: "January 2025" }), el("span", { textContent: `${usd(top)} at the highest` }), el("span", { textContent: "Now" }))),
      tbl("Spend by model", ["Model", "Commits", "Cost"], d.models.slice(0, 7).map((m) => el("tr", {}, el("td", { textContent: pretty(m.name) }), el("td", { className: "r", textContent: num(m.commits) }), el("td", { className: "r", textContent: usd(m.usd) }))))),
    tbl("Most expensive changes", ["Change", "Lines", "Tokens", "Cost"], d.prs.map((p) => el("tr", {}, el("td", {}, el("a", { href: p.pr ? `${gh}/pull/${p.pr}` : `${gh}/commit/${p.sha}`, target: "_blank", rel: "noopener", textContent: (p.pr ? `#${p.pr} ` : "") + p.title })), el("td", { className: "r", textContent: num(p.lines) }), el("td", { className: "r", textContent: tok(p.tokens) }), el("td", { className: "r", textContent: usd(p.usd) })))),
  ];
}
const WORD = { gpt: "GPT", glm: "GLM", deepseek: "DeepSeek", minimax: "MiniMax" };
const pretty = (m) => (m.includes(",") ? m : m.split("-").map((w) => WORD[w] ?? (/^[vkm]?\d/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(" "));

$("#sort").onchange = (e) => { sort = e.target.value; render(true); };
$("#more").onclick = () => { limit += 50; render(); };
$("#key").append(...[...new Set(D.families.map((f) => f.maker))].map((maker) => {
  const mine = D.families.map((f, i) => ({ ...f, i, usd: D.totals.fam[i] })).filter((f) => f.maker === maker);
  return el("li", { className: mine.length > 1 ? "" : "one" }, el("b", { textContent: maker }), el("span", { className: "r", textContent: usd(mine.reduce((a, f) => a + f.usd, 0)) }),
    el("span", { className: "of" }, ...mine.map((f) => { const s = el("i"); s.style.setProperty("--c", ink(f.i)); s.className = hatch(f.i); return el("span", {}, s, f.name + (mine.length > 1 ? " " + usd(f.usd) : "")); })));
}));
list.onpointerleave = () => rosette.show(open ?? all);

/* ---------- Find or scan ---------- */
const q = $("#q"), status = $("#status"), say = (t) => (status.textContent = t);
const parse = (s) => s.trim().match(/^(?:https?:\/\/)?(?:www\.)?(?:github\.com\/)?([A-Za-z0-9][\w.-]*)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/)?.slice(1, 3).join("/");
q.oninput = () => { const p = q.value.includes("github.com") ? parse(q.value) : null; filter = (p ?? q.value).trim(); limit = 50; $("#clear").hidden = !filter; const v = render(); rosette.show(v.length === 1 ? v[0] : open ?? all); say(!filter ? "" : v.length ? `${num(v.length)} in the ranking` : parse(filter) ? "Not in the ranking yet. Press Scan to add it." : "Nothing in the ranking matches. Type owner/repo to scan a new one."); };
$("#clear").onclick = () => { q.value = ""; result.hidden = true; q.oninput(); address(); q.focus(); };
$("#find").onsubmit = async (e) => {
  e.preventDefault(); const repo = parse(q.value); result.hidden = true;
  if (!repo) return say("Type a repo as owner/repo, or paste its GitHub link.");
  const have = rows.find((r) => r.r.toLowerCase() === repo.toLowerCase()); if (have) return land(have);
  $("#go").disabled = true;
  try {
    let j = await fetch("/api/scan/" + repo, { method: "POST" }).then((r) => r.json());
    const t0 = Date.now();
    while (!["done", "failed"].includes(j.state) && !j.error) {
      const secs = Math.round((Date.now() - t0) / 1000), long = secs > 20 ? `, ${secs} seconds so far. A big repo can take a few minutes` : "";
      say({ waiting: j.ahead > 1 ? `Waiting, ${j.ahead - 1} ahead of you` : "Waiting to start", copying: "Copying the history since January 2025", reading: `Reading ${num(j.commits ?? 0)} commits`, pricing: "Pricing" }[j.state] + long);
      await new Promise((r) => setTimeout(r, 1200)); j = await fetch("/api/scan/" + repo).then((r) => r.json());
    }
    if (j.error) return say(j.error);
    const d = await fetch("/api/repo/" + (j.repo ?? repo)).then((r) => r.json());
    if (j.checking) settle(repo, d);
    if (!d.usd) { filter = ""; render(); address(d.repo); say(`${d.repo}: no commit since January 2025 carries an agent's mark, and the rest don't look like agent work either. Nothing to price. ${num(d.commits)} commits read.`); $("#clear").hidden = false; result.replaceChildren(share(d)); result.hidden = false; return; }
    const r = toRow(d);
    rows.forEach((x) => { if (x.n >= r.n) x.n++; }); rows.push(r); land(r);
  } catch { say("The connection dropped. Press Scan to pick it up again."); } finally { $("#go").disabled = false; }
};
// The first figure is quick. Branch names take a few seconds more and can raise it, so bring in the new figure when they do.
async function settle(asked, d) {
  for (let i = 0; i < 100; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    const j = await fetch("/api/scan/" + asked).then((r) => r.json()).catch(() => null); if (!j || j.checking) continue;
    const n = await fetch("/api/repo/" + d.repo).then((r) => r.json()).catch(() => null); if (!n?.usd || Math.abs(n.usd - d.usd) < 0.01) return;
    const i = rows.findIndex((r) => r.r === d.repo); if (i >= 0) { const was = rows[i].n; rows.splice(i, 1); rows.forEach((x) => { if (x.n > was) x.n--; }); nodes.delete(d.repo); if (open?.r === d.repo) open = null; }
    const r = toRow(n); rows.forEach((x) => { if (x.n >= r.n) x.n++; }); rows.push(r); result.hidden = true;
    if (filter.toLowerCase() === d.repo.toLowerCase() || !filter) { land(r); say(`Its pull requests show more agent work. ${n.repo} is now about ${usd(n.usd)}, number ${num(n.rank)} by cost.`); } else render();
    return;
  }
}
const toRow = (d) => ({ r: d.repo, n: d.rank, s: d.starRank, st: d.stars, u: d.usd, t: d.tokens / 1e6, c: d.commits, a: d.signed, f: d.fam, m: d.months, l: d.lang, d });
function land(r) {
  address(r.r); filter = r.r; q.value = r.r; $("#clear").hidden = false; render(); say(`${r.r} is number ${num(r.n)} by cost: about ${usd(r.u)}, ${tok(r.t * 1e6)} tokens.`);
  if (open !== r) toggle(r, true); node(r).scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
}

/* ---------- Method ---------- */
const T = D.totals, K = D.model, cv = (k, l) => Math.exp(k.a + k.b * Math.log(Math.max(1, l)));
$("#lede").textContent = `AI agents leave their mark on the commits they write. We read ${num(T.commits)} commits made since January 2025 in GitHub's ${num(T.top)} most starred repos, found ${num(T.signed)} with an agent's mark, and estimated what each one cost. Most agent work carries no mark, so we also estimate how much of the rest agents likely wrote.`;
$("#steps").append(...[
  ["Find the marks", `Claude Code, Codex, Copilot, Cursor, Devin and others leave a mark in the commit: a co-author line, a footer, a bot account, or the branch name of its pull request, which we read from GitHub. Review bots, dependency bots and people who happen to be called Claude are left out. Each change is counted once.`],
  ["Estimate the unmarked work", `Many agents leave no mark. From each repo we read up to 100 random unmarked commits, ${num(D.unmarked.sampled)} in all. A classifier that learned from ${num(D.unmarked.known)} commits of known origin scores how much each looks like an agent's work. We correct for its mistakes, using that repo's own older commits. The result is a share for the whole repo, never a verdict on one commit. A repo you paste in gets a quicker version of the same check, which tends to come out a little lower. It adds ${usd(T.usd - T.marked)} to the ${usd(T.marked)} that carries a mark.`],
  ["Find the model", `${pct(T.named / T.signed)} of the marked commits name the exact model. For the rest we use the mix of models the same tool named that quarter, or its usual default when too few did. A commit marked only Codex counts as OpenAI and one marked only Claude Code as Anthropic, and one marked only Gemini CLI or Jules as Google. Copilot, Cursor and Devin run several makers' models, so theirs stays unknown. Reasoning effort is stated on only ${num(T.effort)} commits, so we cannot price it.`],
  ["Compare with real sessions", `${num(K.commit.rows)} commits and ${num(K.squash.rows)} pull requests in ${K.sources} public repos publish the tokens they used. From them we take the average for a change of each size, and more commits in a pull request cost more. Lockfiles, vendored and generated files do not count. Big codebases take more reading: the same change cost ${K.size.large.toFixed(2)} times the average in codebases of ${num(K.size.split)} files or more, and ${K.size.small.toFixed(2)} times in smaller ones. We adjust for that.`],
  ["Price it", `About ${Math.round(K.mix.claude[2] * 100)} in 100 tokens are the agent rereading its own context at the cheap cached rate. Each kind of token is priced at the model's public list price today.`],
].map(([h, p], i) => el("div", {}, el("h3", { textContent: `${i + 1}. ${h}` }), el("p", { textContent: p }))));
$("#limits-l").append(...[
  ["Who wrote the unmarked work", `This is the least certain part. On repos it had never seen, the classifier found 84 to 91 percent of agent commits. It also flags some people's work, most often large, tidy changes. We measured that on commits from early 2025, when hardly anyone used coding agents, and took it off. As a check, it finds almost nothing until autumn 2025, and nothing in Linux, curl, or in Zig and Servo, which ban AI-written code. If people were wrongly flagged three times as often as we think, the unmarked total would be ${usd(D.unmarked.sens["3"])}. A repo with no mark at all gets a figure only when its whole range is above zero.`],
  ["Work without a mark", `Some repos stamp every commit an agent helped write, whatever the agent's own settings. Of ${num(K.catch.all.commits)} such commits, only ${pct(K.catch.all.caught / K.catch.all.commits)} carried a mark we can read: ${pct(K.catch.claude.caught / K.catch.claude.commits)} of Claude Code's and ${pct(K.catch.codex.caught / K.catch.codex.commits)} of Codex's. Codex rarely signs a commit, and often only the branch name of its pull request shows it, so OpenAI's share is undercounted most. We don't know whose models did the unmarked work, so it stands apart from every maker.`],
  ["Work that never landed", "Abandoned branches, failed attempts, reviews and planning cost tokens too. Only changes that reached the main branch are here."],
  ["What was really paid", "These are public list prices. Actual plans and payments are private, and a flat subscription can cost far less per token."],
  ["Precision", `This is an estimate, and neighbours in the ranking could easily swap places. We tested it on repos it had never seen. By their commits, ${K.commit.within2x} of ${K.commit.within2xOf} came within two times of the recorded tokens, and eight in ten fell between ${K.commit.lo.toFixed(1)} and ${K.commit.hi.toFixed(1)} times our figure. By their pull requests, ${K.merge.within2x} of ${K.merge.within2xOf} came within two times. A single commit can be much further off.`],
  ["Checked against real spending", "The owner of one private repo, built almost entirely by coding agents, shared six weeks of its token records: about $55,000 at list prices. Counting every commit its agents made, we came to $30,500: a little over half the real figure, and inside our usual range. That tests the cost of a change, not the search for unmarked work, which we could not run on private code. The rest went on how hard its agents worked on each change, with reviews, retries and second opinions, and the records also miss one of its agents. A repo worked this heavily sits at the high end of the gap, so the figures here are more likely low than high."],
].flatMap(([h, p]) => [el("dt", { textContent: h }), el("dd", { textContent: p })]));
const when = new Date(D.updated).toLocaleString("en-US", { timeZone: "America/Los_Angeles", dateStyle: "long", timeStyle: "short" });
$("#foot").textContent = `Last scan ${when} PT. Prices read from the Anthropic, OpenAI and Google pricing pages on December 21, 2026.`;

const PRICE = { "Claude Opus 5.5": [4, 5, 0.2, 20], "Claude Fable 5.2": [8, 10, 0.2, 40], "Claude Sonnet 5.5": [2, 2.5, 0.1, 10], "GPT 6.3 Astra": [8, 10, 0.4, 40], "GPT 6.2 Sol": [2, 2.5, 0.1, 10], "Gemini 4 Carbon": [4, 4, 0.2, 20] };
const mod = $("#mod"), ln = $("#lines"); mod.append(...Object.keys(PRICE).map((x) => el("option", { textContent: x })));
const L = () => Math.round(Math.pow(10, (ln.value / 100) * 3.9));
function attempt() {
  const l = L(), t = cv(K.squash, l), mix = mod.value.startsWith("Claude") ? K.mix.claude : K.mix.codex, c = (t * PRICE[mod.value].reduce((a, p, i) => a + p * mix[i], 0)) / 1e6;
  $("#lines-v").textContent = num(l); $("#try-out").replaceChildren("A pull request of ", el("b", { textContent: `${num(l)} ${l === 1 ? "line" : "lines"}` }), " takes about ", el("b", { textContent: tok(t) + " tokens" }), " and costs about ", el("b", { textContent: usd(c) }), "."); scatter();
}
ln.oninput = mod.onchange = attempt;
function scatter() {
  const c = $("#scatter"), w = c.clientWidth, h = c.clientHeight, r = Math.min(2, devicePixelRatio), g = c.getContext("2d"); if (!w) return;
  c.width = w * r; c.height = h * r; g.scale(r, r);
  const pad = [8, 8, 34, 52], X = (l) => pad[3] + (Math.log10(l) / 4) * (w - pad[3] - pad[1]), Y = (t) => pad[0] + (1 - (Math.log10(t) - 4.5) / 4.5) * (h - pad[0] - pad[2]);
  g.font = '500 12px "Hanken Grotesk"'; g.fillStyle = css("--soft"); g.strokeStyle = css("--hair"); g.lineWidth = 1; g.beginPath();
  g.textAlign = "right"; g.textBaseline = "middle"; for (const [t, s] of [[1e5, "100K"], [1e6, "1M"], [1e7, "10M"], [1e8, "100M"], [1e9, "1B"]]) { g.moveTo(pad[3], Y(t)); g.lineTo(w - pad[1], Y(t)); g.fillText(s, pad[3] - 8, Y(t) + (t === 1e9 ? 5 : 0)); }
  g.textBaseline = "top"; g.textAlign = "center"; for (const l of [1, 10, 100, 1000, 10000]) g.fillText(num(l), Math.min(w - 20, X(l)), h - 26); g.stroke();
  for (const [l, t, k] of K.points) { g.fillStyle = css(k ? "--ink0" : "--ink4"); g.globalAlpha = 0.5; g.beginPath(); g.arc(X(Math.min(l, 1e4)), Y(Math.max(4e4, Math.min(t, 1e9))), 2.4, 0, 7); g.fill(); } g.globalAlpha = 1;
  for (const [k, i] of [[K.commit, 4], [K.squash, 0]]) { g.strokeStyle = css("--ink" + i); g.lineWidth = 2.5; g.beginPath(); g.moveTo(X(1), Y(cv(k, 1))); g.lineTo(X(8000), Y(cv(k, 8000))); g.stroke(); }
  g.fillStyle = css("--serial"); g.beginPath(); g.arc(X(L()), Y(cv(K.squash, L())), 7, 0, 7); g.fill();
}
$("#cal-cap").append("Recorded agent work, lines changed against tokens used. ", Object.assign(el("span", { className: "dot", textContent: "Single commits" }), { style: "--c:var(--ink4)" }), " ", Object.assign(el("span", { className: "dot", textContent: "Whole pull requests" }), { style: "--c:var(--ink0)" }), ". The lines are the averages we use, which sit above the middle of the dots because a few long sessions use most of the tokens.");
new ResizeObserver(scatter).observe($("#scatter")); document.fonts.ready.then(scatter);

/* ---------- Light ---------- */
const uv = $("#uv");
const lit = () => { uv.setAttribute("aria-pressed", dark()); uv.textContent = dark() ? "Daylight" : "Ultraviolet"; rosette.paint(); scatter(); };
uv.onclick = () => { root.dataset.light = dark() ? "day" : "uv"; try { localStorage.setItem("light", root.dataset.light); } catch {} lit(); };
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", lit);

render(); rosette.show(all); lit(); attempt();

/* ---------- Share ---------- */
// The live site gives every repo its own address and card. The offline copy has neither, so it shows the words only.
const LIVE = typeof DETAILS === "undefined", result = $("#result");
function address(repo) { if (!LIVE) return; try { history.replaceState(null, "", repo ? "/" + repo : "/"); } catch {} }
const enc = encodeURIComponent;
// Posts use round figures: $326K reads faster than $326,000.
const short = (x) => (x >= 1e6 ? "$" + sig(x / 1e6) + "M" : x >= 1e4 ? "$" + sig(x / 1e3) + "K" : usd(x));
function lines(d) {
  const usd = short, rk = d.rank ? `#${num(d.rank)} of ${num(Math.max(D.totals.repos, d.rank))}` : "", site = D.site;
  if (!d.usd) return [
    `${d.repo}: $0 in AI coding tokens. Not one commit since January 2025 carries an agent's mark. Still free-to-play.`,
    `Handwritten, as far as the commits say: ${d.repo} has no AI agent's mark since 2025. What did yours cost?`,
  ];
  return [
    `${d.repo} has run up an estimated ${usd(d.usd)} in AI coding tokens since January 2025. That's ${rk} on ${site}. What did yours cost?`,
    `Stars are free. Tokens are not. ${d.repo}: an estimated ${usd(d.usd)} in AI coding tokens since 2025, ${rk} on ${site}.`,
    `The AI agents' bill for ${d.repo}: about ${usd(d.usd)} since January 2025. Nobody asked them to sign for it.`,
    `${d.repo}'s repo bankroll since 2025: an estimated ${usd(d.usd)} in AI coding tokens, ${rk}. What's yours?`,
  ];
}
function share(d) {
  const url = location.origin + "/" + d.repo, card = `/card/${d.repo}.png?v=${Math.round(d.usd)}-${d.rank}`, options = lines(d), file = d.repo.replace("/", "-") + "-ai-cost.png";
  let pick = 0;
  const text = el("textarea", { className: "post", rows: 4, value: options[0], ariaLabel: "What to post" });
  const fitText = () => { text.style.height = "auto"; text.style.height = text.scrollHeight + 2 + "px"; }; // for browsers without field-sizing
  text.oninput = fitText; requestAnimationFrame(fitText);
  const t = () => text.value.trim(), both = () => `${t()} ${url}`;
  const go = (label, href, cls = "btn") => LIVE ? el("a", { className: cls, href: href(), target: "_blank", rel: "noopener", textContent: label, onclick: (e) => { e.currentTarget.href = href(); } }) : el("span", { className: cls, textContent: label });
  const copied = (b, words) => { const was = b.textContent; b.textContent = words; setTimeout(() => (b.textContent = was), 1600); };
  const copy = (b, what) => navigator.clipboard?.writeText(what).then(() => copied(b, "Copied"), () => copied(b, "Select it and copy"));
  const other = el("button", { type: "button", className: "link", textContent: "Try another line" });
  other.onclick = () => { pick = (pick + 1) % options.length; text.value = options[pick]; fitText(); };
  const nets = el("div", { className: "nets" },
    go("Bluesky", () => `https://bsky.app/intent/compose?text=${enc(both())}`),
    go("LinkedIn", () => `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}`),
    go("Threads", () => `https://www.threads.net/intent/post?text=${enc(both())}`),
    go("Reddit", () => `https://www.reddit.com/submit?url=${enc(url)}&title=${enc(t())}`),
    go("Hacker News", () => `https://news.ycombinator.com/submitlink?u=${enc(url)}&t=${enc(t())}`));
  const keep = el("div", { className: "keep" });
  if (LIVE) {
    const c = el("button", { type: "button", className: "btn", textContent: "Copy post" }); c.onclick = () => copy(c, both());
    keep.append(c, el("a", { className: "btn", href: card, download: file, textContent: "Save card" }));
    if (navigator.share) {
      const n = el("button", { type: "button", className: "btn wide", textContent: "Share from this device" });
      n.onclick = async () => {
        try {
          const blob = await fetch(card).then((r) => r.blob()), f = new File([blob], file, { type: "image/png" });
          await navigator.share(navigator.canShare?.({ files: [f] }) ? { files: [f], text: both() } : { text: t(), url });
        } catch {}
      };
      keep.append(n);
    }
  }
  const md = `[![AI tokens](${location.origin}/badge/${d.repo}.svg)](${url})`, badge = el("div", { className: "badge" },
    el("h4", { textContent: "Put it in your README" }),
    LIVE ? el("img", { src: `/badge/${d.repo}.svg?v=${Math.round(d.usd)}`, alt: `AI tokens: ${usd(d.usd)}`, height: 20 }) : null,
    el("code", { textContent: md, tabIndex: 0 }));
  if (LIVE) { const b = el("button", { type: "button", className: "btn", textContent: "Copy the badge" }); b.onclick = () => copy(b, md); badge.append(b); }
  return el("section", { className: "sharebox", ariaLabel: "Share this repo's cost" },
    el("div", { className: "show" }, LIVE ? el("a", { className: "card", href: card, target: "_blank", rel: "noopener" }, el("img", { src: card, alt: `Share card: ${d.repo}, ${usd(d.usd)} in AI coding tokens`, width: 1200, height: 630, loading: "lazy" })) : null, badge),
    el("div", { className: "say" }, el("h3", { textContent: "Post it" }), text, other, go("Post on X", () => `https://x.com/intent/post?text=${enc(t())}&url=${enc(url)}`, "btn main"), nets, keep));
}

// Opening a repo's own address, such as /openclaw/openclaw, opens that repo, and scans it first if it is new.
{
  const m = LIVE && location.pathname.match(/^\/([A-Za-z0-9][\w.-]*)\/([\w.-]+?)\/?$/);
  if (m) { q.value = `${m[1]}/${decodeURIComponent(m[2])}`; $("#find").requestSubmit(); }
}
