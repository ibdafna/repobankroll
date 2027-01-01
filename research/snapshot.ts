// bun research/snapshot.ts out.html   With the server running: the whole site as one file that needs no server, to look at and comment on.
// Every repo's detail is inside it. Scanning needs the server, so it replays the scans recorded in research/replays.json: what the server said, second by second.
// The images to post need the server too, so it holds those for the seven biggest repos and a few more. The recorded repos must be scanned on that server.
import { $ } from "bun";
const base = process.env.SITE ?? "http://localhost:3000", pub = new URL("../public/", import.meta.url).pathname, tmp = `${process.env.TMPDIR ?? "/tmp"}/snapshot-${process.pid}`;
const swap = (s: string, pairs: [string, string][]) => pairs.reduce((t, [a, b]) => { if (t.split(a).length !== 2) throw new Error("expected once: " + a); return t.replace(a, () => b); }, s);
const page = await (await fetch(base)).text(), rows = JSON.parse(page.match(/<script id="data"[^>]*>([\s\S]*?)<\/script>/)![1]).rows;
const round = (_: string, v: unknown) => (typeof v === "number" ? +v.toPrecision(5) : v), details: Record<string, any> = {}, extra = (process.env.EXTRA ?? "yt-dlp/yt-dlp steipete/CodexBar simonw/llm sindresorhus/ky").split(" ");
for (const r of [...rows.map((x: any) => x.r), ...extra]) if (!details[r]) { const x = await fetch(`${base}/api/repo/${r}`); if (!x.ok) throw new Error(r); details[r] = await x.json(); }
const want: [string, string][] = [["all|0", "/card.png"]];
for (const r of new Set([...rows.slice(0, 7).map((x: any) => x.r), ...extra])) { want.push([`${r}|0`, `/card/${r}.png`]); for (let h = 1; h <= 4; h++) want.push([`${r}|${h}`, `/front/${r}.png?h=${h}`]); }
await $`mkdir -p ${tmp}`; for (const [i, [, u]] of want.entries()) await Bun.write(`${tmp}/${i}.png`, await fetch(base + u));
await $`python3 -I -c ${"import sys,glob\nfrom PIL import Image\nfor f in glob.glob(sys.argv[1]+'/*.png'): Image.open(f).convert('RGB').resize((900,472),Image.LANCZOS).save(f[:-3]+'webp',quality=72,method=6)"} ${tmp}`;
const images: Record<string, string> = {}; for (const [i, [k]] of want.entries()) images[k] = "data:image/webp;base64," + Buffer.from(await Bun.file(`${tmp}/${i}.webp`).arrayBuffer()).toString("base64");
await $`rm -rf ${tmp}`;
const unlink = (s: string) => s.replace(/el\("a", \{ href: gh, target: "_blank", rel: "noopener", textContent: "Open on GitHub" \}\)/, `el("span", { textContent: gh })`).replace(/el\("a", \{ href: p\.pr \? .*?, target: "_blank", rel: "noopener", textContent:/, `el("span", { textContent:`);
const app = await Bun.file(pub + "app.js").text(), replays = await Bun.file(new URL("replays.json", import.meta.url)).text();
const js = unlink(swap(app, [[`import { checkDate, estimateText, codes, digits, esc, inWords, long, measureWith, num, payee, press, pressed, rosette, short, sig, signature } from "/check.js";\n`, ""],
  [/const scanOf = .*\n/.exec(app)![0], `const scanOf = async (repo, start) => { const log = REPLAYS[repo.toLowerCase()]; if (start) { REPLAYS.from = Date.now(); await nap(log[0][0] * 1000); } const t = (Date.now() - REPLAYS.from) / 1000; return log.findLast(([s]) => s <= t)?.[1] ?? log[0][1]; };\n`],
  [/const peek = .*\n/.exec(app)![0], `const peek = scanOf;\n`],
  [`if (get(repo)) return open(repo, me);`, `if (REPLAYS[repo.toLowerCase()]) return watch(repo, me); if (get(repo)) return open(repo, me);`],
  [`This preview holds the top repos only. The live site scans any public repo.`, `This preview has the top repos and a few recorded scans, such as steipete/CodexBar. The live site scans any public repo.`]]));
if (/github\.com\/.*href/.test(js) || /^import /m.test(js)) throw new Error("the snapshot can't link out or import");
const css = (await Bun.file(pub + "style.css").text()).replace(/@font-face \{.*\}\n/g, ""); if (/\d(s|d|l)?vh\b/.test(css)) throw new Error("the snapshot can't be sized to the window's height");
const safe = (s: string) => s.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--"), check = (await Bun.file(pub + "check.js").text()).replace(/^export \{.*\n/gm, "").replace(/^export /gm, "");
// A framed page may not be allowed to submit forms, so the box is run by hand.
const ENTER = `const go = (e) => { e.preventDefault(); $("#find").dispatchEvent(new Event("submit", { cancelable: true })); }; $("#go").onclick = go; $("#q").addEventListener("keydown", (e) => { if (e.key === "Enter") go(e); });`;
const html = swap(page.replace(/(\/app\.js|\/style\.css)\?v=\w+/g, "$1").replace(/<link rel="(preload|icon|canonical)"[^>]*>\n?/g, "").replace(/<meta (?:property="og:|name="(?:twitter:|description))[^>]*>\n?/g, "").replace(/<script>try\{.*<\/script>\n/, ""), [
  [`<link rel="stylesheet" href="/style.css">`, `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Courier+Prime:wght@700&amp;family=Grenze+Gotisch:wght@700&amp;family=League+Gothic&amp;family=Libre+Franklin:wght@400..700&amp;display=swap">\n<style>${css}</style>`],
  [`placeholder="owner/repo or a link"`, `placeholder="Try steipete/CodexBar"`],
  [`<a class="home" href="/">Repo Bankroll</a>`, `<span class="home">Repo Bankroll</span>`],
  [`<script src="/app.js" type="module"></script>`, `<script type="module">const DETAILS = ${JSON.stringify(details, round).replace(/</g, "\\u003c")}, IMAGES = ${JSON.stringify(images)}, REPLAYS = ${replays};\n${safe(check)}\n${safe(js)}\n${ENTER}</script>`],
]).replaceAll(base, "https://repobankroll.com");
await Bun.write(process.argv[2], html); console.log(Object.keys(details).length, "repos,", want.length, "images,", (html.length / 1e6).toFixed(1), "MB");
