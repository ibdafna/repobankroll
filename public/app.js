import { checkDate, estimateText, codes, digits, esc, inWords, long, measureWith, num, payee, press, pressed, rosette, short, sig, signature } from "/check.js";

const D = JSON.parse(document.getElementById("data").textContent), rows = D.rows;
const $ = (s) => document.querySelector(s), root = document.documentElement, css = (v) => getComputedStyle(root).getPropertyValue(v).trim();
const dark = () => (root.dataset.theme ? root.dataset.theme === "night" : matchMedia("(prefers-color-scheme: dark)").matches), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const LIVE = typeof DETAILS === "undefined", ORIGIN = LIVE ? location.origin : "https://repobankroll.com"; // false in a snapshot, which has every repo's detail inside it and no server
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], monthOf = (i) => `${MONTH[i % 12]} ${2025 + Math.floor(i / 12)}`;
const el = (t, p = {}, ...kids) => { const n = Object.assign(document.createElement(t), p); n.append(...kids.filter((k) => k != null && k !== false)); return n; };
const usd = long, tok = (t) => (t >= 1e12 ? sig(t / 1e12) + "T" : t >= 1e9 ? sig(t / 1e9) + "B" : sig(t / 1e6, 2) + "M"), pct = (x) => (x > 0 && x < 0.01 ? "under 1%" : Math.round(x * 100) + "%");
const nameOf = (repo) => repo.split("/")[1] ?? repo, enc = encodeURIComponent;
const ruler = document.createElement("canvas").getContext("2d"); measureWith((t) => { ruler.font = '100px "League Gothic"'; return ruler.measureText(t).width / 100; });
const get = (repo) => rows.find((r) => r.r.toLowerCase() === repo.toLowerCase());
const load = async (repo) => (LIVE ? await fetch("/api/repo/" + repo).then((x) => { if (!x.ok) throw 0; return x.json(); }) : DETAILS[repo]);

/* ---------- The check: one repo's, or everyone's ---------- */
const ALL = { all: true, repo: `GitHub's ${num(D.totals.top)} top repos`, usd: D.totals.usd, fam: D.totals.fam, commits: D.totals.commits, signed: D.totals.signed, tokens: D.totals.tokens, marked: D.totals.marked, scannedAt: D.updated,
  months: D.totals.months, likely: { usd: D.totals.fam[D.families.findIndex((f) => f.maker === "No mark")], commits: D.totals.likely } };
const sums = (m) => m.map((x) => (Array.isArray(x) ? x.reduce((a, b) => a + b, 0) : x)), ranked = (d) => d.usd > 0 && d.rank && d.rank <= Math.max(D.totals.repos, d.added ? 0 : d.rank);
const NEVER = "No commit since January 2025 looks like an AI agent's work.";
let shown = ALL, going = null, face = null; // going: the scan the visitor is watching, if any. face: what the check says now
const faceOf = (d) => ({ repo: d.all ? "" : d.repo, no: !d.all && !d.added && ranked(d) ? `No. ${num(d.rank)}` : "", date: checkDate(d.scannedAt), payee: payee(D.families, d.fam), amount: usd(d.usd), words: inWords(d.usd), ink: "red",
  memo: d.usd <= 0 ? "No sign of AI agents since Jan 2025" : d.all ? `AI tokens, top ${num(D.totals.top)} repos, estimate` : "AI tokens since January 2025, estimate", months: sums(d.months), codes: codes(d.all ? D.totals.repos : ranked(d) ? d.rank : 0, d.commits, d.tokens) });
const put = (id, t) => { const n = $(id); if (n.textContent !== t) n.textContent = t; };
function fill(f = face, fresh) { // write what has changed; fresh: ink it in, as when a check is first written
  const w = $("#words").clientWidth, was = fresh ? {} : fill.was ?? {}; face = f; if (!f || !w) return; const small = w < 640, moved = was.w !== w;
  put("#no", f.no); put("#date", f.date); put("#payee", f.payee); put("#amount", f.amount); put("#memo", f.memo); put("#span", f.months?.some((m) => m > 0) ? "Monthly spend since Jan 2025" : "");
  if (moved || was.words !== f.words || was.ink !== f.ink) { const p = press(f.words, w, small ? 224 : 150, small ? 92 : 124, small ? 3 : 2); $("#words").classList.remove("stamp"); /* or every new amount would be revealed from the left again */ $("#words").innerHTML = `<svg width="${w}" height="${p.height.toFixed(0)}" viewBox="0 0 ${w} ${p.height.toFixed(0)}" role="img" aria-label="${esc(f.words)}">${pressed(p, f.ink)}</svg>`; }
  if (fresh || was.months !== f.months) { $("#lace").setAttribute("d", rosette(f.months ?? [], 660, 270, 330)); const s = $("#sig path"); s.setAttribute("d", f.months ? signature(f.months) : "M0 0"); if (fresh && !calm && f.months) { const n = s.getTotalLength() * 3; s.style.setProperty("--n", n); s.classList.remove("sign"); s.getBoundingClientRect(); s.classList.add("sign"); $("#words").classList.remove("stamp"); $("#words").getBoundingClientRect(); $("#words").classList.add("stamp"); } }
  if (moved || was.codes !== f.codes) { const h = small ? 15 : 22, d = digits(f.codes ?? "", h), m = $("#micr"); m.setAttribute("viewBox", `0 0 ${Math.max(1, d.width).toFixed(1)} ${h}`); m.setAttribute("width", Math.min(w, d.width).toFixed(0)); m.setAttribute("height", h); m.firstElementChild.setAttribute("d", d.d); }
  fill.was = { ...f, w };
}
const q = $("#q"), fitName = () => { ready(); const n = q.value.length; q.style.fontSize = n ? Math.max(q === document.activeElement ? 16 : 10, /* an iPhone zooms the page into smaller text */ Math.min(parseFloat(getComputedStyle($("#payee")).fontSize), (q.clientWidth - 28) / (n * .603))).toFixed(1) + "px" : ""; };
new ResizeObserver(() => { fill(); fitName(); }).observe($("#words"));

/* ---------- The voucher under it ---------- */
const WORD = { gpt: "GPT", glm: "GLM", deepseek: "DeepSeek", minimax: "MiniMax" }, LIKELY = "Likely agent work, no mark";
const pretty = (m) => (m.includes(",") ? m.replace("model not named", "model unknown") : m.split("-").map((w) => WORD[w] ?? (/^[vkm]?\d/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(" ").replace(/(\d) (\d)/, "$1.$2"));
const makers = () => { const by = new Map(); D.families.forEach((f, i) => by.set(f.maker, (by.get(f.maker) ?? 0) + D.totals.fam[i])); by.delete("No mark"); return [...by].map(([name, usd]) => ({ name, usd })).sort((a, b) => b.usd - a.usd); };
const pairs = (l) => l.filter(Boolean).map(([a, b]) => el("div", {}, el("dt", { textContent: a }), el("dd", { textContent: b })));
function voucher(d) {
  const months = sums(d.months), named = (d.all ? makers() : d.models.filter((m) => m.name !== LIKELY)), top = named.slice(0, 6), rest = named.slice(6).reduce((a, m) => a + m.usd, 0) + Math.max(0, (d.marked ?? 0) - named.reduce((a, m) => a + m.usd, 0));
  $("#paid").replaceChildren(...pairs([d.likely?.usd > 0 && ["Inferred (no mark)", usd(d.likely.usd)], ...top.map((m) => [d.all ? m.name : pretty(m.name), usd(m.usd)]), rest > .005 * d.usd && ["Other models", usd(rest)], d.usd <= 0 && ["AI agents", "$0"]]));
  $("#facts").replaceChildren(...pairs([d.usd > 0 && d.likely?.usd > 0 && ["Marked commits", usd(d.marked)], d.usd > 0 && d.likely?.usd > 0 && ["Inferred (no mark)", usd(d.likely.usd)], d.low != null && d.usd > 0 && ["Likely range", `${usd(d.low)} to ${usd(d.high)}`], ["Commits read", num(d.commits)], ["By agents", num(d.signed + (d.likely?.commits ?? 0))], d.usd > 0 && ["Tokens", tok(d.tokens)], d.usd > 0 && ["Biggest month", monthOf(months.indexOf(Math.max(...months)))],
    ranked(d) && !d.all && [d.added ? "Would rank" : "Rank", `${num(d.rank)} of ${num(D.totals.repos)}`]]));
  $("#post").classList.toggle("main", !d.all); $("#all").hidden = !!d.all;
}
function details(d) {
  if (d.all) return [];
  const gh = "https://github.com/" + d.repo, r = (t) => el("td", { className: "r", textContent: t });
  return [
    el("p", { className: "sum-up" }, d.likely ? `${usd(d.marked)} of this is in ${plural(d.signed, "commit")} an agent marked. The other ${usd(d.likely.usd)} is our estimate for ${plural(d.likely.of, "unmarked commit")}. Going by a sample, ${d.likely.share > 0.985 ? "nearly all" : "about " + pct(d.likely.share)} of them look like agent work. ` : d.checked ? d.usd > 0 ? "We checked the unmarked commits too and found no likely agent work. " : `We read ${plural(d.commits, "commit")} since January 2025 and found no sign of an AI agent. ` : "Its unmarked commits could not be checked, so only the marked ones are counted. ",
      d.shared ? `${plural(d.shared.commits, "commit")} came from ${d.shared.source} and ${d.shared.commits === 1 ? "counts" : "count"} there. ` : "", d.perPr.count > 5 ? `A typical pull request with agent work cost ${usd(d.perPr.median)}. ` : "", el("a", { href: gh, target: "_blank", rel: "noopener", textContent: "Open on GitHub" })),
    d.prs.length ? el("table", {}, el("caption", {}, "Most expensive changes, estimated", d.prs.some((p) => p.lines > 8000) ? el("small", { textContent: "Changes over 8,000 lines are priced as 8,000." }) : ""), el("thead", {}, el("tr", {}, ...["Change", "Lines", "Tokens", "Cost"].map((h, i) => el("th", { textContent: h, scope: "col", className: i ? "r" : "" })))), el("tbody", {}, ...d.prs.map((p) => el("tr", {}, el("td", {}, el("a", { href: p.pr ? `${gh}/pull/${p.pr}` : `${gh}/commit/${p.sha}`, target: "_blank", rel: "noopener", textContent: (p.pr ? `#${p.pr} ` : "") + p.title })), r(num(p.lines)), r(tok(p.tokens)), r(usd(p.usd)))))) : null,
  ].filter(Boolean);
}
function print(d) {
  voucher(d); $("#share").replaceChildren(share(d)); $("#more-d").replaceChildren(...details(d));
}

/* ---------- Show a repo ---------- */
// Another repo gets its own place in the history, so Back returns to the check before it. The same repo in other letters, or its new name, does not.
let at = location.pathname;
const address = (repo, same) => { const to = repo ? "/" + repo : "/"; if (LIVE) try { history[same || to.toLowerCase() === at.toLowerCase().replace(/(.)\/$/, "$1") ? "replaceState" : "pushState"](null, "", to); at = to; } catch {} };
const ready = () => $("#desk").classList.toggle("written", !shown.all && q.value.trim() === shown.repo); // the check is written, so posting it is the next step
const say = (t) => ($("#status").textContent = t), remark = (t) => ($("#note").textContent = t);
function show(d, quiet) {
  const was = going?.j.repo; leave(); remark(""); shown = d; q.value = d.all ? "" : d.repo; fitName(); fill(faceOf(d), true); print(d); address(d.all ? "" : d.repo, was && !d.all && was !== d.repo && at === "/" + was);
  if (!d.all && !d.added && linkedRow(get(d.repo))) {
    $("#estimate").replaceChildren(el("a", { href: "/" + d.repo, textContent: d.repo }), estimateText(d));
  } else put("#estimate", LIVE && d.all ? D.homeSummary : "");
  // The initial structured description belongs only to the URL it came from.
  const canonical = $('link[rel="canonical"]');
  if (LIVE && canonical && new URL(canonical.href).pathname !== location.pathname) {
    canonical.href = new URL(location.pathname, canonical.href).href;
    $('script[type="application/ld+json"]')?.remove();
    $('meta[name="description"]').content = $("#estimate").textContent || $("#lede").textContent;
  }
  put("#title", `${d.repo}: ${d.usd > 0 ? `about ${usd(d.usd)} in AI tokens` : NEVER}`); document.title = d.all ? `${D.site}: what your favorite repos cost in AI tokens` : `${d.repo}: ${short(d.usd)} in AI tokens | ${D.site}`;
  list.querySelectorAll("[aria-current]").forEach((x) => x.removeAttribute("aria-current")); nodes.get(d.repo)?.firstChild.setAttribute("aria-current", "true");
  if (!quiet) $("#desk").scrollIntoView({ behavior: calm ? "auto" : "smooth" });
}
let turn = 0; // goes up whenever the visitor asks for something else, so a slow answer to what they asked before is dropped
const linkedRow = (r) => LIVE && r?.s != null && !r.x && !r.unlisted;
async function open(repo, me = ++turn) {
  const r = get(repo);
  try { r.d ??= await load(r.r); }
  catch {
    if (me !== turn) return;
    // If the API is unavailable, the ranked page itself carries the check.
    if (linkedRow(r) && location.pathname !== "/" + r.r) return location.assign("/" + r.r);
    return say("That repo's check did not load. Try it again.");
  }
  if (me !== turn) return;
  show(r.d); say("");
}
$("#all").onclick = () => { turn++; say(""); show(ALL); q.focus({ preventScroll: true }); };

/* ---------- The ranking ---------- */
const list = $("#rows"), nodes = new Map(); let sort = "total", limit = 50, filter = "";
const order = { total: (a, b) => a.n - b.n, marked: (a, b) => b.mk - a.mk || a.n - b.n };
const shareOf = (r) => pct(Math.min(1, (sort === "marked" ? r.sa : r.a) / Math.max(1, r.c)));
const costOf = (r) => (sort === "marked" ? r.mk : r.u);
function node(r) {
  let n = nodes.get(r.r); if (n) return n; const [own, name] = r.r.split("/");
  const link = linkedRow(r);
  const b = el(link ? "a" : "button", { ...(link ? { href: "/" + r.r } : { type: "button" }), className: "row" }, el("span", { className: "rank" }), el("span", { className: "repo" }, own + "/", el("wbr"), el("b", { textContent: name })), el("span", { className: "cost" }), el("span", { className: "share" }), el("span", { className: "srank", textContent: r.s ? num(r.s) : "Yours" }));
  b.onclick = (e) => {
    if (link && (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) return;
    e.preventDefault(); open(r.r);
  };
  n = el("li", {}, b); nodes.set(r.r, n); return n;
}
function render() {
  list.dataset.sort = sort; $("#cost-col").textContent = sort === "marked" ? "Marked token cost" : "Estimated token cost";
  const q = filter.toLowerCase(), all = (sort === "marked" ? rows.filter((r) => r.mk > 0) : rows).slice().sort(order[sort]);
  const rankMap = sort === "marked" ? new Map(all.map((r, i) => [r.r, i + 1])) : null;
  const vis = q ? all.filter((r) => r.r.toLowerCase().includes(q)) : all;
  const top = vis.slice(0, limit); list.replaceChildren(...top.map(node));
  top.forEach((r, i) => { const b = node(r).firstChild, at = q ? (rankMap ? rankMap.get(r.r) : r.n) : i + 1, c = usd(costOf(r)), sh = shareOf(r); b.querySelector(".rank").textContent = at; b.querySelector(".cost").textContent = c; b.querySelector(".share").textContent = sh; b.ariaLabel = `${at}. ${r.r}, ${sort === "marked" ? "marked" : "estimated"} ${c}, ${sh} of commits by agents${r.s ? `, number ${num(r.s)} by stars` : ""}`; }); // the column names are only on screen
  $("#more").hidden = vis.length <= limit; $("#none").hidden = vis.length > 0;
}
$("#sort").onchange = (e) => { sort = e.target.value; limit = 50; render(); };
$("#f").oninput = (e) => { filter = e.target.value.trim().replace(/^.*github\.com\//i, "").replace(/\/+$/, ""); limit = 50; render(); };
$("#more").onclick = () => { limit += 50; render(); };

/* ---------- Find or scan ---------- */
$("#repos").append(...rows.map((r) => el("option", { value: r.r })));
const parse = (s) => s.trim().match(/^(?:https?:\/\/)?(?:www\.)?(?:github\.com\/)?([A-Za-z0-9][\w.-]*)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/)?.slice(1, 3).join("/");
const toRow = (d) => ({ r: d.repo, n: d.rank, s: d.starRank, st: d.stars, u: d.usd, mk: d.marked, t: d.tokens / 1e6, c: d.commits, a: d.signed + (d.likely?.commits ?? 0), sa: d.signed, l: d.lang, d });
function place(d) { // show the visitor's own repo in the ranking, or move it if it was there. Only this page does: others never see it there
  const i = rows.findIndex((r) => r.r === d.repo); if (i >= 0) { const was = rows[i].n; rows.splice(i, 1); rows.forEach((x) => { if (x.n > was) x.n--; }); nodes.delete(d.repo); }
  if (d.usd > 0) { rows.forEach((x) => { if (x.n >= d.rank) x.n++; }); rows.push(toRow(d)); } render();
}
q.onpointerdown = () => { q.style.fontSize = Math.max(16, parseFloat(getComputedStyle(q).fontSize)) + "px"; }; q.onfocus = () => { fitName(); q.select(); }; q.oninput = q.onblur = fitName;
q.onkeydown = (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); if (!$("#go").disabled) $("#find").requestSubmit(); } }; // Safari's list of suggestions would keep the key
$("#find").onsubmit = async (e) => {
  e.preventDefault(); const typed = q.value.trim(), byName = rows.filter((r) => nameOf(r.r).toLowerCase() === typed.toLowerCase()), repo = parse(typed) ?? byName[0]?.r;
  if (!repo) return say("Type a repo as owner/repo, or paste its GitHub link.");
  const me = ++turn; if (get(repo)) return open(repo, me);
  if (!LIVE && DETAILS[repo]) { show(DETAILS[repo]); return say(""); }
  if (!LIVE) return say("This preview holds the top repos only. The live site scans any public repo.");
  $("#go").disabled = true;
  try {
    // One we know but that isn't in the list, such as a repo with a $0 bill. A pasted repo's old figure shows at once and is checked again.
    const known = await load(repo).catch(() => null); if (me !== turn) return;
    if (known) { show(known); say(""); if (known.added && (known.pending || Date.now() - new Date(known.scannedAt) > 864e5)) { if (known.pending) remark(UNREAD); scanOf(repo, true).then((j) => again(repo, known, j)).catch(() => {}); } return; }
    await watch(repo, me);
  } catch { if (me === turn) say("We can't reach the site right now. Check your connection and try again."); } finally { $("#go").disabled = false; }
};

/* ---------- The wait: the visitor's check is written while we price their commits ---------- */
const scanOf = (repo, start) => fetch("/api/scan/" + repo, start ? { method: "POST" } : {}).then((r) => (r.status === 404 && !start ? scanOf(repo, true) : r.json())); /* a server that restarted has forgotten the scan, so it is asked for again */
const peek = (repo) => fetch("/api/scan/" + repo).then((r) => (r.status === 404 ? { gone: true } : r.json())); // only looks: it never starts a scan
const nap = (ms) => new Promise((r) => setTimeout(r, ms)), plural = (n, w) => `${num(n)} ${w}${n === 1 ? "" : "s"}`;
const about = (s) => (s <= 4 ? "A few seconds" : s <= 40 ? `About ${Math.max(5, Math.round(s / 5) * 5)} seconds` : s <= 70 ? "About a minute" : s <= 240 ? "One to four minutes" : "Several minutes");
let steps; { // built once and then only updated, so a button keeps its focus
  const li = () => el("li", {}, el("span"), el("span"), el("i")), link = el("button", { type: "button", className: "btn", textContent: "Copy link" }), off = el("button", { type: "button", className: "btn", textContent: "Try another repo" });
  link.onclick = () => navigator.clipboard?.writeText(`${ORIGIN}/${going.j.repo}`).then(() => "Copied", () => "Couldn't copy").then((t) => { link.textContent = t; setTimeout(() => (link.textContent = "Copy link"), 1600); });
  off.onclick = () => $("#all").click(); // the scan carries on, and its link still finds it
  steps = { lead: el("p", { className: "lead" }), stay: el("p", { className: "stay" }), list: el("ul", { className: "stages" }, li(), li(), li()), acts: el("p", { className: "acts2" }, link, off) }; $("#going").append(...Object.values(steps));
}
function leave() { if (going) clearTimeout(going.timer); going = null; $("#desk").classList.remove("going", "void"); $("#going").hidden = true; $("#bill").hidden = false; q.readOnly = false; $("#go").hidden = false; $("#heard").textContent = ""; $("#title").setAttribute("aria-live", "polite"); }
function start(me) {
  leave(); $("#estimate").replaceChildren(); going = me; remark(""); say(""); $("#desk").classList.add("going"); $("#going").hidden = false; $("#bill").hidden = q.readOnly = $("#go").hidden = true; $("#title").setAttribute("aria-live", "off"); /* #heard says each stage once */
  q.value = me.j.repo; fitName(); q.blur(); address(me.j.repo); $("#desk").scrollIntoView({ behavior: calm ? "auto" : "smooth" }); hear(me); draw();
}
// What the server last said, put on the check. The amount runs a little behind it, so it climbs instead of jumping.
function words() {
  const me = going, { j, usd: u } = me, n = j.commits, line = j.state === "waiting" && j.ahead > 0, slow = (j.eta ?? 0) > 20 || Date.now() - me.t0 > 20e3, blank = { repo: j.repo, no: "", date: "", payee: "", amount: "", memo: "", months: null, codes: "", ink: "blue" };
  if (me.over) { $("#desk").classList.add("void"); fill({ ...blank, words: "void", ink: "red" }); put("#title", `${j.repo}: ${j.error}`); const big = j.why === "big" && n; steps.lead.textContent = big ? `${num(n)} commits is more than we can read.` : j.error; steps.stay.textContent = big ? j.error : ""; steps.list.hidden = true; steps.stay.hidden = !big; steps.acts.hidden = true; document.title = `${j.repo} | ${D.site}`; return; }
  fill({ ...blank, ...(line ? { words: `${num(j.ahead)} ahead of you` } : u > 0 ? { words: inWords(u), amount: usd(u), ink: "red", memo: "AI tokens so far, estimate" } : { words: n != null ? `${plural(n, "commit")} to read` : j.state === "copying" ? "copying its history" : "looking it up" }) });
  steps.lead.textContent = line ? `You're in line. ${about(j.wait)}.` : u > 0 ? `About ${short(u)} so far${j.eta > 40 ? `. ${about(j.eta)} in all` : ""}` : j.eta != null ? about(j.eta) : "";
  const at = { waiting: 0, copying: 1, pricing: 2, checking: 3 }[j.state] ?? 3, set = (i, name, count, share) => { const li = steps.list.children[i]; li.className = at === i + 1 ? "now" : at > i + 1 ? "" : "later"; li.children[0].textContent = name; li.children[1].textContent = count; li.children[2].style.transform = `scaleX(${at > i + 1 ? 1 : at === i + 1 ? Math.min(1, share || 0) : 0})`; };
  set(0, at > 1 ? "History copied" : "Copying its history", n != null ? plural(n, "commit") : "", j.share);
  set(1, at < 3 ? "Pricing what agents signed" : j.signed ? "Signed commits priced" : "No commit signed by an agent", at === 2 ? `${num(j.priced)} of ${num(j.signed)}` : at > 2 && j.signed ? num(j.signed) : "", j.priced / j.signed);
  set(2, "Checking unsigned commits", "", j.share);
  steps.list.hidden = line; steps.stay.hidden = !(slow || line); steps.stay.textContent = line ? "Your scan starts by itself. This page's link keeps your place and the result." : `You can leave. The result will be at ${ORIGIN.replace(/^https?:\/\//, "")}/${j.repo}`; steps.acts.hidden = !(slow || line);
  document.title = `${line ? `${j.ahead} ahead` : u > 0 ? `${usd(document.hidden ? j.usd : u)} so far` : n != null ? plural(n, "commit") : "Looking it up"}: ${nameOf(j.repo)} | ${D.site}`;
}
function hear(me) { const j = me.j, at = j.state + (j.ahead ?? ""); if (me.heard === at) return; me.heard = at; $("#heard").textContent = { waiting: j.ahead > 0 ? `You're in line, ${j.ahead} ahead` : `Looking up ${j.repo}`, copying: `Copying the history of ${j.repo}`, pricing: `Pricing ${plural(j.signed ?? 0, "commit")} signed by agents`, checking: "Checking unsigned commits" }[j.state] ?? ""; }
function draw() { // eight times a second while the amount climbs: words any faster are only flicker
  const me = going; if (!me) return; clearTimeout(me.timer); const to = me.j.usd ?? 0, gap = to - me.usd; me.usd = calm || gap < to * .004 ? to : me.usd + gap * .25;
  words(); if (!me.over && me.usd !== to) me.timer = setTimeout(draw, 125);
}
let viaLink = false; // the page was opened from the repo's own link, so there is nothing else to keep on screen
async function watch(repo, mine) {
  const back = shown, linked = viaLink, me = { j: { repo, state: "waiting" }, usd: 0, t0: Date.now() }; viaLink = false;
  let lost = 0; say("Looking it up on GitHub"); const slow = setTimeout(() => mine === turn && start(me), linked ? 0 : 700);
  let j = await scanOf(repo, true).finally(() => clearTimeout(slow)); if (mine !== turn) return;
  const refuse = (text) => { if (going === me || linked) { address(back.all ? "" : back.repo, true); show(back, true); } /* or Back would ask for the wrong name again */ q.value = repo; fitName(); say(text); q.focus({ preventScroll: true }); q.select(); };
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
  if (j.error) { if (!j.state) return refuse(j.error); me.over = true; q.readOnly = $("#go").hidden = false; $("#heard").textContent = j.error; return draw(); }
  let d; for (let k = 0; !d; k++) { d = await load(j.repo).catch(() => null); if (going !== me) return; if (!d) { if (k > 20) throw 0; await nap(1000); } }
  place(d); show(d); say("");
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
    place(n); if (shown.repo === n.repo && !going) { show(n, true); remark(`${n.usd > d.usd ? "Its pull requests show more agent work" : "Its pull requests changed the estimate"}: now ${usd(n.usd)}.`); } return;
  }
  here(d.pending ? UNREAD : "");
}

/* ---------- Post it ---------- */
function lines(d, front) {
  const u = short(d.usd), n = nameOf(d.repo), rk = d.added ? (ranked(d) ? `enough for #${num(d.rank)} among GitHub's top ${num(D.totals.top)}` : "") : d.rank ? `#${num(d.rank)} of ${num(D.totals.repos)}` : "", to = payee(D.families, d.fam);
  if (d.all) return [`AI agents ran up an estimated ${u} in tokens on GitHub's ${num(D.totals.top)} top repos. What would your repo's check say?`, `Paste a GitHub repo and see what its AI agents cost in tokens, written out as a check.`];
  if (d.usd <= 0) return front ? [`${d.repo} made the front page for spending $0 on AI tokens. How about yours?`, `${n} is still written by hand, as far as anyone can tell. Is yours?`] : [`Pay to the order of no one, $0 in AI tokens for ${d.repo}. What did yours cost?`, `${d.repo} shows no AI agent's work since January 2025. How about yours?`];
  if (front) return [`${d.repo} made the front page with an estimated ${u} AI bill. Is your repo next?`, `${n} has run up an estimated ${u} in AI tokens since January 2025. What would your repo's headline say?`];
  return [
    `${to === "Maker unknown" ? `${d.repo} has used an estimated ${u} in AI tokens since January 2025.` : `Pay to the order of ${to}, an estimated ${u} for the AI tokens behind ${d.repo}.`} What did yours cost?`,
    `${d.repo} has used an estimated ${u} in AI tokens since January 2025${rk && ", " + rk}. What did yours cost?`,
    `We wrote ${n} a check for its AI tokens since January 2025. It came to an estimated ${u}. What would yours say?`,
  ];
}
function share(d) {
  const home = d.all, file = (home ? "all-repos" : d.repo.replace("/", "-")) + "-ai-bill.png"; let front = 0, pick = 0, posts = lines(d, false);
  const base = ORIGIN + (home ? "/" : "/" + d.repo), url = () => base + (front ? `?front=${front}` : ""), img = () => (home ? `/card.png?v=${Math.round(d.usd)}` : front ? `/front/${d.repo}.png?h=${front}&v=${Math.round(d.usd)}` : `/card/${d.repo}.png?v=${Math.round(d.usd)}-${d.rank}`);
  const src = () => (LIVE ? img() : IMAGES[`${home ? "all" : d.repo}|${front}`]), pic = el("img", { width: 1200, height: 630 }), gone = el("p", { className: "gone", textContent: "The live site draws this image. This preview holds it for the ten biggest repos." }), card = el("div", { className: "card" }, pic, gone);
  const text = el("textarea", { className: "post", rows: 2, ariaLabel: "What to post" }), grow = () => { text.style.height = "auto"; text.style.height = text.scrollHeight + 4 + "px"; /* the border */ }; text.oninput = grow; new ResizeObserver(grow).observe(text); document.fonts.ready.then(grow);
  const t = () => text.value.trim(), both = () => `${t()} ${url()}`, links = [], still = LIVE ? null : el("p", { textContent: "This is a preview, so these buttons do nothing yet. They work on the live site." });
  const go = (label, href, cls = "btn") => { if (!LIVE) return el("span", { className: cls, textContent: label }); const a = el("a", { className: cls, target: "_blank", rel: "noopener", textContent: label }); links.push(() => (a.href = href())); a.onpointerdown = a.onfocus = a.onclick = () => { a.href = href(); }; return a; };
  const said = (b, w) => { const was = b.dataset.was ??= b.textContent; b.textContent = w; $("#heard").textContent = w; setTimeout(() => (b.textContent = was), 1600); }, copy = (b, what) => navigator.clipboard?.writeText(what).then(() => said(b, "Copied"), () => said(b, "Select it and copy"));
  const button = (label, f, cls = "btn") => { const b = el("button", { type: "button", className: cls, textContent: label }); b.onclick = () => f(b); return b; };
  const again = button("Another headline", () => { front = (front % D.headlines) + 1; draw(); }), save = LIVE ? el("a", { className: "btn", download: file, textContent: "Save image" }) : null;
  function draw() {
    const s = src(); pic.hidden = !s; gone.hidden = !!s; if (s) pic.src = s; pic.alt = front ? `A newspaper front page about ${d.repo}'s AI bill` : `A check from ${d.repo} for ${usd(d.usd)}`;
    if (save) save.href = img(); again.hidden = !front; links.forEach((f) => f());
  }
  const write = () => { posts = lines(d, !!front); pick = 0; text.value = posts[0]; requestAnimationFrame(grow); };
  const tab = (label, v) => { const i = el("input", { type: "radio", name: "look", checked: !v }); i.onchange = () => { front = v; write(); draw(); }; return el("label", {}, i, el("span", { textContent: label })); };
  const nets = el("div", { className: "nets" }, go("Bluesky", () => `https://bsky.app/intent/compose?text=${enc(both())}`), go("LinkedIn", () => `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url())}`), button("Copy link", (b) => copy(b, url())), save ?? el("span", { className: "btn", textContent: "Save image" }));
  const others = el("details", { className: "badge" }, el("summary", { textContent: "Post it elsewhere" }), el("div", { className: "nets" }, go("Threads", () => `https://www.threads.net/intent/post?text=${enc(both())}`), go("Reddit", () => `https://www.reddit.com/submit?url=${enc(url())}&title=${enc(t())}`), go("Hacker News", () => `https://news.ycombinator.com/submitlink?u=${enc(url())}&t=${enc(t())}`), button("Copy the text", (b) => copy(b, both()))));
  const device = LIVE && navigator.share ? button("Share from this device", async () => { try { const blob = await fetch(img()).then((r) => r.blob()), f = new File([blob], file, { type: "image/png" }); await navigator.share(navigator.canShare?.({ files: [f] }) ? { files: [f], text: both() } : { text: t(), url: url() }); } catch {} }) : null;
  write(); const md = `[![AI tokens](${ORIGIN}/badge/${d.repo}.svg)](${base})`;
  const out = el("section", { className: "sharebox", ariaLabel: "Post it" }, ...(home ? [] : [ el("div", { className: "looks" }, el("fieldset", { className: "tabs", ariaLabel: "Image" }, tab("Check", 0), tab("Newspaper", 1)), again)]), card, el("div", { className: "say2" }, text, button("Try another line", () => { pick = (pick + 1) % posts.length; text.value = posts[pick]; grow(); }, "link")), go("Post on X", () => `https://x.com/intent/post?text=${enc(t())}&url=${enc(url())}`, "btn main"), nets, still, device, others,
    home ? null : el("details", { className: "badge" }, el("summary", { textContent: "Put a badge in your README" }), LIVE ? el("img", { src: `/badge/${d.repo}.svg?v=${Math.round(d.usd)}`, alt: `AI tokens: ${short(d.usd)}`, height: 20 }) : null, el("code", { textContent: md, tabIndex: 0 }), LIVE ? button("Copy the badge", (b) => copy(b, md)) : null));
  draw(); return out;
}

/* ---------- Method ---------- */
const T = D.totals, K = D.model, cv = (k, l) => Math.exp(k.a + k.b * Math.log(Math.max(1, l)));
$("#lede").textContent = `We read ${num(T.commits)} commits made since January 2025 in GitHub's ${num(T.top)} most starred repos. ${num(T.signed)} carry an AI agent's mark. Most agent work carries none, so we estimate that part.`;
$("#steps").append(...[
  ["Marked commits", `Claude Code, Codex, Copilot, Cursor, Devin and others sign a commit with a co-author line, a footer, a bot account or a branch name. We leave out review and dependency bots. This comes to ${usd(T.marked)}.`],
  ["Unmarked commits", `We read up to 100 random unmarked commits per repo. A classifier trained on ${num(D.unmarked.known)} commits of known origin estimates what share agents wrote, corrected with the repo's own older commits. It never says who wrote a single commit. This adds ${usd(T.usd - T.marked)}. Repos you paste in get a quicker check that tends to come out lower.`],
  ["Model", `${pct(T.named / T.signed)} of marked commits name the model. For the rest we use what the same tool usually named that quarter. Copilot, Cursor and Devin run several makers' models, so theirs stays unknown.`],
  ["Tokens", `${num(K.commit.rows)} commits and ${num(K.squash.rows)} pull requests in ${K.sources} public repos publish the tokens they used. We take the average for a change of the same size, adjusted for the size of the codebase. Lockfiles and generated files don't count.`],
  ["Price", `Public list prices today. About ${Math.round(K.mix.claude[2] * 100)} in 100 tokens are the agent rereading its own context at the cheap cached rate.`],
].flatMap(([h, p]) => [el("dt", { textContent: h }), el("dd", { textContent: p })]));
$("#limits-l").append(...[
  ["Single repos", `On repos it had never seen, the method came within two times of the recorded tokens for ${K.commit.within2x} of ${K.commit.within2xOf}. Eight in ten fell between ${K.commit.lo.toFixed(1)} and ${K.commit.hi.toFixed(1)} times our figure. Neighbors in the ranking could easily swap places.`],
  ["Unmarked work", `The least certain part. The classifier found 84% to 91% of agent commits in repos it had never seen, and it flags some large, tidy changes by people. If it did that three times as often as we measured, this part would be ${usd(D.unmarked.sens["3"])}. It finds nothing in Linux, curl, Zig or Servo.`],
  ["OpenAI's share", `Codex rarely signs its commits. In repos that stamp every agent commit, only ${pct(K.catch.codex.caught / K.catch.codex.commits)} of Codex's carried a mark we can read, against ${pct(K.catch.claude.caught / K.catch.claude.commits)} of Claude Code's.`],
  ["What was paid", "Actual plans are private, and a flat subscription can cost far less per token."],
  ["What is missing", "Abandoned branches, failed attempts, reviews and planning. In one private repo whose owner shared six weeks of records, the real figure was $55,000 and ours was $30,500."],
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
  const pad = [8, 8, 34, 58], X = (l) => pad[3] + (Math.log10(l) / 5.1) * (w - pad[3] - pad[1]), Y = (t) => pad[0] + (1 - (Math.log10(t) - 4.4) / 4.6) * (h - pad[0] - pad[2]);
  g.font = '400 15px "Libre Franklin"'; g.fillStyle = css("--soft"); g.strokeStyle = css("--hair"); g.lineWidth = 1; g.beginPath();
  g.textAlign = "right"; g.textBaseline = "middle"; for (const [t, s] of [[1e5, "100K"], [1e6, "1M"], [1e7, "10M"], [1e8, "100M"], [1e9, "1B"]]) { g.moveTo(pad[3], Y(t)); g.lineTo(w - pad[1], Y(t)); g.fillText(s, pad[3] - 8, Y(t) + (t === 1e9 ? 5 : 0)); }
  g.textBaseline = "top"; g.textAlign = "center"; for (const [l, s] of [[1, "1"], [10, "10"], [100, "100"], [1e3, "1K"], [1e4, "10K"], [1e5, "100K"]]) g.fillText(s, Math.min(X(l), w - g.measureText(s).width / 2), h - 26); g.stroke();
  for (const [l, t, k] of K.points) { g.fillStyle = css(k ? "--dot1" : "--dot2"); g.globalAlpha = 0.5; g.beginPath(); g.arc(X(l), Y(t), 2.4, 0, 7); g.fill(); } g.globalAlpha = 1;
  for (const [k, i] of [[K.commit, 4], [K.squash, 0]]) { g.strokeStyle = css(i ? "--dot2" : "--dot1"); g.lineWidth = 2.5; g.beginPath(); g.moveTo(X(1), Y(cv(k, 1))); g.lineTo(X(8000), Y(cv(k, 8000))); g.stroke(); }
  g.fillStyle = css("--hot"); g.beginPath(); g.arc(X(L()), Y(cv(K.squash, L())), 7, 0, 7); g.fill();
}
$("#cal-cap").append(el("span", { className: "key" }, Object.assign(el("span", { className: "dot", textContent: "Single commits" }), { style: "--c:var(--dot2)" }), Object.assign(el("span", { className: "dot", textContent: "Whole pull requests" }), { style: "--c:var(--dot1)" })), "Recorded agent work, lines changed against tokens used. The lines are the averages we use.");
new ResizeObserver(scatter).observe($("#scatter")); document.fonts.ready.then(scatter);


/* ---------- Light and dark ---------- */
const theme = $("#theme"), lit = () => { theme.textContent = dark() ? "Light" : "Dark"; theme.setAttribute("aria-label", dark() ? "Switch to light" : "Switch to dark"); document.querySelectorAll("meta[name=theme-color]").forEach((m) => (m.content = css("--cover"))); scatter(); };
theme.onclick = () => { root.dataset.theme = dark() ? "day" : "night"; try { localStorage.setItem("theme", root.dataset.theme); } catch {} lit(); };
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", lit);

document.addEventListener("touchstart", () => {}, { passive: true }); // without a listener, Safari shows no pressed state
const entry = $("#entry");
if (entry) {
  const detail = JSON.parse(entry.textContent);
  get(detail.repo).d = detail;
}
$("#fallback").remove(); $("#basis").remove();
render(); lit(); attempt();
document.fonts.load('20px "League Gothic"').then(() => { fill.was = null; fill(); }); document.fonts.ready.then(fitName);
// A repo's own address, such as /openclaw/openclaw, opens on that repo, and scans it first if it is new.
function arrive() {
  const m = LIVE && location.pathname.match(/^\/([A-Za-z0-9][\w.-]*)\/([\w.-]+?)\/?$/);
  const row = m && get(m[1] + "/" + m[2]);
  if (row) return open(row.r);
  if (m) { viaLink = true; q.value = `${m[1]}/${decodeURIComponent(m[2])}`; $("#find").requestSubmit(); } else { turn++; show(ALL, true); }
}
addEventListener("popstate", () => { if (location.pathname !== at) { at = location.pathname; say(""); arrive(); } });
arrive();
