import { scan } from "./scan";
import { addScan, getEntry, getRanked, row, TOP_COUNT } from "./store";
import { FAMILIES, model, LIKELY } from "./estimate";
import { SITE, HEADLINES, cardSvg, frontSvg, homeSvg, badgeSvg, png } from "./card";
import { short, long, height, compare, num } from "../public/stack.js";
import { findLikely } from "./unmarked";
import { gzipSync } from "bun";

type Job = { repo: string; state: "waiting" | "copying" | "reading" | "pricing" | "done" | "failed"; commits?: number; error?: string; checking?: boolean }; // checking: there is a figure, and branch names may still raise it
const jobs = new Map<string, Job>(), queue: Job[] = [], WORKERS = +(process.env.SCAN_WORKERS ?? 3), LATER = 25;
let running = 0, checking = 0;
const auth = process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {};
// A repo that moved keeps answering at its old name, but search refuses it, and one repo must not be ranked twice.
async function realName(repo: string): Promise<string | null> {
  const r = await fetch(`https://api.github.com/repos/${repo}`, { headers: { "User-Agent": "repobankroll", ...auth }, signal: AbortSignal.timeout(5000) }).catch(() => null);
  if (r?.status === 404) return null;
  return r?.ok ? (((await r.json().catch(() => null)) as any)?.full_name ?? repo) : repo;
}
async function pump() {
  while (running < WORKERS && queue.length) {
    const job = queue.shift()!; running++;
    let held = true; const free = () => { if (held) { held = false; running--; pump(); } };
    const store = async (raw: NonNullable<Awaited<ReturnType<typeof scan>>>) => { await addScan(raw); html = null; shells.clear(); cards.clear(); };
    (async () => {
      let shown = false;
      try {
        job.state = "copying";
        const name = await realName(job.repo), gone = "GitHub has no public repo with that name.";
        if (!name) { job.state = "failed"; job.error = gone; return; }
        job.repo = name;
        const e = getEntry(name); if (e && Date.now() - +new Date(e.scannedAt) < 86400_000) { job.state = "done"; return; }
        let one: unknown;
        const raw = await scan(name, (state, commits) => { if (!shown) { job.state = state; job.commits = commits; } }, undefined, async (r) => {
          await store(r); one = r; shown = true; job.checking = checking < LATER; job.state = "done"; free();
          if (job.checking) checking++;
          return job.checking;
        }, findLikely);
        if (!raw) { job.state = "failed"; job.error = gone; return; }
        if (raw !== one) await store(raw);
      } catch (e) { console.error(job.repo, e); if (!shown) { job.state = "failed"; job.error = "The scan did not finish. Very large repos can run out of time. Try again later."; } }
      finally { if (job.checking) checking--; job.checking = false; free(); }
    })();
  }
}
const PROXY_HEADER = ({ fly: "fly-client-ip", cloudflare: "cf-connecting-ip" } as Record<string, string>)[process.env.TRUST_PROXY ?? ""]; // TRUST_PROXY=fly or cloudflare
const recent = new Map<string, number[]>(); // address -> times of its scans in the last hour
function allowed(ip: string) {
  const now = Date.now(), t = (recent.get(ip) ?? []).filter((x) => now - x < 3600_000);
  if (t.length >= 10) return false;
  recent.set(ip, [...t, now]); return true;
}

const pub = new URL("../public/", import.meta.url).pathname;
let html: string | null = null;
const shells = new Map<string, Uint8Array>(), cards = new Map<string, Uint8Array>(); // per repo page heads and share images, cleared when the ranking changes
const remember = <T>(m: Map<string, T>, k: string, v: T) => { if (m.size > 400) m.delete(m.keys().next().value!); m.set(k, v); return v; };
const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
// What a social site shows when someone posts a link: title, line and picture, for the home page or one repo.
// `front` is the headline to show when someone posts the front page instead of the pile of bills. It has its own address, so sites keep the two apart.
function meta(origin: string, repo?: string, front?: number) {
  const all = getRanked(), e = repo ? getEntry(repo) : undefined, url = origin + (e ? "/" + e.repo : repo ? "/" + repo : "/") + (e && front ? `?front=${front}` : "");
  const title = e ? (e.usd > 0 ? `${e.repo}: an estimated ${short(e.usd)} in AI tokens` : `${e.repo}: $0 in AI tokens`) : repo ? `What did ${repo} cost in AI tokens?` : `${SITE}: what your favorite repos cost in AI tokens`;
  const pile = (usd: number) => `Stacked in $1 bills, that's ${height(usd)}${usd >= 15 ? " high" : ""}. ${compare(usd)}.`;
  const line = e
    ? e.usd > 0 ? `${pile(e.usd)} Number ${num(e.rank)} of ${num(all.length)} repos. What did yours cost?` : `No commit since January 2025 looks like an AI agent's work. What did yours cost?`
    : `Paste any public GitHub repo to see what its AI agents cost, stacked in $1 bills.`;
  const img = origin + (e ? (front ? `/front/${e.repo}.png?h=${front}&v=${Math.round(e.usd)}` : `/card/${e.repo}.png?v=${Math.round(e.usd)}`) : "/card.png?v=" + Math.round(all.reduce((x, y) => x + y.usd, 0)));
  const alt = e ? (front ? `A newspaper front page about ${e.repo}'s AI bill` : `${e.repo}'s AI bill as a pile of $1 bills: ${height(e.usd)}. ${compare(e.usd)}.`) : title;
  const tags: [string, string][] = [["og:type", "website"], ["og:site_name", SITE], ["og:url", url], ["og:title", title], ["og:description", line], ["og:image", img], ["og:image:type", "image/png"], ["og:image:width", "1200"], ["og:image:height", "630"], ["og:image:alt", alt]];
  const names: [string, string][] = [["description", line], ["twitter:card", "summary_large_image"], ["twitter:title", title], ["twitter:description", line], ["twitter:image", img], ["twitter:image:alt", alt]];
  return [...tags.map(([k, v]) => `<meta property="${k}" content="${attr(v)}">`), ...names.map(([k, v]) => `<meta name="${k}" content="${attr(v)}">`), ...(e && front ? [] : [`<link rel="canonical" href="${attr(url)}">`])].join("\n");
}
// Behind Fly the request arrives as plain http, so the address people see comes from the proxy's header, or PUBLIC_URL.
const originOf = (req: Request, url: URL) => process.env.PUBLIC_URL?.replace(/\/$/, "") ?? `${req.headers.get("x-forwarded-proto") ?? url.protocol.slice(0, -1)}://${req.headers.get("host") ?? url.host}`;
async function shell(origin: string, repo?: string, front?: number) {
  html ??= await renderHtml();
  const key = `${origin}|${repo?.toLowerCase() ?? ""}|${front ?? ""}`;
  return shells.get(key) ?? remember(shells, key, gzipSync(html.replace("<!--META-->", () => meta(origin, repo, front))));
}
async function renderHtml() {
  const all = getRanked(), sum = (f: (e: (typeof all)[0]) => number) => all.reduce((a, e) => a + f(e), 0);
  const data = {
    families: FAMILIES, rows: all.filter((e) => e.usd > 0).map(row),
    totals: { repos: all.length, top: TOP_COUNT, commits: sum((e) => e.commits), signed: sum((e) => e.signed), usd: sum((e) => e.usd), tokens: sum((e) => e.tokens), effort: sum((e) => e.effort), fam: FAMILIES.map((_, f) => sum((e) => e.fam[f])), named: sum((e) => e.named * e.signed), quiet: all.filter((e) => e.usd <= 0).length, marked: sum((e) => e.marked), likely: sum((e) => e.likely?.commits ?? 0) },
    model: { commit: model.commit, squash: model.squash, merge: model.merge, points: (model as any).points, records: (model as any).records, sources: (model as any).sources, mix: model.mix, size: model.size, catch: (model as any).catch },
    unmarked: LIKELY.meta,
    updated: all.reduce((a, e) => (e.scannedAt > a ? e.scannedAt : a), ""),
  };
  return (await Bun.file(pub + "index.html").text()).replaceAll("__SITE__", SITE).replace("__DATA__", () => JSON.stringify({ ...data, site: SITE, headlines: HEADLINES }).replace(/</g, "\\u003c"));
}
const headlineOf = (v: string | null) => (v && +v >= 1 && +v <= HEADLINES ? Math.floor(+v) : undefined); // headlines count from 1 in an address
const json = (d: unknown, status = 200) => Response.json(d, { status, headers: { "Cache-Control": "no-store" } });

const server = Bun.serve({
  port: +(process.env.PORT ?? 3000), hostname: process.env.HOST ?? "0.0.0.0",
  async fetch(req, srv) {
    const url = new URL(req.url), path = url.pathname;
    const HTML = { "Content-Type": "text/html; charset=utf-8", "Content-Encoding": "gzip", "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin" };
    if (path === "/") return new Response((await shell(originOf(req, url))) as any, { headers: HTML });
    // The images social sites show, and the README badge. All follow the latest scan.
    const PNG = { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600" }, host = originOf(req, url).replace(/^https?:\/\//, "");
    if (path === "/card.png") {
      const all = getRanked(), key = "|home|" + host;
      return new Response((cards.get(key) ?? remember(cards, key, png(homeSvg({ total: all.reduce((a, e) => a + e.usd, 0), repos: all.length, host })))) as any, { headers: PNG });
    }
    const c = path.match(/^\/(card|front|badge)\/([A-Za-z0-9][\w.-]{0,99})\/([\w.-]{1,100})\.(png|svg)$/);
    if (c && c[3] !== "." && c[3] !== ".." && (c[1] === "badge") === (c[4] === "svg")) {
      const e = getEntry(`${c[2]}/${c[3]}`);
      if (c[1] === "badge") return new Response(badgeSvg(e ? e.usd : null), { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, max-age=3600, s-maxage=3600" } });
      if (!e) return new Response("Not scanned yet", { status: 404 });
      const h = c[1] === "front" ? headlineOf(url.searchParams.get("h")) ?? 1 : 0, key = `${e.repo}|${h}|${host}`;
      const card = { repo: e.repo, usd: e.usd, rank: e.rank, of: getRanked().length, host, months: e.months.map((m) => m.reduce((a, b) => a + b, 0)) };
      return new Response((cards.get(key) ?? remember(cards, key, png(h ? frontSvg(card, h - 1) : cardSvg(card)))) as any, { headers: PNG });
    }
    if (/^\/(app\.js|stack\.js|style\.css|favicon\.svg|fonts\/[\w-]+\.woff2)$/.test(path)) { const f = Bun.file(pub + path.slice(1)); if (await f.exists()) return new Response(f, { headers: { "Cache-Control": path.startsWith("/fonts") ? "public, max-age=31536000, immutable" : "no-cache" } }); }
    const m = path.match(/^\/api\/(repo|scan)\/([A-Za-z0-9][\w.-]{0,99})\/([\w.-]{1,100})$/);
    if (m && m[3] !== "." && m[3] !== "..") {
      const repo = `${m[2]}/${m[3]}`, key = repo.toLowerCase();
      if (m[1] === "repo") { const e = getEntry(repo); return e ? json(e) : json({ error: "Not scanned yet." }, 404); }
      const job = jobs.get(key);
      if (req.method === "GET") return job ? json({ ...job, ahead: queue.indexOf(job) + 1 }) : json({ error: "No scan has been asked for." }, 404);
      if (req.method === "POST") {
        const known = getEntry(repo);
        if (known && Date.now() - +new Date(known.scannedAt) < 86400_000) return json({ repo: known.repo, state: "done" });
        if (job && !["done", "failed"].includes(job.state)) return json(job);
        if (queue.length >= 200) return json({ error: "Many scans are waiting. Try again in a few minutes." }, 503);
        // Trust only the header the proxy in front sets: a visitor can send any header, and a forged one would dodge the limit.
        const ip = (PROXY_HEADER && req.headers.get(PROXY_HEADER)) || srv.requestIP(req)?.address || "";
        if (!allowed(ip)) return json({ error: "That is ten scans in an hour. Try again later." }, 429);
        const j: Job = { repo: known?.repo ?? repo, state: "waiting" }; jobs.set(key, j); queue.push(j); pump();
        return json(j, 202);
      }
    }
    // A repo's own address, such as /openclaw/openclaw: the page opens on that repo, and posting the link shows its card.
    const p = path.match(/^\/([A-Za-z0-9][\w.-]{0,99})\/([\w.-]{1,100})\/?$/);
    if (p && !["api", "card", "front", "badge", "fonts"].includes(p[1]) && p[2] !== "." && p[2] !== ".." && req.method === "GET") return new Response((await shell(originOf(req, url), `${p[1]}/${p[2]}`, headlineOf(url.searchParams.get("front")))) as any, { headers: HTML });
    return new Response("Not found", { status: 404 });
  },
});
console.log(`${SITE} on http://localhost:${server.port}, ${getRanked().length} repos`);
