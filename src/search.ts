import { esc, estimateText, long } from "../public/check.js";
import type { Entry } from "./store";

// Only finished estimates in the published ranking make useful landing pages.
export function indexable(e: Entry) {
  return !e.added && e.starRank != null && !e.pending && e.commits > 0 &&
    e.usd > 0 && e.tokens > 0 && Number.isFinite(e.usd + e.tokens) && Number.isFinite(Date.parse(e.scannedAt));
}

export function sitemap(origin: string, ranked: Entry[]) {
  const paths = ["/", ...ranked.filter(indexable).map(e => "/" + e.repo)];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map(path => `<url><loc>${esc(origin + path)}</loc></url>`).join("\n")}
</urlset>`;
}

const prices = "We estimate tokens from the size of each change and the codebase, then apply public list prices. These estimates do not measure actual spending.";

export const homeSummary = `The ranking includes commits marked by AI agents and an estimate for unmarked work since January 2025. ${prices}`;

export function reading(ranked: Entry[], repo?: string, entry?: Entry) {
  if (!repo) return {
    heading: "Estimated AI token costs for GitHub’s most starred repos",
    summary: homeSummary,
    rows: ranked.filter(indexable).map(e => `<li><a href="/${esc(e.repo)}">${esc(e.repo)}</a> ${long(e.usd)}</li>`).join(""),
  };
  const rows = '<li><a href="/#ranking">View the full ranking</a></li>';
  if (!entry || !indexable(entry)) return { heading: repo, summary: "This repo has no published ranking estimate. " + prices, rows };
  return {
    heading: `${entry.repo}: an estimated ${long(entry.usd)} in AI tokens`,
    summary: entry.repo + estimateText(entry),
    rows,
  };
}
