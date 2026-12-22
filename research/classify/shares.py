# python3 research/classify/shares.py <cls dir> <out.json> <sample dir> [<sample dir> ...]
# The likely agent work among commits nobody marked, for every ranked repo: share of commits, dollars, and a range.
import sys, json, os, glob, re, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import *
from share import *
D, OUT, DIRS = sys.argv[1] + "/", sys.argv[2], sys.argv[3:]
drop = {tuple(x) for x in json.load(open(D + "edges.json"))} | {(r["repo"], r["sha"]) for r in json.load(open(D + "distorted.json"))}
known = load([("entire", "agent", D + "pos.jsonl"), ("marked", "agent", D + "marked.jsonl"), ("banned", "human", D + "policy.jsonl"), ("control", "human", D + "controls.jsonl")], [D + "jev.jsonl", D + "jev-controls.jsonl"], drop)
M = Both().fit(known, np.array([r["y"] for r in known]), weights(known))
J = {}
for f in glob.glob(D + "jev-sample*.jsonl"):
    for r in map(json.loads, open(f)): J[r["repo"], r["sha"]] = [r["a"][q] for q in QS]
P = json.load(open(D + "prices.json")); pop, by = {}, {}
for d in DIRS:
    for f in glob.glob(d + "/*.pop.jsonl"):
        for r in map(json.loads, open(f)): pop[r["repo"]] = r
    for f in glob.glob(d + "/*.jsonl"):
        if f.endswith(".pop.jsonl"): continue
        for l in open(f):
            r = json.loads(l); k = (r["repo"], r["sha"])
            if k in J and k not in drop: by.setdefault(r["repo"], {})[r["sha"]] = dict(r, a=J[k])
# A change repeated in one repo counts once, and history two ranked repos share counts for the project it came from.
SOURCE = {"openinterpreter/openinterpreter": "openai/codex", "anywhere-labs/dsh-desktop": "deepseek-ai/deepseek-harness", "can1357/oh-my-pi": "earendil-works/pi", "webadderallorg/Recordly": "siddharthvaddem/openscreen"}
ids, uniq = {}, {}
for r in map(json.loads, open(D + "repeats.jsonl")):
    uniq[r["repo"]] = (r["unique"], r["eligible"])
    if r["repo"] in SOURCE or r["repo"] in SOURCE.values(): ids[r["repo"]] = {r["ids"][i:i + 14] for i in range(0, len(r["ids"]), 14)}
for a, b in SOURCE.items():
    both = ids[a] & ids[b]; uniq[a] = (uniq[a][0] - len(both), uniq[a][1])
    if a in by: by[a] = {k: v for k, v in by[a].items() if k[:14] not in both}
SC = {}
for repo, m in by.items(): SC[repo] = M.score(list(m.values())) if m else np.zeros(0)
E = [(s, u, r["lines"]) for u, m in by.items() for s, r in zip(SC[u], m.values()) if r["date"][:7] <= "2025-03"]
o = json.load(open(D + "oof.json")); K = [np.array(o[k]) for k in ("p", "set", "repo")]
R = Rates(*K, o["lines"], 0., early=(np.array([e[0] for e in E]), [e[1] for e in E], [e[2] for e in E]))
print(len(E), "early commits. found by size", R.t.round(2), "falsely flagged by size", R.f.round(3), "in the known human sets", R.known.round(3))
def usd(r, size):
    k = P["squash"] if re.search(r"\(#\d+\)\s*$", r["message"].split("\n", 1)[0]) else P["commit"]
    return np.exp(k["a"] + k["b"] * np.log(min(8000, max(1, r["lines"])))) * size
rng = np.random.default_rng(5); out, mon = {}, {}
for repo, m in sorted(by.items()):
    rows = list(m.values()); q = pop[repo]; me = P["repos"].get(repo); 
    if not me or not rows: continue
    p = SC[repo]; L = np.array([r["lines"] for r in rows]); tok = np.array([usd(r, me["size"]) for r in rows]); mo = [r["date"][:7] for r in rows]; c = tok * np.array([P["perToken"].get(x, P["perToken"]["2026-12"]) for x in mo])
    seen = q["took"] + q.get("none", 0) + q.get("big", 0); u = uniq.get(repo) or (q["eligible"], q["eligible"]); n = min(q["eligible"], u[0]) * q["took"] / max(seen, 1) # commits with real files in them
    (s, sc), bs = share(R, repo, p, L, c, rng, 200); (_, st), _ = share(R, repo, p, L, tok)
    lo, hi = (float(np.percentile([b[k] for b in bs], x)) for k, x in ((1, 10), (1, 90)))
    f = R.false(repo); w = ((p > 0) - f[binof(L)]) / (R.t[binof(L)] - f[binof(L)])
    out[repo] = {"n": round(n), "sampled": len(rows), "share": s, "shareLow": float(np.percentile([b[0] for b in bs], 10)), "usd": sc * c.mean() * n, "low": lo * c.mean() * n, "high": hi * c.mean() * n, "tokens": st * tok.mean() * n, "raw": float((w * c).mean() * n), "own": round(float(R.own.get(repo, 1)), 2)}
    per = {}
    for x, ci in zip(mo, c): per[x] = per.get(x, 0) + ci
    out[repo]["months"] = per
    for x, wi, ci in zip(mo, w, c): e = mon.setdefault(x, [0, 0, 0, 0]); e[0] += wi * n / len(rows); e[1] += n / len(rows); e[2] += wi * ci * n / len(rows); e[3] += wi / 1
json.dump({"repos": out, "months": mon}, open(OUT, "w"))
A = sum(r["usd"] for r in P["repos"].values()); U = sum(r["usd"] for r in out.values()); sure = sum(r["usd"] for r in out.values() if r["shareLow"] > 0)
print(f"{len(out)} repos. marked ${A:,.0f}; likely unmarked ${U:,.0f} (without rounding up at zero ${sum(r['raw'] for r in out.values()):,.0f}; from repos whose range excludes zero ${sure:,.0f}, {sum(r['shareLow'] > 0 for r in out.values())} repos)")
def total(k): # the same sum if the false rate were k times what early 2025 shows
    z = 0
    for repo, m in by.items():
        if repo not in out: continue
        rows = list(m.values()); size = P["repos"][repo]["size"]; b = binof(np.array([r["lines"] for r in rows])); f = np.minimum(R.false(repo) * k, .6)[b]; c = np.array([usd(r, size) * P["perToken"].get(r["date"][:7], P["perToken"]["2026-12"]) for r in rows]); z += max(0, (((SC[repo] > 0) - f) / (R.t[b] - f) * c).mean() * out[repo]["n"])
    return z
# A hundred commits are too few to say how agent work moved month by month in one repo: noise would put some in early 2025, when
# there was none. So a repo's money follows its own activity, weighted by how much of all unmarked work was agents' that month.
wave = {x: max(0., v[0] / v[1]) for x, v in mon.items()}
for r in out.values():
    m = {x: v * wave[x] for x, v in r["months"].items()}; t = sum(m.values())
    if not t: m = r["months"]; t = sum(m.values())
    r["months"] = {x: v / t for x, v in sorted(m.items()) if v > 0}
sens = {k: total(k) for k in (.5, 1, 2, 3)}
print("total likely unmarked if people are falsely flagged ... as often: " + ", ".join(f"{k}x ${v:,.0f}" for k, v in sens.items()))
json.dump({"repos": out, "months": mon, "sens": sens, "found": R.t.tolist(), "false": R.f.tolist(), "known": len(known), "sampled": sum(r["sampled"] for r in out.values()), "ids": {a: [b, sorted(ids[a] & ids[b])] for a, b in SOURCE.items()}}, open(OUT, "w"))
print("share of unmarked commits that is agent work, by month:"); print("  " + ", ".join(f"{k} {v[0] / v[1]:.0%}" for k, v in sorted(mon.items())))
print("projects that ban AI code:", {u: f"{out[u]['share']:.0%} of {out[u]['n']}" for u in ("ziglang/zig", "servo/servo", "qemu/qemu") if u in out})
top = sorted(P["repos"], key=lambda u: -(P["repos"][u]["usd"] + out.get(u, {"usd": 0})["usd"]))[:20]
for u in top: r = P["repos"][u]; z = out.get(u); print(f"  {u}: ${r['usd']:,.0f} -> ${r['usd'] + (z['usd'] if z else 0):,.0f}" + (f"  share {z['share']:.0%} of {z['n']:,} unmarked, +${z['low']:,.0f} to ${z['high']:,.0f}, own false rate x{z['own']}" if z else "  (not sampled)"))
