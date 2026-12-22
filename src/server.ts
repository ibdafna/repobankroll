import { scan } from "./scan";
import { addScan, getEntry, getRanked, row, TOP_COUNT } from "./store";
import { FAMILIES, model, LIKELY } from "./estimate";
import { SITE, cardSvg, homeSvg, badgeSvg, png, money } from "./card";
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
function meta(origin: string, repo?: string) {
  const all = getRanked(), e = repo ? getEntry(repo) : undefined, url = origin + (e ? "/" + e.repo : repo ? "/" + repo : "/");
  const title = e ? (e.usd > 0 ? `${e.repo}: about ${money(e.usd)} in AI coding tokens` : `${e.repo}: no AI agent's mark since 2025`) : repo ? `What did ${repo} cost in AI tokens?` : `${SITE}: GitHub's most starred repos, ranked by what they cost in AI tokens`;
  const line = e
    ? e.usd > 0 ? `Number ${e.rank.toLocaleString("en-US")} of ${all.length.toLocaleString("en-US")} repos by the AI coding tokens spent writing it since January 2025. What did yours cost?` : `No commit since January 2025 carries an agent's mark. What did yours cost?`
    : `Stars are free. Tokens are not. Paste any public GitHub repo to see what AI agents cost to write it.`;
  const img = origin + (e ? `/card/${e.repo}.png?v=${Math.round(e.usd)}` : "/card.png");
  return [`<meta property="og:type" content="website">`, `<meta property="og:site_name" content="${attr(SITE)}">`, `<meta property="og:url" content="${attr(url)}">`, `<meta property="og:title" content="${attr(title)}">`, `<meta property="og:description" content="${attr(line)}">`, `<meta property="og:image" content="${attr(img)}">`, `<meta property="og:image:width" content="1200">`, `<meta property="og:image:height" content="630">`, `<meta property="og:image:alt" content="${attr(title)}">`, `<meta name="twitter:card" content="summary_large_image">`, `<meta name="twitter:title" content="${attr(title)}">`, `<meta name="twitter:description" content="${attr(line)}">`, `<meta name="twitter:image" content="${attr(img)}">`, `<link rel="canonical" href="${attr(url)}">`].join("\n");
}
// Behind Fly the request arrives as plain http, so the address people see comes from the proxy's header, or PUBLIC_URL.
const originOf = (req: Request, url: URL) => process.env.PUBLIC_URL?.replace(/\/$/, "") ?? `${req.headers.get("x-forwarded-proto") ?? url.protocol.slice(0, -1)}://${req.headers.get("host") ?? url.host}`;
async function shell(origin: string, repo?: string) {
  html ??= await renderHtml();
  const key = origin + "|" + (repo?.toLowerCase() ?? "");
  return shells.get(key) ?? remember(shells, key, gzipSync(html.replace("<!--META-->", () => meta(origin, repo))));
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
  return (await Bun.file(pub + "index.html").text()).replaceAll("__SITE__", SITE).replace("__DATA__", () => JSON.stringify({ ...data, site: SITE }).replace(/</g, "\\u003c"));
}
const json = (d: unknown, status = 200) => Response.json(d, { status, headers: { "Cache-Control": "no-store" } });

const server = Bun.serve({
  port: +(process.env.PORT ?? 3000), hostname: process.env.HOST ?? "0.0.0.0",
  async fetch(req, srv) {
    const url = new URL(req.url), path = url.pathname;
    const HTML = { "Content-Type": "text/html; charset=utf-8", "Content-Encoding": "gzip", "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin" };
    if (path === "/") return new Response((await shell(originOf(req, url))) as any, { headers: HTML });
    // The share card social sites show, and the README badge. Both follow the latest scan.
    if (path === "/card.png") {
      const all = getRanked(), fam = FAMILIES.map((_, f) => all.reduce((a, e) => a + e.fam[f], 0)), host = originOf(req, url).replace(/^https?:\/\//, "");
      const img = cards.get("|home|" + host) ?? remember(cards, "|home|" + host, png(homeSvg({ total: all.reduce((a, e) => a + e.usd, 0), repos: all.length, top: all.slice(0, 3).map((e) => ({ repo: e.repo, usd: e.usd })), fam, host })));
      return new Response(img as any, { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600" } });
    }
    const c = path.match(/^\/(card|badge)\/([A-Za-z0-9][\w.-]{0,99})\/([\w.-]{1,100})\.(png|svg)$/);
    if (c && c[3] !== "." && c[3] !== "..") {
      const e = getEntry(`${c[2]}/${c[3]}`);
      if (c[1] === "badge" && c[4] === "svg") return new Response(badgeSvg(e ? e.usd : null), { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, max-age=3600, s-maxage=3600" } });
      if (c[1] === "card" && c[4] === "png") {
        if (!e) return new Response("Not scanned yet", { status: 404 });
        const host = originOf(req, url).replace(/^https?:\/\//, ""), key = `${e.repo}|${host}`;
        const img = cards.get(key) ?? remember(cards, key, png(cardSvg({ repo: e.repo, usd: e.usd, rank: e.rank, of: getRanked().length, fam: e.fam, host })));
        return new Response(img as any, { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600" } });
      }
    }
    if (/^\/(app\.js|style\.css|favicon\.svg|fonts\/[\w-]+\.woff2)$/.test(path)) { const f = Bun.file(pub + path.slice(1)); if (await f.exists()) return new Response(f, { headers: { "Cache-Control": path.startsWith("/fonts") ? "public, max-age=31536000, immutable" : "no-cache" } }); }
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
    if (p && !["api", "card", "badge", "fonts"].includes(p[1]) && p[2] !== "." && p[2] !== ".." && req.method === "GET") return new Response((await shell(originOf(req, url), `${p[1]}/${p[2]}`)) as any, { headers: HTML });
    return new Response("Not found", { status: 404 });
  },
});
console.log(`${SITE} on http://localhost:${server.port}, ${getRanked().length} repos`);
