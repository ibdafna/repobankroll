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
o = json.load(open(D + "oof.json")); R = Rates(np.array(o["p"]), np.array(o["set"]), np.array(o["repo"]), o["lines"], 0.)
print("found by size", R.t.round(2), "falsely flagged by size", R.f.round(3))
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
def usd(r, size):
    k = P["squash"] if re.search(r"\(#\d+\)\s*$", r["message"].split("\n", 1)[0]) else P["commit"]
    return np.exp(k["a"] + k["b"] * np.log(min(8000, max(1, r["lines"])))) * size
rng = np.random.default_rng(5); out, mon = {}, {}
for repo, m in sorted(by.items()):
    rows = list(m.values()); q = pop[repo]; me = P["repos"].get(repo); 
    if not me: continue
    p = M.score(rows); L = np.array([r["lines"] for r in rows]); tok = np.array([usd(r, me["size"]) for r in rows]); mo = [r["date"][:7] for r in rows]; c = tok * np.array([P["perToken"].get(x, P["perToken"]["2026-12"]) for x in mo])
    seen = q["took"] + q.get("none", 0) + q.get("big", 0); n = q["eligible"] * q["took"] / max(seen, 1) # commits with real files in them
    (s, sc), bs = share(R, repo, p, L, c, rng, 200); (_, st), _ = share(R, repo, p, L, tok)
    lo, hi = (float(np.percentile([b[k] for b in bs], x)) for k, x in ((1, 10), (1, 90)))
    f = R.false(repo); w = ((p > 0) - f[binof(L)]) / (R.t[binof(L)] - f[binof(L)])
    out[repo] = {"n": round(n), "sampled": len(rows), "share": s, "shareLow": float(np.percentile([b[0] for b in bs], 10)), "usd": sc * c.mean() * n, "low": lo * c.mean() * n, "high": hi * c.mean() * n, "tokens": st * tok.mean() * n, "raw": float((w * c).mean() * n), "own": round(float(R.own.get(repo, 1)), 2)}
    for x, wi, ci in zip(mo, w, c): e = mon.setdefault(x, [0, 0, 0, 0]); e[0] += wi * n / len(rows); e[1] += n / len(rows); e[2] += wi * ci * n / len(rows); e[3] += wi / 1
json.dump({"repos": out, "months": mon}, open(OUT, "w"))
A = sum(r["usd"] for r in P["repos"].values()); U = sum(r["usd"] for r in out.values()); sure = sum(r["usd"] for r in out.values() if r["shareLow"] > 0)
print(f"{len(out)} repos. marked ${A:,.0f}; likely unmarked ${U:,.0f} (without rounding up at zero ${sum(r['raw'] for r in out.values()):,.0f}; from repos whose range excludes zero ${sure:,.0f}, {sum(r['shareLow'] > 0 for r in out.values())} repos)")
print("share of unmarked commits that is agent work, by month:"); print("  " + ", ".join(f"{k} {v[0] / v[1]:.0%}" for k, v in sorted(mon.items())))
print("projects that ban AI code:", {u: f"{out[u]['share']:.0%} of {out[u]['n']}" for u in ("ziglang/zig", "servo/servo", "qemu/qemu") if u in out})
top = sorted(P["repos"], key=lambda u: -(P["repos"][u]["usd"] + out.get(u, {"usd": 0})["usd"]))[:20]
for u in top: r = P["repos"][u]; z = out.get(u); print(f"  {u}: ${r['usd']:,.0f} -> ${r['usd'] + (z['usd'] if z else 0):,.0f}" + (f"  share {z['share']:.0%} of {z['n']:,} unmarked, +${z['low']:,.0f} to ${z['high']:,.0f}, own false rate x{z['own']}" if z else "  (not sampled)"))
