import { THINGS, climb, compare, esc, height, inch, long, measureWith, num, says, short, sig, skyline, seed, wall } from "/stack.js";

const D = JSON.parse(document.getElementById("data").textContent), rows = D.rows, M = Math.max(1, ...rows.map((r) => r.m.length)); // M: months since January 2025
const $ = (s) => document.querySelector(s), root = document.documentElement, css = (v) => getComputedStyle(root).getPropertyValue(v).trim();
const dark = () => (root.dataset.theme ? root.dataset.theme === "night" : matchMedia("(prefers-color-scheme: dark)").matches), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const LIVE = typeof DETAILS === "undefined", ORIGIN = LIVE ? location.origin : "https://repobankroll.com"; // false in a snapshot, which has every repo's detail inside it and no server
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], monthOf = (i) => `${MONTH[i % 12]} ${2025 + Math.floor(i / 12)}`;
const el = (t, p = {}, ...kids) => { const n = Object.assign(document.createElement(t), p); n.append(...kids.filter((k) => k != null && k !== false)); return n; };
const usd = long, tok = (t) => (t >= 1e12 ? sig(t / 1e12) + "T" : t >= 1e9 ? sig(t / 1e9) + "B" : sig(t / 1e6, 2) + "M"), pct = (x) => (x > 0 && x < 0.01 ? "under 1%" : Math.round(x * 100) + "%");
const nameOf = (repo) => repo.split("/")[1] ?? repo, enc = encodeURIComponent;
const ruler = document.createElement("canvas").getContext("2d"); measureWith((w, z, t) => { ruler.font = `${w} ${z}px Archivo`; return ruler.measureText(t).width; });
const get = (repo) => rows.find((r) => r.r.toLowerCase() === repo.toLowerCase());
const load = async (repo) => (LIVE ? await fetch("/api/repo/" + repo).then((x) => { if (!x.ok) throw 0; return x.json(); }) : DETAILS[repo]);

/* ---------- The wall: one repo's pile, or everyone's ---------- */
const ALL = { all: true, repo: `GitHub's ${num(D.totals.top)} top repos`, usd: D.totals.usd };
let shown = ALL, going = null; // going: the scan the visitor is watching, if any
function frame() { // how big the wall is, and where things stand on it
  const box = $("#wall"), W = Math.round($("#art").parentElement.clientWidth), big = W >= 900; if (W < 200) return null;
  const H = big ? (LIVE ? Math.max(660, Math.min(820, innerHeight - 76)) : 780) : W < 560 ? (going && !going.over ? 370 : 480) : 600, small = W < 560, side = Math.max(48, (W - 1600) / 2), k = Math.min(1, W / 1200); // k: how much smaller everything is on a small laptop or a tablet on its side
  const o = big ? { W, H, x0: Math.max(640 * k, W / 2), x1: W - side - 54, room: H - 136, floor: 60, sw: 164 * k, lab: 17, edge: side - 8, air: [[-150, 26, 58, -22, 12], [-122, -46, 44, 16, -12], [128, -52, 50, 24, -14]] }
    : { W, H, x0: small ? 12 : 40, x1: W - (small ? 52 : 84), room: H - (small ? 78 : 110), floor: small ? 48 : 60, sw: small ? 88 : 140, lab: small ? 14 : 17, edge: small ? 12 : 32, air: [small ? [-74, -14, 30, -24, 12] : [-122, -8, 42, -22, 12]] };
  box.classList.toggle("big", big); box.style.setProperty("--inset", side + "px"); box.style.setProperty("--s", k); $(".hero").style.minHeight = big ? H + "px" : ""; return o;
}
const headline = (who, tall, cmp) => { $("#who").replaceChildren(...who); $("#tall").textContent = tall; $("#tall").style.setProperty("--k", Math.min(1, 6.2 / tall.length)); $("#tall").style.letterSpacing = tall.includes("44") ? "-.012em" : ""; /* two wide 4s run into each other */ const over = $("#tall").scrollWidth / $("#tall").clientWidth; if (over > 1) $("#tall").style.setProperty("--k", (Math.min(1, 6.2 / tall.length) / over) * .98); $("#cmp").textContent = cmp; }, ownerAnd = (repo) => { const [own, nm] = repo.split("/"); return [own + "/", el("wbr"), nm]; };
function stack(drop) {
  const o = frame(), u = shown.usd; if (!o) return; if (going) return draw();
  const name = shown.all ? "Their AI bill" : nameOf(shown.repo);
  $("#art").innerHTML = wall(u, name, shown.repo, { ...o, drop: drop && !calm });
  headline(shown.all ? [shown.repo] : ownerAnd(shown.repo), height(u), compare(u) + ".");
  $("#say").replaceChildren(...(u > 0 ? [el("b", { textContent: `About ${short(u)} in AI tokens` }), " "] : []), shown.all ? "Our estimate of what their AI agents used, in $1 bills. How tall is yours?" : u > 0 ? "Our estimate, stacked in $1 bills." : "No commit since January 2025 looks like an AI agent's work. Handwritten, as far as we can tell.");
  $("#fine").textContent = shown.all ? "At list prices, since January 2025. Heights are to scale; the width of the pile is not." : u <= 0 ? "The dashed outline is where a pile would stand. Heights are to scale." : `${shown.added && shown.rank > D.totals.repos ? "An estimate" : shown.added ? `That would be number ${num(shown.rank)} among GitHub's top ${num(D.totals.top)} repos` : `Number ${num(shown.rank)} of ${num(D.totals.repos)} repos`}, at list prices since January 2025. Heights are to scale; the width of the pile is not.`;
  $("#acts").hidden = shown.all; $("#acts").firstElementChild.textContent = u > 0 ? "Post this pile" : "Post this";
}
let seen = 0; new ResizeObserver(() => { const w = $("#art").parentElement.clientWidth; if (w !== seen) { seen = w; stack(!shown.drawn); shown.drawn = true; sky(); } }).observe($(".hero"));

/* ---------- The receipt ---------- */
const WORD = { gpt: "GPT", glm: "GLM", deepseek: "DeepSeek", minimax: "MiniMax" }, LIKELY = "Likely agent work, no mark";
const pretty = (m) => (m.includes(",") ? m : m.split("-").map((w) => WORD[w] ?? (/^[vkm]?\d/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(" ").replace(/(\d) (\d)/, "$1.$2"));
const line = (a, b, c = "") => el("div", { className: "r " + c }, el("span", { textContent: a }), el("span", { textContent: b }));
function slip(d) {
  const months = d.months.map((m) => (Array.isArray(m) ? m.reduce((a, b) => a + b, 0) : m)), top = Math.max(...months, 1e-9), best = months.indexOf(Math.max(...months)), rnd = seed(d.repo), sum = usd(d.usd);
  const named = d.models.filter((m) => m.name !== LIKELY), show = named.slice(0, 7), rest = named.slice(7).reduce((a, m) => a + m.usd, 0) + Math.max(0, (d.marked ?? 0) - named.reduce((a, m) => a + m.usd, 0));
  const total = el("p", { className: "sum" }, ...sum.split(/(\.)/).map((t) => (t === "." ? el("i", { className: "pt" }) : t))); total.style.setProperty("--n", sum.length); total.setAttribute("aria-label", sum);
  return el("div", { className: "slip" }, el("p", { className: "c big", textContent: D.site.toUpperCase() }), el("p", { className: "c", textContent: "AI tokens, itemized" }), el("hr"),
    el("p", { className: "c big" }, ...(d.all ? [d.repo] : [d.repo.split("/")[0] + "/", el("wbr"), nameOf(d.repo)])), el("p", { className: "c", textContent: "January 2025 to today" }), el("hr"),
    ...show.map((m) => line(d.all ? m.name : pretty(m.name), usd(m.usd))), rest > 0.005 * d.usd && line("Other models", usd(rest)), d.likely && line(LIKELY, usd(d.likely.usd)), d.usd <= 0 && line("AI agents", "$0"), el("hr"),
    line("Commits read", num(d.commits)), line("By agents", num(d.signed + (d.likely?.commits ?? 0))), d.usd > 0 && line("Tokens", tok(d.tokens)), d.usd > 0 && line("Biggest month", monthOf(best)),
    d.usd > 0 && el("div", { className: "hist", role: "img", ariaLabel: `Spend by month, highest ${usd(top)} in ${monthOf(best)}` }, ...months.map((x, i) => { const b = el("i", { title: `${monthOf(i)}: ${usd(x)}` }); b.style.height = (100 * x) / top + "%"; return b; })), d.usd > 0 && el("div", { className: "ends" }, el("span", { textContent: monthOf(0) }), el("span", { textContent: monthOf(months.length - 1) })), el("hr"),
    el("p", { className: "tl", textContent: "TOTAL" }), total, d.low != null && d.usd > 0 && el("p", { className: "c", textContent: `Probably between ${usd(d.low)} and ${usd(d.high)}` }),
    el("div", { className: "foot2" }, el("div", { className: "bars", ariaHidden: "true" }, ...Array.from({ length: 47 }, () => { const b = el("i"); b.style.flex = 1 + Math.floor(rnd() * 3.4); return b; })), d.usd <= 0 ? el("p", { className: "stamp" }, el("b", { textContent: "No" }), "charge") : d.rank && !(d.added && d.rank > D.totals.repos) ? el("p", { className: "stamp" }, el("b", { textContent: "No. " + num(d.rank) }), `of ${num(Math.max(D.totals.repos, d.rank))}`) : null),
    el("p", { className: "c thx", textContent: "Estimate at list prices. No refunds." }));
}
const everyone = () => { // the same receipt for all repos together, one line per maker
  const by = new Map(); D.families.forEach((f, i) => by.set(f.maker, (by.get(f.maker) ?? 0) + D.totals.fam[i])); const likely = by.get("No mark"); by.delete("No mark");
  return { ...ALL, months: Array.from({ length: M }, (_, i) => rows.reduce((a, r) => a + (r.m[i] ?? []).reduce((x, y) => x + y, 0), 0)), models: [...by].map(([name, usd]) => ({ name, usd })).sort((a, b) => b.usd - a.usd), marked: D.totals.marked, likely: { usd: likely, commits: D.totals.likely }, commits: D.totals.commits, signed: D.totals.signed, tokens: D.totals.tokens };
};
function details(d) {
  if (d.all) return [];
  const gh = "https://github.com/" + d.repo, r = (t) => el("td", { className: "r", textContent: t });
  return [
    el("p", { className: "sum-up" }, d.likely ? `${usd(d.marked)} of this is in ${num(d.signed)} commits an agent marked. The other ${usd(d.likely.usd)} is an estimate: ${d.likely.share > 0.985 ? "nearly all" : "about " + pct(d.likely.share)} of ${num(d.likely.of)} unmarked commits look like agent work, going by a sample. It does not say who wrote any one of them. ` : d.checked ? d.usd > 0 ? "We checked the unmarked commits too and found no likely agent work. " : "" : "Its unmarked commits could not be checked, so only the marked ones are counted. ",
      d.shared ? `${num(d.shared.commits)} commits came from ${d.shared.source} and count there. ` : "", d.branchOnly ? `${num(d.branchOnly)} of the marked commits are known only by a branch name. ` : "",
      !d.signed ? "" : d.guessed > 0.02 * d.marked ? `${d.guessed > 0.99 * d.marked ? `All of the marked ${usd(d.marked)}` : `${usd(d.guessed)} of the marked ${usd(d.marked)}`} rests on our assumption about which model the tool ran. ` : "Nearly every marked commit names its model. ",
      d.perPr.count > 5 ? `A typical pull request with agent work cost ${usd(d.perPr.median)}. ` : "", el("a", { href: gh, target: "_blank", rel: "noopener", textContent: "Open on GitHub" })),
    d.prs.length ? el("table", {}, el("caption", {}, "Most expensive changes, by our estimate", d.prs.some((p) => p.lines > 8000) ? el("small", { textContent: "Changes over 8,000 lines are priced as if they were 8,000, the largest our records cover well. That is why some share a price." }) : ""), el("thead", {}, el("tr", {}, ...["Change", "Lines", "Tokens", "Cost"].map((h, i) => el("th", { textContent: h, scope: "col", className: i ? "r" : "" })))), el("tbody", {}, ...d.prs.map((p) => el("tr", {}, el("td", {}, el("a", { href: p.pr ? `${gh}/pull/${p.pr}` : `${gh}/commit/${p.sha}`, target: "_blank", rel: "noopener", textContent: (p.pr ? `#${p.pr} ` : "") + p.title })), r(num(p.lines)), r(tok(p.tokens)), r(usd(p.usd)))))) : null,
  ].filter(Boolean);
}
function print(d) {
  $("#bill-h").textContent = d.all ? "The whole tab" : d.usd > 0 ? "The bill" : "Nothing to pay";
  const s = slip(d); if (calm) s.style.animation = "none"; $("#feed").replaceChildren(s); $("#share").replaceChildren(share(d)); $("#more-d").replaceChildren(...details(d));
}

/* ---------- Show a repo ---------- */
const address = (repo) => { if (LIVE) try { history.replaceState(null, "", repo ? "/" + repo : "/"); } catch {} };
const say = (t) => ($("#status").textContent = t), remark = (t) => ($("#note").textContent = t);
function show(d, quiet) {
  leave(); remark("");
  shown = d.all ? ALL : d; shown.drawn = true; stack(true); print(d); address(d.all ? "" : d.repo); if (!d.all) $("#q").value = d.repo;
  document.title = d.all ? `${D.site}: what your favorite repos cost in AI tokens` : `${d.repo}: ${short(d.usd)} in AI tokens | ${D.site}`;
  list.querySelectorAll("[aria-current]").forEach((x) => x.removeAttribute("aria-current")); nodes.get(d.repo)?.firstChild.setAttribute("aria-current", "true");
  if (!quiet) $("#wall").scrollIntoView({ behavior: calm ? "auto" : "smooth" });
}
async function open(repo) {
  say("Counting the bills");
  try { const r = get(repo); r.d ??= await load(r.r); show(r.d); say(""); } catch { say("That repo's bill did not load. Try it again."); }
}
$("#all").onclick = () => { $("#q").value = ""; say(""); show(everyone()); $("#q").focus({ preventScroll: true }); };
$("#another").onclick = () => { $("#wall").classList.remove("fresh"); $("#q").value = ""; $("#q").focus(); };

/* ---------- The skyline ---------- */
function sky() {
  const W = Math.round($("#sky-art").clientWidth), small = W < 700, n = small ? 4 : W < 1100 ? 6 : 9; if (W < 200) return;
  $("#sky-p").textContent = `The ${["", "", "", "", "four", "", "six", "", "", "nine"][n]} biggest repos, next to the real thing. Pick one to see its bill. Every figure is our estimate.`;
  $("#sky-art").innerHTML = skyline(rows.toSorted((a, b) => b.u - a.u).slice(0, n), ["the Statue of Liberty", ...(small ? [] : ["the Leaning Tower of Pisa"])], W, small);
}
$("#sky-art").onclick = (e) => { const g = e.target.closest("[data-r]"); if (g) open(g.dataset.r); };
$("#sky-art").onkeydown = (e) => { const g = e.target.closest("[data-r]"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); open(g.dataset.r); } };

/* ---------- The ranking ---------- */
const list = $("#rows"), nodes = new Map(); let sort = "cost", limit = 50, filter = "";
const order = { cost: (a, b) => a.n - b.n, stars: (a, b) => b.st - a.st, share: (a, b) => b.a / b.c - a.a / a.c }, share_ = (r) => pct(Math.min(1, r.a / r.c));
function node(r) {
  let n = nodes.get(r.r); if (n) return n;
  const [own, name] = r.r.split("/"), pile = el("i"); pile.style.width = Math.max(0.6, Math.sqrt(r.u / rows.reduce((a, x) => Math.max(a, x.u), 1)) * 100) + "%";
  const b = el("button", { type: "button", className: "row" }, el("span", { className: "rank" }), el("span", { className: "repo" }, el("small", { textContent: own + "/" }), el("wbr"), el("b", { textContent: name })), el("span", { className: "pile" }, pile),
    el("span", { className: "tall2", textContent: height(r.u) }), el("span", { className: "cost", textContent: usd(r.u) }), el("span", { className: "share", textContent: share_(r) }), el("span", { className: r.s ? "srank" : "srank off", textContent: r.s ? num(r.s) : "Added" }));
  b.onclick = () => open(r.r); n = el("li", {}, b); nodes.set(r.r, n); return n;
}
function render(move) {
  list.dataset.sort = sort; const q = filter.toLowerCase(), vis = rows.filter((r) => !q || r.r.toLowerCase().includes(q)).sort(order[sort]), was = new Map();
  if (move && !calm) for (const n of list.children) was.set(n, n.getBoundingClientRect().top);
  const top = vis.slice(0, limit); list.replaceChildren(...top.map(node));
  top.forEach((r, i) => { node(r).querySelector(".rank").textContent = q ? (sort === "stars" ? r.s ?? "" : r.n) : i + 1; });
  $("#more").hidden = vis.length <= limit; $("#none").hidden = vis.length > 0;
  if (move && !calm) for (const n of list.children) { const y = n.getBoundingClientRect().top; if (y > innerHeight * 1.5) break; const d = was.has(n) ? was.get(n) - y : 60; if (Math.abs(d) > 1) n.animate([{ transform: `translateY(${Math.max(-1400, Math.min(1400, d))}px)`, opacity: was.has(n) ? 1 : 0 }, { transform: "none", opacity: 1 }], { duration: 650, easing: "cubic-bezier(.2,.8,.2,1)" }); }
}
$("#sort").onchange = (e) => { sort = e.target.value; render(true); };
$("#f").oninput = (e) => { filter = e.target.value.trim().replace(/^.*github\.com\//i, "").replace(/\/+$/, ""); limit = 50; render(); };
$("#more").onclick = () => { limit += 50; render(); };

/* ---------- Find or scan ---------- */
$("#repos").append(...rows.map((r) => el("option", { value: r.r })));
const parse = (s) => s.trim().match(/^(?:https?:\/\/)?(?:www\.)?(?:github\.com\/)?([A-Za-z0-9][\w.-]*)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/)?.slice(1, 3).join("/");
const toRow = (d) => ({ r: d.repo, n: d.rank, s: d.starRank, st: d.stars, u: d.usd, t: d.tokens / 1e6, c: d.commits, a: d.signed + (d.likely?.commits ?? 0), f: d.fam, m: d.months, l: d.lang, d });
function place(d) { // show the visitor's own repo in the ranking, or move it if it was there. Only this page does: others never see it there
  const i = rows.findIndex((r) => r.r === d.repo); if (i >= 0) { const was = rows[i].n; rows.splice(i, 1); rows.forEach((x) => { if (x.n > was) x.n--; }); nodes.delete(d.repo); }
  if (d.usd > 0) { rows.forEach((x) => { if (x.n >= d.rank) x.n++; }); rows.push(toRow(d)); } render(); sky();
}
$("#q").onfocus = (e) => e.target.select();
$("#find").onsubmit = async (e) => {
  e.preventDefault(); const typed = $("#q").value.trim(), byName = rows.filter((r) => nameOf(r.r).toLowerCase() === typed.toLowerCase()), repo = parse(typed) ?? byName[0]?.r;
  if (!repo) return say("Type a repo as owner/repo, or paste its GitHub link.");
  if (get(repo)) return open(repo);
  if (!LIVE && DETAILS[repo]) { show(DETAILS[repo]); return say(""); }
  if (!LIVE) return say("This preview holds the top repos only. The live site scans any public repo.");
  $("#go").disabled = true;
  try {
    // One we know but that isn't in the list, such as a repo with a $0 bill. A pasted repo's old figure shows at once and is checked again.
    const known = await load(repo).catch(() => null);
    if (known) { show(known); say(""); if (known.added && (known.pending || Date.now() - new Date(known.scannedAt) > 864e5)) { if (known.pending) remark(UNREAD); scanOf(repo, true).then((j) => again(repo, known, j)).catch(() => {}); } return; }
    await watch(repo);
  } catch { say("We can't reach the site right now. Check your connection and try again."); } finally { $("#go").disabled = false; }
};

/* ---------- The wait: the visitor's repo takes over the wall, and its pile grows as we price it ---------- */
const scanOf = (repo, start) => fetch("/api/scan/" + repo, start ? { method: "POST" } : {}).then((r) => (r.status === 404 && !start ? scanOf(repo, true) : r.json())); /* a server that restarted has forgotten the scan, so it is asked for again */
const peek = (repo) => fetch("/api/scan/" + repo).then((r) => (r.status === 404 ? { gone: true } : r.json())); // only looks: it never starts a scan
const nap = (ms) => new Promise((r) => setTimeout(r, ms)), plural = (n, w) => `${num(n)} ${w}${n === 1 ? "" : "s"}`;
const about = (s) => (s <= 4 ? "A few seconds" : s <= 40 ? `About ${Math.max(5, Math.round(s / 5) * 5)} seconds` : s <= 70 ? "About a minute" : s <= 240 ? "One to four minutes" : "Several minutes");
let steps; { // built once and then only updated, so a button keeps its focus
  const li = () => el("li", {}, el("span"), el("span"), el("i")), link = el("button", { type: "button", className: "btn", textContent: "Copy link" }), off = el("button", { type: "button", className: "btn", textContent: "Try another repo" });
  link.onclick = () => navigator.clipboard?.writeText(`${ORIGIN}/${going.j.repo}`).then(() => "Copied", () => "Couldn't copy").then((t) => { link.textContent = t; setTimeout(() => (link.textContent = "Copy link"), 1600); });
  off.onclick = () => $("#all").click(); // the scan carries on, and its link still finds it
  steps = { list: el("ul", { className: "stages" }, li(), li(), li()), stay: el("p", { className: "say" }), acts: el("p", { className: "acts" }, link, off) }; $("#going").append(...Object.values(steps));
}
function leave() { if (going) cancelAnimationFrame(going.frame); going = null; $("#wall").classList.remove("going", "fresh"); $("#going").hidden = true; $("#find").hidden = $("#bill").hidden = false; $("#ask").textContent = "Paste any public GitHub repo"; $("#heard").textContent = ""; $("#who").parentElement.setAttribute("aria-live", "polite"); }
function start(me) {
  leave(); going = me; remark(""); say(""); $("#wall").classList.add("going"); $("#going").hidden = false; $("#find").hidden = $("#bill").hidden = $("#acts").hidden = true; $("#who").parentElement.setAttribute("aria-live", "off"); /* it changes many times a second; #heard says each stage once */
  $("#q").blur(); address(me.j.repo); $("#fine").textContent = "At list prices, since January 2025. Heights are to scale; the width of the pile is not."; $("#wall").scrollIntoView({ behavior: calm ? "auto" : "smooth" }); hear(me); stack();
}
// What the server last said, put into words. The money on screen runs a little behind it, so the pile glides instead of jumping.
function words() {
  const me = going, { j, usd: u } = me, n = j.commits, line = j.state === "waiting" && j.ahead > 0, long = (j.eta ?? 0) > 20 || Date.now() - me.t0 > 20e3, tall = height(u);
  if (me.over) {
    headline(ownerAnd(j.repo), j.why === "big" ? (n ? num(n) : "Too big") : "No bill", j.why === "big" ? (n ? "commits. That's more than we can read." : "for us to read.") : "This scan didn't finish."); $("#say").textContent = j.error; document.title = `${j.repo} | ${D.site}`; return;
  }
  headline(ownerAnd(j.repo), ...(line ? [`${j.ahead} ahead`, "You're in line."] : u > 0 ? [tall, "and climbing."] : n != null ? [num(n), `commit${n === 1 ? "" : "s"} to read.`] : j.state === "copying" ? ["Copying", "its history."] : ["Looking", "it up on GitHub."]));
  const lead = line ? about(j.wait) : u > 0 ? `About ${short(u)} so far` : j.eta != null ? about(j.eta) : ""; $("#say").replaceChildren(...(lead ? [el("b", { textContent: lead })] : []), line ? "Your scan starts by itself. This page's link keeps your place and the result." : "");
  const at = { waiting: 0, copying: 1, pricing: 2, checking: 3 }[j.state] ?? 3, set = (i, name, count, share) => { const li = steps.list.children[i]; li.className = at === i + 1 ? "now" : at > i + 1 ? "" : "later"; li.children[0].textContent = name; li.children[1].textContent = count; li.children[2].style.width = (at > i + 1 ? 100 : at === i + 1 ? Math.min(1, share || 0) * 100 : 0) + "%"; };
  set(0, at > 1 ? "History copied" : "Copying its history", n != null ? plural(n, "commit") : "", j.share);
  set(1, at < 3 ? "Pricing what agents signed" : j.signed ? "Signed commits priced" : "No commit signed by an agent", at === 2 ? `${num(j.priced)} of ${num(j.signed)}` : at > 2 && j.signed ? num(j.signed) : "", j.priced / j.signed);
  set(2, "Checking unsigned commits", "", j.share);
  steps.list.hidden = line; steps.stay.hidden = !(long && !line); steps.stay.textContent = `${u > 0 && j.eta > 40 ? about(j.eta) + " in all. " : ""}You can leave. The result will be at ${ORIGIN.replace(/^https?:\/\//, "")}/${j.repo}`; steps.acts.hidden = !(long || line);
  document.title = `${line ? `${j.ahead} ahead` : u > 0 ? `${document.hidden ? height(j.usd) : tall} so far` : n != null ? plural(n, "commit") : "Looking it up"}: ${nameOf(j.repo)} | ${D.site}`;
}
function hear(me) { const j = me.j, at = j.state + (j.ahead ?? ""); if (me.heard === at) return; me.heard = at; $("#heard").textContent = { waiting: j.ahead > 0 ? `You're in line, ${j.ahead} ahead` : `Looking up ${j.repo}`, copying: `Copying the history of ${j.repo}`, pricing: `Pricing ${plural(j.signed ?? 0, "commit")} signed by agents`, checking: "Checking unsigned commits" }[j.state] ?? ""; }
function draw() { // the words and the wall, then again on the next frames for as long as something moves
  const me = going, o = frame(); if (!me || !o) return; cancelAnimationFrame(me.frame); words();
  if (!(me.usd > 0) || me.over) { $("#art").innerHTML = wall(0, "", me.j.repo, { ...o, pending: nameOf(me.j.repo).length > 18 ? "This repo" : nameOf(me.j.repo) }); if (!(me.j.usd > 0) || me.over) return; }
  let last = performance.now(), drawn = 0;
  const step = (now) => {
    if (going !== me) return; const dt = Math.min(.4, (now - last) / 1000); if (now - drawn < 30) return void (me.frame = requestAnimationFrame(step)); last = drawn = now;
    const gap = me.j.usd - me.usd; me.usd = calm || gap < me.j.usd * .002 ? me.j.usd : me.usd + gap * (1 - Math.exp(-dt / .5));
    const c = climb(me.usd, nameOf(me.j.repo), me.j.repo, o, calm ? null : me.view, dt); me.view = c.view; $("#art").innerHTML = c.svg; words();
    if (me.usd !== me.j.usd || !c.still) me.frame = requestAnimationFrame(step);
  };
  me.frame = requestAnimationFrame(step);
}
let viaLink = false; // the page was opened from the repo's own link, so there is nothing else to keep on screen
async function watch(repo) {
  const back = shown, linked = viaLink, me = { j: { repo, state: "waiting" }, usd: 0, t0: Date.now() }; viaLink = false;
  let lost = 0; say("Looking it up on GitHub"); const slow = setTimeout(() => start(me), linked ? 0 : 700);
  let j = await scanOf(repo, true).finally(() => clearTimeout(slow));
  const refuse = (text) => { if (going === me || linked) show(back.all ? everyone() : back, true); $("#q").value = repo; say(text); $("#q").focus({ preventScroll: true }); $("#q").select(); };
  if (j.error && (!j.state || j.why === "missing")) return refuse(j.error);
  if (going !== me) start(me);
  for (;;) {
    me.j = { ...me.j, ...j }; if (me.j.state !== "waiting") delete me.j.ahead; hear(me);
    if (j.error || j.state === "done") break;
    draw(); const t = Date.now() - me.t0; await nap(t < 4e3 ? 250 : t < 40e3 ? 500 : 1000);
    for (;;) { // a dropped connection is picked up again by itself
      if (going !== me) return; const next = await scanOf(repo).catch(() => null); if (going !== me) return;
      if (next) { j = next; if (lost > 1) remark(""); lost = 0; break; }
      if (++lost === 2) remark("The connection dropped. Reconnecting."); await nap(Math.min(5000, 700 * lost));
    }
  }
  if (j.why === "missing") return refuse(j.error);
  if (j.error) { if (!j.state) return refuse(j.error); me.over = true; $("#going").hidden = true; $("#find").hidden = false; $("#ask").textContent = j.why ? "Try another repo" : "Try it again, or another repo"; $("#q").value = repo; $("#heard").textContent = j.error; return stack(); }
  let d; for (let k = 0; !d; k++) { d = await load(j.repo).catch(() => null); if (going !== me) return; if (!d) { if (k > 20) throw 0; await nap(1000); } }
  place(d); show(d); say(""); $("#wall").classList.add("fresh");
  if (d.pending) remark(UNREAD); again(repo, d, j);
}
const UNREAD = "We haven't checked its pull requests yet. They may change this figure.";
function again(asked, d, j) { // a scan of this repo is still running, though there is a figure already
  if (j.error || (j.state === "done" && !j.recheck)) return; if (j.recheck && shown.repo === d.repo && !going) remark("Still checking its pull requests. They may change this in the next few minutes."); settle(asked, d);
}
// The first figure is quick. Branch names take a few seconds more and can change it, so bring in the new figure when they do.
async function settle(asked, d) {
  const here = (t) => { if (shown.repo === d.repo && !going) remark(t); };
  for (let k = 0; k < 400; k++) {
    await nap(3000);
    const j = await peek(asked).catch(() => null); if (j?.gone) break; if (!j || j.recheck || !["done", "failed"].includes(j.state)) continue;
    const n = await load(d.repo).catch(() => null), left = n?.pending ? UNREAD : ""; if (!n || Math.abs(n.usd - d.usd) < 0.01) return here(left);
    place(n); if (shown.repo === n.repo && !going) { const fresh = $("#wall").classList.contains("fresh"); show(n, true); $("#wall").classList.toggle("fresh", fresh); remark(`${n.usd > d.usd ? "Its pull requests show more agent work" : "Its pull requests changed the estimate"}: now ${usd(n.usd)}.`); } return;
  }
  here(d.pending ? UNREAD : "");
}

/* ---------- Post it ---------- */
function lines(d, front) {
  const u = short(d.usd), n = nameOf(d.repo), rk = d.added ? (d.rank > D.totals.repos ? "" : `enough for #${num(d.rank)} among GitHub's top ${num(D.totals.top)}`) : d.rank ? `#${num(d.rank)} of ${num(D.totals.repos)}` : "", c = d.all || d.usd > 0 ? compare(d.usd) : "", few = d.usd < 15;
  if (d.all) return [`AI agents ran up an estimated ${u} in tokens on GitHub's ${num(D.totals.top)} top repos. In $1 bills, that's ${says(inch(d.usd))} high. ${c}. How tall is yours?`, `Stars are free. Tokens are not. Paste your repo and see its AI bill stacked in $1 bills.`];
  if (d.usd <= 0) return front ? [`Front page news: ${d.repo} spent $0 on AI tokens. Is your repo next?`, `Extra, extra! ${n} is still written by hand, as far as anyone can tell. Is yours?`] : [`${d.repo}: $0 in AI tokens. Not one bill to stack. What did yours cost?`, `Handwritten, as far as anyone can tell: ${d.repo} shows no AI agent's work since 2025. How about yours?`];
  if (front) return [`Front page news: ${d.repo} has run up an estimated ${u} in AI tokens since January 2025. Is your repo next?`, `Extra, extra! ${n}'s AI bill hits an estimated ${u}. Read all about it.`];
  return [
    few ? `${d.repo}'s whole AI bill since 2025: an estimated ${u}. That's ${height(d.usd)}. What did yours cost?` : `${n}'s AI bill: an estimated ${u}. In $1 bills, that's ${says(inch(d.usd))} high. ${c}. How tall is yours?`,
    `Stars are free. Tokens are not. ${d.repo}: an estimated ${u} in AI tokens since 2025${rk && ", " + rk}. What did yours cost?`,
    `The AI bill for ${d.repo}: an estimated ${u} since January 2025. ${c}, in $1 bills. What's yours?`,
  ];
}
function share(d) {
  const home = d.all, file = (home ? "all-repos" : d.repo.replace("/", "-")) + "-ai-bill.png"; let front = 0, pick = 0, posts = lines(d, false);
  const base = ORIGIN + (home ? "/" : "/" + d.repo), url = () => base + (front ? `?front=${front}` : ""), img = () => (home ? `/card.png?v=${Math.round(d.usd)}` : front ? `/front/${d.repo}.png?h=${front}&v=${Math.round(d.usd)}` : `/card/${d.repo}.png?v=${Math.round(d.usd)}-${d.rank}`);
  const src = () => (LIVE ? img() : IMAGES[`${home ? "all" : d.repo}|${front}`]), pic = el("img", { width: 1200, height: 630 }), gone = el("p", { className: "gone", textContent: "The live site draws this image. This preview holds it for the ten biggest repos." }), card = el("div", { className: "card" }, pic, gone);
  const text = el("textarea", { className: "post", rows: 2, ariaLabel: "What to post" }), grow = () => { text.style.height = "auto"; text.style.height = text.scrollHeight + 4 + "px"; }; text.oninput = grow;
  const t = () => text.value.trim(), both = () => `${t()} ${url()}`, links = [], still = LIVE ? null : el("p", { textContent: "This is a preview, so these buttons do nothing yet. They work on the live site." });
  const go = (label, href, cls = "btn") => { if (!LIVE) return el("span", { className: cls, textContent: label }); const a = el("a", { className: cls, target: "_blank", rel: "noopener", textContent: label }); links.push(() => (a.href = href())); a.onpointerdown = a.onfocus = a.onclick = () => { a.href = href(); }; return a; };
  const said = (b, w) => { const was = b.dataset.was ??= b.textContent; b.textContent = w; setTimeout(() => (b.textContent = was), 1600); }, copy = (b, what) => navigator.clipboard?.writeText(what).then(() => said(b, "Copied"), () => said(b, "Select it and copy"));
  const button = (label, f, cls = "btn") => { const b = el("button", { type: "button", className: cls, textContent: label }); b.onclick = () => f(b); return b; };
  const again = button("Another headline", () => { front = (front % D.headlines) + 1; draw(); }), save = LIVE ? el("a", { className: "btn", download: file, textContent: "Save image" }) : null;
  function draw() {
    const s = src(); pic.hidden = !s; gone.hidden = !!s; if (s) pic.src = s; pic.alt = front ? `A newspaper front page about ${d.repo}'s AI bill` : home ? "Every repo's AI bill as a pile of $1 bills" : `${d.repo}'s AI bill as a pile of $1 bills`;
    if (save) save.href = img(); again.hidden = !front; links.forEach((f) => f());
  }
  const write = () => { posts = lines(d, !!front); pick = 0; text.value = posts[0]; requestAnimationFrame(grow); };
  const tab = (label, v) => { const i = el("input", { type: "radio", name: "look", checked: !v }); i.onchange = () => { front = v; write(); draw(); }; return el("label", {}, i, el("span", { textContent: label })); };
  const nets = el("div", { className: "nets" }, go("Bluesky", () => `https://bsky.app/intent/compose?text=${enc(both())}`), go("LinkedIn", () => `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url())}`), go("Threads", () => `https://www.threads.net/intent/post?text=${enc(both())}`), go("Reddit", () => `https://www.reddit.com/submit?url=${enc(url())}&title=${enc(t())}`), go("Hacker News", () => `https://news.ycombinator.com/submitlink?u=${enc(url())}&t=${enc(t())}`), button("Copy link", (b) => copy(b, url())), button("Copy post", (b) => copy(b, both())), save ?? el("span", { className: "btn", textContent: "Save image" }));
  const device = LIVE && navigator.share ? button("Share from this device", async () => { try { const blob = await fetch(img()).then((r) => r.blob()), f = new File([blob], file, { type: "image/png" }); await navigator.share(navigator.canShare?.({ files: [f] }) ? { files: [f], text: both() } : { text: t(), url: url() }); } catch {} }) : null;
  write(); const md = `[![AI tokens](${ORIGIN}/badge/${d.repo}.svg)](${base})`;
  const out = el("section", { className: "sharebox", ariaLabel: "Post it" }, el("div", { className: "looks" }, el("h3", { textContent: "Post it" }), home ? null : el("fieldset", { className: "tabs", ariaLabel: "Image" }, tab("The pile", 0), tab("The front page", 1)), again), card, el("div", { className: "say2" }, text, button("Try another line", () => { pick = (pick + 1) % posts.length; text.value = posts[pick]; grow(); }, "link")), go("Post on X", () => `https://x.com/intent/post?text=${enc(t())}&url=${enc(url())}`, "btn main"), nets, still, device,
    home ? null : el("details", { className: "badge" }, el("summary", { textContent: "Put a badge in your README" }), LIVE ? el("img", { src: `/badge/${d.repo}.svg?v=${Math.round(d.usd)}`, alt: `AI tokens: ${short(d.usd)}`, height: 20 }) : null, el("code", { textContent: md, tabIndex: 0 }), LIVE ? button("Copy the badge", (b) => copy(b, md)) : null));
  draw(); return out;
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
  ["Who wrote the unmarked work", `This is the least certain part. On repos it had never seen, the classifier found 84 to 91 percent of agent commits. It also flags some people's work, most often large, tidy changes. We measured that on commits from early 2025, when hardly anyone used coding agents, and took it off. As a check, it finds almost nothing until autumn 2025, and nothing in Linux, curl, or in Zig and Servo, which ban AI-written code. If people were wrongly flagged three times as often as we think, the unmarked total would be ${usd(D.unmarked.sens["3"])}. When fewer than three commits carry a mark, we add this part only if its whole range is above zero.`],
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
  const pad = [8, 8, 34, 58], X = (l) => pad[3] + (Math.log10(l) / 4) * (w - pad[3] - pad[1]), Y = (t) => pad[0] + (1 - (Math.log10(t) - 4.5) / 4.5) * (h - pad[0] - pad[2]);
  g.font = '500 14px Archivo'; g.fillStyle = css("--soft"); g.strokeStyle = css("--hair"); g.lineWidth = 1; g.beginPath();
  g.textAlign = "right"; g.textBaseline = "middle"; for (const [t, s] of [[1e5, "100K"], [1e6, "1M"], [1e7, "10M"], [1e8, "100M"], [1e9, "1B"]]) { g.moveTo(pad[3], Y(t)); g.lineTo(w - pad[1], Y(t)); g.fillText(s, pad[3] - 8, Y(t) + (t === 1e9 ? 5 : 0)); }
  g.textBaseline = "top"; g.textAlign = "center"; for (const l of [1, 10, 100, 1000, 10000]) g.fillText(num(l), Math.min(w - 20, X(l)), h - 26); g.stroke();
  for (const [l, t, k] of K.points) { g.fillStyle = css(k ? "--dot1" : "--dot2"); g.globalAlpha = 0.5; g.beginPath(); g.arc(X(Math.min(l, 1e4)), Y(Math.max(4e4, Math.min(t, 1e9))), 2.4, 0, 7); g.fill(); } g.globalAlpha = 1;
  for (const [k, i] of [[K.commit, 4], [K.squash, 0]]) { g.strokeStyle = css(i ? "--dot2" : "--dot1"); g.lineWidth = 2.5; g.beginPath(); g.moveTo(X(1), Y(cv(k, 1))); g.lineTo(X(8000), Y(cv(k, 8000))); g.stroke(); }
  g.fillStyle = css("--hot"); g.beginPath(); g.arc(X(L()), Y(cv(K.squash, L())), 7, 0, 7); g.fill();
}
$("#cal-cap").append("Recorded agent work, lines changed against tokens used. ", Object.assign(el("span", { className: "dot", textContent: "Single commits" }), { style: "--c:var(--dot2)" }), " ", Object.assign(el("span", { className: "dot", textContent: "Whole pull requests" }), { style: "--c:var(--dot1)" }), ". The lines are the averages we use, which sit above the middle of the dots because a few long sessions use most of the tokens.");
new ResizeObserver(scatter).observe($("#scatter")); document.fonts.ready.then(scatter);


/* ---------- Light and dark ---------- */
const theme = $("#theme"), lit = () => { theme.textContent = dark() ? "Light" : "Dark"; theme.setAttribute("aria-label", dark() ? "Switch to light" : "Switch to dark"); scatter(); };
theme.onclick = () => { root.dataset.theme = dark() ? "day" : "night"; try { localStorage.setItem("theme", root.dataset.theme); } catch {} lit(); };
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", lit);

render(); lit(); attempt();
document.fonts.load("900 20px Archivo").then(() => { stack(); sky(); });
// A repo's own address, such as /openclaw/openclaw, opens on that repo, and scans it first if it is new.
{
  const m = LIVE && location.pathname.match(/^\/([A-Za-z0-9][\w.-]*)\/([\w.-]+?)\/?$/);
  if (m) { viaLink = true; $("#q").value = `${m[1]}/${decodeURIComponent(m[2])}`; $("#find").requestSubmit(); } else print(everyone());
}
