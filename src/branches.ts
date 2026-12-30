// Squashing a pull request drops its branch name from git, and with it the only mark some tools leave. GitHub still shows it.
import { toolOfBranchName } from "./detect";
import { check } from "./limits";

const API = "https://api.github.com/search/issues", GAP = process.env.GITHUB_TOKEN ? 2200 : 6200; // 30 searches a minute with a token, 10 without, and bursts are punished
export const PREFIXES = ["codex/", "claude/", "cursor/", "copilot/", "devin/"];
export type Pulls = Record<string, Record<number, string>>; // repo in lower case -> pull request -> tool

// The quick way, which needs a key: ask for exactly the pull requests a repo's unmarked commits name, 100 at a time and four at once. It takes a
// second or two where search takes minutes, so it is done before a visitor sees a figure. null: not possible now, so search has to do it after all.
export async function branchesOf(repo: string, prs: number[]): Promise<Record<number, string> | null> {
  prs = prs.filter((n) => n < 2 ** 31); // GitHub refuses the whole question over one number it can't hold, and anyone can write one in a commit
  if (!process.env.GITHUB_TOKEN || prs.length > 5000) return null; // 50 questions at most, so nobody can use up the key's hourly allowance with a made-up history
  const [owner, name] = repo.split("/"), parts = Array.from({ length: Math.ceil(prs.length / 100) }, (_, i) => prs.slice(i * 100, i * 100 + 100)), out: Record<number, string> = {}; let failed = ""; const until = AbortSignal.timeout(25_000); // usually a second or two. Past this the visitor gets a figure first and these after it
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let part; !failed && (part = parts.shift()); ) {
      check(); // out of time: ask no more
      const query = `query($owner:String!,$name:String!){repository(owner:$owner,name:$name){${part.map((n) => `p${n}:pullRequest(number:${n}){headRefName merged}`).join(" ")}}}`;
      const r = await fetch("https://api.github.com/graphql", { method: "POST", headers: { "User-Agent": "repobankroll", "Content-Type": "application/json", Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }, body: JSON.stringify({ query, variables: { owner, name } }), signal: AbortSignal.any([until, AbortSignal.timeout(15_000)]) }).catch((e) => { failed = String(e); return null; });
      const d: any = await r?.json().catch(() => null), got = d?.data?.repository, bad = d?.errors?.find((e: any) => e?.type !== "NOT_FOUND"); // a number that is an issue comes back as null beside NOT_FOUND; any other error is a partial failure
      if (!got || bad) { failed ||= `${r?.status} ${bad?.message ?? d?.message ?? d?.errors?.[0]?.message ?? ""}`; return; }
      for (const n of part) { const p = got["p" + n], tool = p?.merged && toolOfBranchName(p.headRefName); if (tool) out[n] = tool; }
    }
  }));
  check(); if (failed) console.log(repo, "branch names not read the quick way:", failed.slice(0, 200).replace(/\p{Cc}/gu, " "));
  return failed ? null : out;
}

let next = 0;
async function ask(q: string, page: number): Promise<{ total_count: number; items: { number: number; repository_url: string; created_at: string }[] }> {
  for (let tries = 0; ; tries++) {
    check(); // a visitor's scan that is out of time stops here too
    const wait = next - Date.now(); next = Math.max(Date.now(), next) + GAP; if (wait > 0) await Bun.sleep(wait);
    const r = await fetch(`${API}?per_page=100&sort=created&order=asc&advanced_search=true&page=${page}&q=${encodeURIComponent(q)}`, { headers: { "User-Agent": "repobankroll", Accept: "application/vnd.github+json", ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) }, signal: AbortSignal.timeout(30_000) }).catch(() => null);
    const d: any = r?.ok ? await r.json().catch(() => null) : null;
    if (process.env.TRACE) console.log(new Date().toISOString().slice(11, 19), r?.status, d?.total_count, d?.incomplete_results, d?.items?.length, q.slice(-60), page);
    if (d && !d.incomplete_results) return d;
    if (r && [401, 404, 422].includes(r.status)) throw new Error(`GitHub search refused: ${r.status} ${q.slice(0, 80)}`); // asking again won't help
    if (tries >= 12) throw new Error(`GitHub search failed: ${r?.status} ${q.slice(0, 80)}`);
    const h = (k: string) => +(r?.headers.get(k) ?? 0); // others may share this address and its allowance
    await Bun.sleep(h("retry-after") * 1000 || (h("x-ratelimit-remaining") === 0 && Math.max(2000, h("x-ratelimit-reset") * 1000 - Date.now() + 1500)) || 60_000);
  }
}

// One search instead of five: most repos have no such branch, and searches are the scarcest thing a scan uses.
export const anyPulls = async (repo: string) => (await ask(`repo:${repo} is:pr is:merged (${PREFIXES.map((p) => `head:${p}`).join(" OR ")}) created:>=2024-10-01`, 1)).total_count > 0;

// Search shows at most 1,000 results. Past that, start again from the day of the last one seen.
export async function pullsWith(prefix: string, repos: string[], into: Pulls): Promise<number> {
  const tool = toolOfBranchName(prefix + "x")!; let from = "2024-10-01", found = 0;
  for (;;) {
    const q = `${repos.map((r) => `repo:${r}`).join(" ")} is:pr is:merged head:${prefix} created:>=${from}`; let last = "", total = 0, seen = 0;
    for (let page = 1; page <= 10; page++) {
      const d = await ask(q, page); total = d.total_count; found ||= total;
      for (const i of d.items) { (into[i.repository_url.split("/repos/")[1].toLowerCase()] ??= {})[i.number] = tool; last = i.created_at.slice(0, 10); seen++; }
      if (d.items.length < 100 || seen >= total) return found;
    }
    if (last === from) return found; // more than 1,000 in one day
    from = last;
  }
}
