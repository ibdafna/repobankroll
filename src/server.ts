import { scan } from "./scan";
import { addScan, getEntry, getRanked, row, TOP_COUNT } from "./store";
import { FAMILIES, model } from "./estimate";
import { gzipSync } from "bun";

type Job = { repo: string; state: "waiting" | "copying" | "reading" | "pricing" | "done" | "failed"; commits?: number; error?: string };
const jobs = new Map<string, Job>(), queue: Job[] = [];
let running = 0;
async function pump() {
  while (running < 2 && queue.length) {
    const job = queue.shift()!; running++;
    (async () => {
      try {
        const raw = await scan(job.repo, (state, commits) => { job.state = state; job.commits = commits; });
        if (!raw) { job.state = "failed"; job.error = "GitHub has no public repo with that name."; return; }
        await addScan(raw); page = null; job.state = "done";
      } catch (e) { console.error(job.repo, e); job.state = "failed"; job.error = "The scan did not finish. Very large repos can run out of time. Try again later."; }
      finally { running--; pump(); }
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
let page: Uint8Array | null = null;
async function render() {
  const all = getRanked(), sum = (f: (e: (typeof all)[0]) => number) => all.reduce((a, e) => a + f(e), 0);
  const data = {
    families: FAMILIES, rows: all.filter((e) => e.signed > 0).map(row),
    totals: { repos: all.length, top: TOP_COUNT, commits: sum((e) => e.commits), signed: sum((e) => e.signed), usd: sum((e) => e.usd), tokens: sum((e) => e.tokens), effort: sum((e) => e.effort), fam: FAMILIES.map((_, f) => sum((e) => e.fam[f])), named: sum((e) => e.named * e.signed), quiet: all.filter((e) => !e.signed).length },
    model: { commit: model.commit, squash: model.squash, merge: model.merge, points: (model as any).points, records: (model as any).records, sources: (model as any).sources, mix: model.mix, size: model.size, catch: (model as any).catch },
    updated: all.reduce((a, e) => (e.scannedAt > a ? e.scannedAt : a), ""),
  };
  const html = (await Bun.file(pub + "index.html").text()).replace("__DATA__", () => JSON.stringify(data).replace(/</g, "\\u003c"));
  return gzipSync(html);
}
const json = (d: unknown, status = 200) => Response.json(d, { status, headers: { "Cache-Control": "no-store" } });

const server = Bun.serve({
  port: +(process.env.PORT ?? 3000), hostname: process.env.HOST ?? "0.0.0.0",
  async fetch(req, srv) {
    const url = new URL(req.url), path = url.pathname;
    if (path === "/") {
      page ??= await render();
      return new Response(page as any, { headers: { "Content-Type": "text/html; charset=utf-8", "Content-Encoding": "gzip", "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin" } });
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
        if (queue.length >= 50) return json({ error: "Many scans are waiting. Try again in a few minutes." }, 503);
        // Trust only the header the proxy in front sets: a visitor can send any header, and a forged one would dodge the limit.
        const ip = (PROXY_HEADER && req.headers.get(PROXY_HEADER)) || srv.requestIP(req)?.address || "";
        if (!allowed(ip)) return json({ error: "That is ten scans in an hour. Try again later." }, 429);
        const j: Job = { repo: known?.repo ?? repo, state: "waiting" }; jobs.set(key, j); queue.push(j); pump();
        return json(j, 202);
      }
    }
    return new Response("Not found", { status: 404 });
  },
});
console.log(`Costbasis on http://localhost:${server.port}, ${getRanked().length} repos`);
