// bun research/snapshot.ts out.html   With the server running: the whole ranking as one file that needs no server.
// Every repo's detail is inside it. Scanning needs the server, so the snapshot has no Scan button and no links out.
const base = process.env.SITE ?? "http://localhost:3000", pub = new URL("../public/", import.meta.url).pathname;
const swap = (s: string, pairs: [string, string][]) => pairs.reduce((t, [a, b]) => { if (t.split(a).length !== 2) throw new Error("expected once: " + a); return t.replace(a, () => b); }, s);
const page = await (await fetch(base)).text();
const rows = JSON.parse(page.match(/<script id="data"[^>]*>([\s\S]*?)<\/script>/)![1]).rows;
const round = (_: string, v: unknown) => (typeof v === "number" ? +v.toPrecision(5) : v), details: Record<string, unknown> = {};
for (const r of rows) { const x = await fetch(`${base}/api/repo/${r.r}`); if (!x.ok) throw new Error(r.r); details[r.r] = await x.json(); }
const js = swap(await Bun.file(pub + "app.js").text(), [
  [`await fetch("/api/repo/" + r.r).then((x) => { if (!x.ok) throw 0; return x.json(); })`, `DETAILS[r.r]`],
  [`el("a", { href: gh, target: "_blank", rel: "noopener", textContent: "Open on GitHub" })`, `el("span", { className: "addr", textContent: gh })`],
  [`el("a", { href: p.pr ? \`\${gh}/pull/\${p.pr}\` : \`\${gh}/commit/\${p.sha}\`, target: "_blank", rel: "noopener", textContent:`, `el("span", { textContent:`],
  [`"Not in the ranking yet. Press Scan to add it."`, `"Not among the 1,000 most starred repos."`],
  [`Type owner/repo to scan a new one.`, ``],
]);
const css = swap((await Bun.file(pub + "style.css").text()).replace(/@font-face \{.*\}\n/g, ""), [["height: 100vh; height: 100svh; max-height: 60rem;", "height: 46rem;"], ["width: min(100%, 100svh);", "width: 100%;"]]) + "\n#go { display: none; }\n.addr { display: block; margin-top: .4rem; user-select: all; -webkit-user-select: all; overflow-wrap: anywhere; font-weight: 600; }\n";
if (/\d(s|d|l)?vh\b/.test(css)) throw new Error("the snapshot can't be sized to the window's height");
const safe = (s: string) => s.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");
const html = swap(page.replace(/<link rel="(preload|icon|canonical)"[^>]*>\n?/g, "").replace(/<meta (?:property="og:|name="twitter:)[^>]*>\n?/g, "").replace(/<script>try\{.*<\/script>\n/, ""), [
  [`<link rel="stylesheet" href="/style.css">`, `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anybody:wdth,wght@50..150,400..900&family=Hanken+Grotesk:wght@400..700&display=swap">\n<style>${css}</style>`],
  [`<a class="name" href="/">Repo Bankroll</a>`, `<span class="name">Repo Bankroll</span>`],
  [`Find a repo, or paste any public one to scan it`, `Find a repo in the top 1,000`],
  [`placeholder="owner/repo or a GitHub link"`, `placeholder="owner/repo"`],
  [` Scan any public repo.`, ``],
  [`<script src="/app.js" type="module"></script>`, `<script type="module">const DETAILS = ${JSON.stringify(details, round).replace(/</g, "\\u003c")};\n${safe(js)}</script>`],
]);
await Bun.write(process.argv[2], html);
console.log(rows.length, "repos,", (html.length / 1048576).toFixed(1), "MB");
