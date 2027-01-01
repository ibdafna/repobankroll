import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { indexable, reading, sitemap } from "../src/search";
import type { Entry } from "../src/store";

const origin = "https://example.org";
const entry = { repo: "Some/Project", rank: 1, added: false, starRank: 10, pending: false,
  commits: 12, signed: 2, tokens: 1200000, usd: 3.45, scannedAt: "2026-12-01T12:00:00Z" } as Entry;

test("only completed ranked estimates get links and sitemap entries", () => {
  const others = [{ added: true, starRank: null }, { pending: true }, { scannedAt: "" },
    { commits: 0 }, { tokens: 0 }, { usd: 0 }].map(change => ({ ...entry, repo: "other/repo", ...change }));
  for (const e of others) expect(indexable(e)).toBe(false);
  const all = [entry, ...others];
  expect(reading(all).rows).toBe('<li><a href="/Some/Project">Some/Project</a> $3.45</li>');
  expect(sitemap(origin, all).match(/<loc>.*?<\/loc>/g)).toEqual([
    "<loc>https://example.org/</loc>", "<loc>https://example.org/Some/Project</loc>",
  ]);
  expect(reading(all, entry.repo, entry).summary).toContain("marked commits only");
});

test("the date follows the check in Los Angeles and inferred work is identified", () => {
  const d = { ...entry, scannedAt: "2026-12-01T04:00:00Z", likely: { usd: 1 } } as Entry;
  const page = reading([d], d.repo, d);
  expect(page.summary).toContain("November 30, 2026");
  expect(page.summary).toContain("marked commits and estimated unmarked work");
  expect(page.summary).toContain("1,200,000 AI tokens ($3.45 at list prices)");
});

test("ranking names cannot break markup", () => {
  const all = [{ ...entry, repo: 'some/a"><b>&' }];
  expect(reading(all).rows).not.toContain("<b>");
  expect(sitemap(origin, all)).not.toContain("<b>");
});

test("local HTML, social variants and sitemap agree without scans", async () => {
  const dir = mkdtempSync(tmpdir() + "/search-");
  const server = Bun.spawn([process.execPath, "src/server.ts"], {
    env: { HOST: "127.0.0.1", PORT: "0", DATA_DIR: dir, SCANS: "off", PUBLIC_URL: origin },
    stdout: "pipe",
  });
  try {
    const first = await server.stdout.getReader().read();
    const port = new TextDecoder().decode(first.value).match(/localhost:(\d+)/)![1];
    const get = async (path: string) => {
      const response = await fetch("http://127.0.0.1:" + port + path);
      expect(response.status).toBe(200);
      return response.text();
    };
    const home = await get("/"), xml = await get("/sitemap.xml");
    const paths = [...home.matchAll(/<li><a href="(\/[^"]+)">[^<]+<\/a> \$/g)].map(m => m[1]);
    const data = JSON.parse(home.match(/id="data" type="application\/json">(.*?)<\/script>/)![1]);
    expect(data.homeSummary).toContain("actual spending");
    expect(home).toContain(`id="estimate">${data.homeSummary}</p>`);
    expect(data.rows.filter((r: any) => !r.unlisted).map((r: any) => "/" + r.r)).toEqual(paths);
    expect(paths.length).toBeGreaterThan(0);
    expect(home).not.toContain('id="entry"');
    expect(home).toMatch(/<h1[^>]*>Estimated AI token costs/);
    expect([...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1])).toEqual(["/", ...paths].map(path => origin + path));
    expect(await get("/robots.txt")).toContain("Disallow: /api/\nSitemap: https://example.org/sitemap.xml");
    const path = paths[0], share = await get(path.toUpperCase() + "/?front=2");
    for (const page of [await get(path), share]) {
      expect(page).toContain(`rel="canonical" href="${origin + path}"`);
      expect(page).not.toContain("noindex");
      const detail = JSON.parse(page.match(/id="entry" type="application\/json">(.*?)<\/script>/)![1]);
      expect("/" + detail.repo).toBe(path);
      expect(page).toContain(`id="estimate"><a href="${path}">${detail.repo}</a>`);
      expect(page).not.toContain(`href="${paths[1]}"`);
      expect(page).toMatch(/id="estimate"><a href="[^"]+">[^<]+<\/a>[^<]*AI tokens[^<]*January 2025[^<]*actual spending/);
      const schema = JSON.parse(page.match(/application\/ld\+json">(.*?)<\/script>/)![1]);
      expect(schema.url).toBe(origin + path);
      expect(schema.about.codeRepository).toBe("https://github.com" + path);
    }
    expect(share).toContain(`property="og:url" content="${origin + path}?front=2"`);
    expect(share).toContain(`/front${path}.png?h=2&amp;v=`);
    const unknown = await get("/missing/not-scanned");
    expect(unknown).toContain('name="robots" content="noindex"');
    expect(unknown).toContain('src="/app.js?v=');
    expect(unknown).not.toContain("application/ld+json");
    expect(unknown).not.toContain('id="entry"');
  } finally {
    server.kill();
    await server.exited;
    rmSync(dir, { recursive: true, force: true });
  }
}, 30000);
