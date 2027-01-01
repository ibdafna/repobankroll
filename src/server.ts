import { scan } from "./scan";
import { addScan, getEntry, getRanked, isRanked, row, TOP_COUNT } from "./store";
import { FAMILIES, model, LIKELY, runningUsd } from "./estimate";
import { SITE, HEADLINES, cardSvg, frontSvg, homeSvg, blankSvg, badgeSvg, png } from "./card";
import { short, long, inWords, payee, num } from "../public/check.js";
import { findLikely, classifier } from "./unmarked";
import { TooBig, LIMITS, type Spent } from "./limits";
import { logLine } from "./log";
import { SINCE, run } from "./git";
import { homeSummary, indexable, reading, sitemap } from "./search";
import { elsewhere } from "./home";
import { gzipSync, gunzipSync } from "bun";

// One visitor's scan, and what the page shows while it runs. Everything below `ip` stays here.
type Job = {
  repo: string; state: "waiting" | "copying" | "pricing" | "checking" | "done" | "failed"; // pricing: the signed commits; checking: the unsigned ones
  commits?: number; eta?: number;                   // how many commits, by GitHub's count and then our own; about how many seconds the scan takes
  signed?: number; priced?: number; usd?: number;   // commits an agent signed, how many have a price, and what those come to
  share?: number;                                   // how far the copying or the checking is, 0 to 1
  why?: "missing" | "big"; error?: string; recheck?: boolean; // recheck: there is a figure, and branch names may still change it
  refresh?: boolean;                                // nobody asked for it: a saved figure is a day old and is checked again in the background
  spent: Spent; ip?: string; asked: number; began?: number; read?: number; facts?: Promise<void>; info?: any;
};
const jobs = new Map<string, Job>(), queue: Job[] = [], WORKERS = +(process.env.SCAN_WORKERS ?? 2), LATER = 2; // LATER: copies kept at once for a second look, on top of the scans
const OPEN = process.env.SCANS !== "off", HOURLY = +(process.env.SCANS_PER_HOUR ?? 1500); // SCANS=off stops new scans and leaves the rest of the site up
let running = 0, rechecks = 0; const active = new Set<Job>();
const auth = process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {};
const github = (path: string) => fetch("https://api.github.com/repos/" + path, { headers: { "User-Agent": "repobankroll", ...auth }, signal: AbortSignal.timeout(5000) }).catch(() => null);
const fail = (job: Job, why: Job["why"], error: string) => { job.state = "failed"; job.why = why; job.error = error; };
const over = (job: Job) => ["done", "failed"].includes(job.state);
// What GitHub knows before we copy anything: whether the repo is there, its name today, and how many commits it has since January 2025. So a wrong
// name or a repo we can't read is refused in about a second. A repo that moved keeps answering at its old name, but search refuses it, and one repo must not be ranked twice.
async function lookUp(job: Job) {
  const [r, c] = await Promise.all([github(job.repo), github(`${job.repo}/commits?since=${SINCE}T00:00:00Z&per_page=1`)]);
  const d = r?.ok ? ((await r.json().catch(() => null)) as any) : null;
  if (r?.status === 404 || d?.private) fail(job, "missing", `GitHub has no public repo called ${job.repo}. Check the spelling. We can't read private repos.`);
  if (over(job)) { await c?.body?.cancel(); return drop(job); } // and nothing GitHub told us goes in the answer: our key may see more than the visitor
  if (d?.full_name) { job.repo = d.full_name; job.info = d; }
  if (c?.ok) {
    job.commits = +(c.headers.get("link")?.match(/[?&]page=(\d+)>; rel="last"/)?.[1] ?? ((await c.json().catch(() => [])) as any[]).length); job.eta = guess(job.commits);
    if (job.commits > LIMITS.commits && !over(job)) fail(job, "big", `We stop at ${LIMITS.commits.toLocaleString("en-US")} commits since January 2025.`);
  } else await c?.body?.cancel();
  if (over(job)) drop(job);
}
const drop = (job: Job) => { const i = queue.indexOf(job); if (i >= 0) { queue.splice(i, 1); note(job); } forget(job); }; // one that had already started is noted where it ends
const forget = (job: Job) => setTimeout(() => { for (const [k, j] of jobs) if (j === job) jobs.delete(k); }, 3600_000).unref();
// About how long a scan takes, from its number of commits: small ones are mostly overhead, giants slow down. `pace` is how this server has been doing against that.
let pace = 1;
const usual = (commits: number) => 1.5 + commits / 800 + Math.max(0, commits - 15_000) / 400, guess = (commits: number) => Math.round(Math.min(LIMITS.minutes * 60, usual(commits) * pace));
function pump() {
  while (running < WORKERS) {
    const i = queue.findIndex((j) => (j.refresh ? !running : ![...active].some((a) => a.ip === j.ip && !a.refresh))); if (i < 0) return; // one at a time for each visitor, so nobody holds every slot. A refresh waits until nothing else runs
    const [job] = queue.splice(i, 1); running++; active.add(job);
    let held = true; const free = () => { if (held) { held = false; running--; active.delete(job); pump(); } };
    const store = async (raw: NonNullable<Awaited<ReturnType<typeof scan>>>) => { await addScan(raw); for (const m of [shells, strangers, cards]) for (const k of m.keys()) if (k.toLowerCase().includes(raw.repo.toLowerCase())) m.delete(k); };
    (async () => {
      let shown = false;
      try {
        job.state = "copying"; job.began = Date.now();
        await job.facts; if (over(job)) return;
        const e = getEntry(job.repo); if (isRanked(job.repo) || (e && fresh(e))) { job.state = "done"; return; }
        let one: unknown;
        const raw = await scan(job.repo, {
          spent: job.spent,
          copying: (x) => { job.share = Math.max(job.share ?? 0, x); },
          found: (commits, signed) => { job.commits = commits; job.signed = signed; job.priced = job.usd = 0; job.share = 1; job.state = "pricing"; job.read = Date.now(); },
          sized: (batch, r) => { job.priced! += batch.length; job.usd! += runningUsd(r, batch); },
          checking: (x) => { job.state = "checking"; job.share = x; },
        }, undefined, async (r) => {
          await store(r); one = r; shown = true; job.recheck = !!r.pending && rechecks < LATER; job.state = "done";
          if (job.commits) pace = Math.min(5, Math.max(0.3, pace * 0.8 + 0.2 * ((Date.now() - job.began!) / 1000 / usual(job.commits))));
          free(); note(job);
          if (job.recheck) rechecks++;
          return job.recheck;
        }, findLikely, job.info && { stars: job.info.stargazers_count ?? 0, lang: job.info.language ?? null, about: job.info.description ?? null });
        if (!raw) return fail(job, "missing", `GitHub has no public repo called ${job.repo}. Check the spelling. We can't read private repos.`);
        if (raw !== one) await store(raw);
      } catch (e) {
        logLine(`${job.repo} ${String(e).slice(0, 300)}`); console.error(job.repo, e); if (shown) return;
        if (e instanceof TooBig) fail(job, "big", "It ran past what one scan may use here."); else fail(job, undefined, "The scan didn't finish. Try again in a few minutes.");
      }
      finally { if (job.recheck) rechecks--; job.recheck = false; free(); forget(job); if (!shown) note(job); }
    })();
  }
}
// One line a scan for the log: how long it waited, copied and priced. Never who asked for it.
function note(job: Job) {
  const s = (a?: number, b?: number) => (a && b ? ((b - a) / 1000).toFixed(1) + "s" : "-"), now = Date.now();
  logLine(`scan ${job.repo} ${job.refresh ? "refresh" : "pasted"}: ${job.state}${job.why ? " (" + job.why + ")" : ""}, ${job.commits ?? "?"} commits, waited ${s(job.asked, job.began ?? now)}, copied ${s(job.began, job.read ?? now)}, priced ${s(job.read, now)}${Object.entries(job.spent).map(([k, v]) => `, ${k} ${v.toFixed(1)}s`).join("")}`);
}
// What the page is told. ahead: scans that finish or start before this one; wait: about how many seconds until it starts.
function tell(job: Job) {
  const { spent, ip, asked, began, read, facts, info, refresh, ...open } = job; if (job.state !== "waiting") return open;
  const i = queue.indexOf(job), left = [...active].map((j) => Math.max(1, (j.eta ?? 10) - (Date.now() - (j.began ?? Date.now())) / 1000)), before = queue.slice(0, Math.max(0, i)).map((j) => j.eta ?? 10);
  return { ...open, ahead: i + active.size, wait: Math.round([...left, ...before].reduce((a, x) => a + x, 0) / WORKERS) };
}
const PROXY_HEADER = ({ fly: "fly-client-ip", cloudflare: "cf-connecting-ip" } as Record<string, string>)[process.env.TRUST_PROXY ?? ""]; // TRUST_PROXY=fly or cloudflare
// How often something may happen in a window of time, for each address. Old entries are swept, so a flood of addresses can't fill memory.
function limiter(max: number, ms: number) {
  const seen = new Map<string, { n: number; from: number }>();
  setInterval(() => { for (const [k, v] of seen) if (Date.now() - v.from >= ms) seen.delete(k); }, Math.min(ms, 300_000)).unref();
  return (k: string) => { const now = Date.now(), v = seen.get(k); if (!v || now - v.from >= ms) { seen.set(k, { n: 1, from: now }); return true; } return ++v.n <= max; };
}
const mayScan = limiter(10, 3600_000), mayRefresh = limiter(10, 3600_000), anyoneMayScan = limiter(HOURLY, 3600_000), anyoneMayRefresh = limiter(HOURLY / 2, 3600_000), // so refreshes always leave half for new repos
  mayDraw = limiter(120, 60_000), mayBuild = limiter(120, 60_000);
// Trust only the header the proxy in front sets: a visitor can send any header, and a forged one would dodge the limits.
// One home or server usually holds a whole /64 of IPv6 addresses, so those count as one.
export function addressOf(ip: string) {
  if (!ip.includes(":") || ip.startsWith("::ffff:")) return ip;
  const [a, b] = ip.split("::"), left = a ? a.split(":") : [], right = b ? b.split(":") : [];
  return [...left, ...(b === undefined ? [] : Array(Math.max(0, 8 - left.length - right.length)).fill("0")), ...right].slice(0, 4).map((x) => parseInt(x, 16).toString(16)).join(":");
}
// Whether a saved figure can stand without a new scan. We scan the ranked repos ourselves. One whose branch names were never read, because the
// server restarted or too many others were waiting, is due again soon.
const BOOT = Date.now(), fresh = (e: { added: boolean; scannedAt: string; pending: boolean }) => { const at = +new Date(e.scannedAt); return !e.added || Date.now() - at < (e.pending ? (at < BOOT ? 0 : 600_000) : 86400_000); };
// Images are drawn off the main thread, two at a time, and only for repos we have a figure for. When many ask for the same one at once, it is drawn once.
const underway = new Map<string, Promise<Uint8Array | null>>();
function image(key: string, svg: () => string) {
  const has = cards.get(key) ?? underway.get(key); if (has) return has;
  const p = draw(svg).then((img) => img && remember(cards, key, img)).finally(() => underway.delete(key)); underway.set(key, p); return p;
}
let drawing = 0; const line: (() => void)[] = [];
async function draw(svg: () => string) {
  if (drawing >= 2) { if (line.length >= 60) return null; await new Promise<void>((r) => line.push(r)); } else drawing++;
  try { return await png(svg()); } finally { const n = line.shift(); if (n) n(); else drawing--; }
}

const pub = new URL("../public/", import.meta.url).pathname;
let html: Promise<string> | null = null;
const shells = new Map<string, Uint8Array>(), cards = new Map<string, Uint8Array>(); // per repo page heads and share images, cleared when the ranking changes
const strangers = new Map<string, Uint8Array>(); // pages of repos we have no figure for: anyone can ask for any number, so they never push out the others
const remember = <T>(m: Map<string, T>, k: string, v: T, most = 600) => { if (m.size > most) m.delete(m.keys().next().value!); m.set(k, v); return v; };
const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
// What a social site shows when someone posts a link: title, line and picture, for the home page or one repo.
// `front` is the headline to show when someone posts the front page instead of the check. It has its own address, so sites keep the two apart.
function meta(origin: string, repo?: string, front?: number) {
  const all = getRanked(), e = repo ? getEntry(repo) : undefined, canonical = origin + (repo ? "/" + (e?.repo ?? repo) : "/"), url = canonical + (e && front ? `?front=${front}` : "");
  const title = e ? (e.usd > 0 ? `${e.repo}: an estimated ${short(e.usd)} in AI tokens` : `${e.repo}: $0 in AI tokens`) : repo ? `What did ${repo} cost in AI tokens?` : `${SITE}: what your favorite repos cost in AI tokens`;
  const line = e
    ? e.usd > 0 && front ? `AI agents have run up an estimated ${long(e.usd)} on ${e.repo} since January 2025. What would your repo's headline say?` : e.usd > 0 ? `${sentence(inWords(e.usd))}, to ${payee(FAMILIES, e.fam)}, for its AI tokens since January 2025. ${!e.added ? `Number ${num(e.rank)} of ${num(all.length)} repos. ` : e.rank <= all.length ? `That would be number ${num(e.rank)} among GitHub's top ${num(all.length)}. ` : ""}What did yours cost?` : `We found no sign of an AI agent since January 2025. What did yours cost?`
    : `Paste any public GitHub repo to see what its AI agents cost, written out as a check.`;
  const img = origin + (e ? (front ? `/front/${e.repo}.png?h=${front}&v=${Math.round(e.usd)}` : `/card/${e.repo}.png?v=${Math.round(e.usd)}`) : repo ? "/blank.png" : "/card.png?v=" + Math.round(all.reduce((x, y) => x + y.usd, 0)));
  const alt = e ? (front ? `A newspaper front page about ${e.repo}'s AI bill` : `A check from ${e.repo} for ${long(e.usd)}, an estimate of what its AI tokens cost`) : repo ? "A blank check that asks what this repo cost" : `A check for ${long(all.reduce((x, y) => x + y.usd, 0))}, an estimate of what the AI tokens behind GitHub's ${num(all.length)} top repos cost`;
  const tags: [string, string][] = [["og:type", "website"], ["og:site_name", SITE], ["og:url", url], ["og:title", title], ["og:description", line], ["og:image", img], ["og:image:type", "image/png"], ["og:image:width", "1200"], ["og:image:height", "630"], ["og:image:alt", alt]];
  const page = reading(all, repo, e), publish = !repo || (e && indexable(e));
  const schema = { "@context": "https://schema.org", "@type": repo ? "WebPage" : "CollectionPage",
    url: canonical, name: page.heading, description: page.summary,
    ...(e && { about: { "@type": "SoftwareSourceCode", name: e.repo, codeRepository: "https://github.com/" + e.repo } }) };
  const names: [string, string][] = [["description", publish ? page.summary : line], ["twitter:card", "summary_large_image"], ["twitter:title", title], ["twitter:description", line], ["twitter:image", img], ["twitter:image:alt", alt]];
  const head = [...tags.map(([k, v]) => `<meta property="${k}" content="${attr(v)}">`), ...names.map(([k, v]) => `<meta name="${k}" content="${attr(v)}">`),
    `<link rel="canonical" href="${attr(canonical)}">`,
    publish ? `<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, "\\u003c")}</script>` : '<meta name="robots" content="noindex">',
  ].join("\n");
  // A ranked deep link opens even when a crawler or browser cannot fetch /api/.
  const detail = publish && e ? `<script id="entry" type="application/json">${JSON.stringify(e).replace(/</g, "\\u003c")}</script>` : "";
  const summary = publish && e ? `<a href="/${attr(e.repo)}">${attr(e.repo)}</a>${attr(page.summary.slice(e.repo.length))}` : attr(page.summary);
  return { ...page, head, detail, summary, title: attr(title) };
}
// Behind Fly the request arrives as plain http, so the address people see comes from the proxy's header, or PUBLIC_URL.
const originOf = (req: Request, url: URL) => process.env.PUBLIC_URL?.replace(/\/$/, "") ?? `${req.headers.get("x-forwarded-proto") ?? url.protocol.slice(0, -1)}://${req.headers.get("host") ?? url.host}`;
async function shell(ip: string, origin: string, repo?: string, front?: number) { // null: this visitor asks for too many new ones
  const key = `${origin}|${repo?.toLowerCase() ?? ""}|${front ?? ""}`, body = await (html ??= renderHtml()); // awaited first, so many asking for one new page at once build it once
  const has = shells.get(key) ?? strangers.get(key); if (has) return has; if (!mayBuild(ip)) return null;
  const known = !repo || getEntry(repo), m = meta(origin, repo, front);
  const page = body.replace(/<title>[^<]*/, () => "<title>" + m.title)
    .replace("<!--META-->", () => m.head).replace("<!--HEADING-->", () => attr(m.heading))
    .replace("<!--DETAIL-->", () => m.detail).replace("<!--SUMMARY-->", () => m.summary).replace("<!--ROWS-->", () => m.rows);
  return remember(known ? shells : strangers, key, gzipSync(page), known ? 600 : 60);
}
async function renderHtml() {
  const all = getRanked(), sum = (f: (e: (typeof all)[0]) => number) => all.reduce((a, e) => a + f(e), 0);
  const data = {
    families: FAMILIES, homeSummary,
    rows: all.filter((e) => e.usd > 0).map(e => indexable(e) ? row(e) : { ...row(e), unlisted: true }),
    totals: { repos: all.length, top: TOP_COUNT, commits: sum((e) => e.commits), signed: sum((e) => e.signed), usd: sum((e) => e.usd), tokens: sum((e) => e.tokens), effort: sum((e) => e.effort), fam: FAMILIES.map((_, f) => sum((e) => e.fam[f])), months: all.reduce((a: number[], e) => { perMonth(e.months).forEach((v, i) => (a[i] = (a[i] ?? 0) + Math.round(v))); return a; }, []), named: sum((e) => e.named * e.signed), quiet: all.filter((e) => e.usd <= 0).length, marked: sum((e) => e.marked), likely: sum((e) => e.likely?.commits ?? 0) },
    model: { commit: model.commit, squash: model.squash, merge: model.merge, points: (model as any).points, records: (model as any).records, sources: (model as any).sources, mix: model.mix, size: model.size, catch: (model as any).catch },
    unmarked: LIKELY.meta,
    updated: all.reduce((a, e) => (e.scannedAt > a ? e.scannedAt : a), ""),
  };
  return (await Bun.file(pub + "index.html").text())
    .replaceAll("__SITE__", SITE)
    .replace('href="/style.css"', `href="/style.css?v=${FILES.get("/style.css")?.v ?? ""}"`)
    .replace('src="/app.js"', `src="/app.js?v=${FILES.get("/app.js")?.v ?? ""}"`)
    .replace("__DATA__", () => JSON.stringify({ ...data, site: SITE, headlines: HEADLINES }).replace(/</g, "\\u003c"));
}
const sentence = (t: string) => t[0].toUpperCase() + t.slice(1), dated = (iso: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/Los_Angeles", dateStyle: "long" }), perMonth = (m: number[][]) => m.map((x) => x.reduce((a, b) => a + b, 0));
const headlineOf = (v: string | null) => (v && +v >= 1 && +v <= HEADLINES ? Math.floor(+v) : undefined); // headlines count from 1 in an address
const json = (d: unknown, status = 200) => Response.json(d, { status, headers: { "Cache-Control": "no-store" } });

// Pages are kept zipped. The few visitors that can't read that, mostly small preview bots, get them plain.
const html200 = (req: Request, b: Uint8Array, h: Record<string, string>) => { if (/\bgzip\b|\*/.test(req.headers.get("accept-encoding") ?? "")) return new Response(b as any, { headers: h }); const { "Content-Encoding": _, ...plain } = h; return new Response(gunzipSync(b as any) as any, { headers: plain }); };
// The page's own files, kept in memory: a busy or cold disk must not hold up a visitor.
const FILES = new Map<string, { body: Uint8Array; type: string; v: string }>();
for (const n of new Bun.Glob("**/*.{js,css,svg,woff2}").scanSync(pub)) { const f = Bun.file(pub + n), body = await f.bytes(); FILES.set("/" + n, { body, type: f.type, v: Bun.hash(body).toString(36).slice(0, 8) }); }
// If the site ever stands still, the log says for how long, what was going on, and whether it was computing, waiting for the disk, or not being run at all.
let tick = performance.now(), used = process.resourceUsage();
setInterval(() => {
  const now = performance.now(), late = now - tick - 250, u = process.resourceUsage();
  if (late > 700) logLine(`stood still ${(late / 1000).toFixed(1)}s: ${((u.userCPUTime + u.systemCPUTime - used.userCPUTime - used.systemCPUTime) / 1e6).toFixed(1)}s computing, ${u.majorPageFault - used.majorPageFault} reads from disk to memory, ${u.involuntaryContextSwitches - used.involuntaryContextSwitches} times put aside; ${[...jobs.values()].filter((j) => !over(j) || j.recheck).map((j) => `${j.repo} ${j.state}${j.recheck ? ", second look" : ""}`).join("; ") || "no scans"}`);
  tick = now; used = u;
}, 250).unref();
// The first use of git and of the classifier reads them from a cold disk. That happens here, before anyone is waiting.
if (OPEN) { const g = await run(["git", "version"]); if (g.code) console.error("git doesn't start:", g.err); await classifier(); }

const server = Bun.serve({
  port: +(process.env.PORT ?? 3000), hostname: process.env.HOST ?? "0.0.0.0", development: false,
  idleTimeout: 255, // seconds, the most there is. The proxy in front keeps connections for later, and one we close just as it is used again is a 502 for a visitor
  error(e) { console.error(e); return new Response("Something went wrong here. Try again in a minute.", { status: 500 }); },
  async fetch(req, srv) {
    const url = new URL(req.url), path = url.pathname;
    const home = elsewhere(url, process.env.PUBLIC_URL); if (home) return new Response(null, { status: ["GET", "HEAD"].includes(req.method) ? 301 : 308, headers: { Location: home, "Cache-Control": "public, max-age=3600" } });
    const HTML = { "Content-Type": "text/html; charset=utf-8", "Content-Encoding": "gzip", "Vary": "Accept-Encoding", "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin",
      "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" };
    const ip = addressOf((PROXY_HEADER && req.headers.get(PROXY_HEADER)) || srv.requestIP(req)?.address || ""), busy = (s: number) => new Response("Too many requests. Try again in a minute.", { status: s, headers: { "Retry-After": "60", "Cache-Control": "no-store" } });
    const page = async (repo?: string, front?: number) => { const b = await shell(ip, originOf(req, url), repo, front); return b ? html200(req, b, HTML) : busy(429); };
    if (path === "/") return page();
    // The images social sites show, and the README badge. All follow the latest scan.
    const PNG = { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600" }, host = originOf(req, url).replace(/^https?:\/\//, "");
    if (path === "/card.png") {
      const all = getRanked(), key = "|home|" + host; if (!cards.has(key) && !underway.has(key) && !mayDraw(ip)) return busy(429);
      const img = await image(key, () => homeSvg({ total: all.reduce((a, e) => a + e.usd, 0), repos: all.length, host, payee: payee(FAMILIES, FAMILIES.map((_, f) => all.reduce((a, e) => a + e.fam[f], 0))), commits: all.reduce((a, e) => a + e.commits, 0), tokens: all.reduce((a, e) => a + e.tokens, 0), date: dated(all.reduce((a, e) => (e.scannedAt > a ? e.scannedAt : a), "")),
        months: all.reduce((a: number[], e) => { perMonth(e.months).forEach((v, i) => (a[i] = (a[i] ?? 0) + v)); return a; }, []) }));
      return img ? new Response(img as any, { headers: PNG }) : busy(503);
    }
    if (path === "/blank.png") { const img = await image("|blank|" + host, () => blankSvg(host)); return img ? new Response(img as any, { headers: PNG }) : busy(503); }
    const c = path.match(/^\/(card|front|badge)\/([A-Za-z0-9][\w.-]{0,99})\/([\w.-]{1,100})\.(png|svg)$/);
    if (c && c[3] !== "." && c[3] !== ".." && (c[1] === "badge") === (c[4] === "svg")) {
      const e = getEntry(`${c[2]}/${c[3]}`);
      if (c[1] === "badge") return new Response(badgeSvg(e ? e.usd : null), { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, max-age=3600, s-maxage=3600" } });
      if (!e) return new Response("Not scanned yet", { status: 404 });
      const h = c[1] === "front" ? headlineOf(url.searchParams.get("h")) ?? 1 : 0, key = `${e.repo}|${h}|${e.usd}|${e.rank}|${host}`;
      const card = { repo: e.repo, usd: e.usd, rank: e.rank, of: getRanked().length, pasted: e.added, host, months: perMonth(e.months), payee: payee(FAMILIES, e.fam), commits: e.commits, tokens: e.tokens, date: dated(e.scannedAt) };
      if (!cards.has(key) && !underway.has(key) && !mayDraw(ip)) return busy(429);
      const img = await image(key, () => (h ? frontSvg(card, h - 1) : cardSvg(card)));
      return img ? new Response(img as any, { headers: PNG }) : busy(503);
    }
    const f = FILES.get(path); if (f) { return new Response(f.body as any, { headers: { "Content-Type": f.type, "Cache-Control": path.startsWith("/fonts") ? "public, max-age=31536000, immutable" : "no-cache" } }); }
    if (path === "/sitemap.xml") return new Response(sitemap(originOf(req, url), getRanked()), { headers: { "Content-Type": "application/xml; charset=utf-8" } });
    if (path === "/robots.txt") return new Response(`User-agent: *\nDisallow: /api/\nSitemap: ${originOf(req, url)}/sitemap.xml\n`); // search engines run a page's code, and must not start scans
    const m = path.match(/^\/api\/(repo|scan)\/([A-Za-z0-9][\w.-]{0,99})\/([\w.-]{1,100})$/);
    if (m && m[3] !== "." && m[3] !== "..") {
      const repo = `${m[2]}/${m[3]}`, key = repo.toLowerCase();
      if (m[1] === "repo") { const e = getEntry(repo); return e ? json(e) : json({ error: "Not scanned yet." }, 404); }
      const job = jobs.get(key);
      if (req.method === "GET") return job ? json(tell(job)) : json({ error: "No scan has been asked for." }, 404);
      if (req.method === "POST") {
        // Another site could make its visitors' browsers ask for scans, each from an address of its own.
        if (!["same-origin", "none", null].includes(req.headers.get("sec-fetch-site"))) return json({ error: "Scans start on this site only." }, 403);
        if (job && (!over(job) || job.recheck)) return json(tell(job)); // also while there is a figure that may still change
        const known = getEntry(repo);
        if (known && fresh(known)) return json({ repo: known.repo, state: "done" });
        if (!OPEN) return json({ error: "New scans are paused for now. Every repo already scanned still works." }, 503);
        // Opening a repo with an old figure asks for a refresh. The visitor didn't ask for a scan, so it never counts against theirs: when there are enough already, the old figure stands.
        const refresh = !!known, mine = [...jobs.values()].filter((j) => j.ip === ip && !over(j) && !!j.refresh === refresh).length;
        if (refresh && (mine || queue.length >= 20 || !mayRefresh(ip) || !anyoneMayRefresh("all") || !anyoneMayScan("all"))) return json({ repo: known.repo, state: "done" });
        if (queue.length >= 200) return json({ error: "Many scans are waiting. Try again in a few minutes." }, 503);
        if (!refresh && mine >= 2) return json({ error: "Two of your scans are still running. Try again when one is done." }, 429);
        if (!refresh && !mayScan(ip)) return json({ error: "That is ten scans in an hour. Try again later." }, 429);
        if (!refresh && !anyoneMayScan("all")) return json({ error: "Many people are scanning right now. Try again in a few minutes." }, 503);
        const j: Job = { repo: known?.repo ?? repo, state: "waiting", ip, refresh, asked: Date.now(), spent: {} }; jobs.set(key, j); j.facts = lookUp(j).catch((e) => console.error(j.repo, "not looked up:", String(e))); const at = refresh ? -1 : queue.findIndex((x) => x.refresh); if (at < 0) queue.push(j); else queue.splice(at, 0, j); pump(); // what someone pasted goes before every refresh
        await Promise.race([j.facts, Bun.sleep(1500)]); // so the first answer already says how big it is, or that it can't be read
        return json(tell(j), 202);
      }
    }
    // A repo's own address, such as /openclaw/openclaw: the page opens on that repo, and posting the link shows its card.
    const p = path.match(/^\/([A-Za-z0-9][\w.-]{0,99})\/([\w.-]{1,100})\/?$/);
    if (p && !["api", "card", "front", "badge", "fonts"].includes(p[1]) && p[2] !== "." && p[2] !== ".." && ["GET", "HEAD"].includes(req.method)) return page(`${p[1]}/${p[2]}`, headlineOf(url.searchParams.get("front")));
    return new Response("Not found", { status: 404 });
  },
});
logLine(`${SITE} on http://localhost:${server.port}, ${getRanked().length} repos`);
