# python3 research/classify/free.py <cls dir> <classifier.json.gz> <sample dir> [<sample dir> ...]
# The classifier the site runs itself, for repos visitors paste in: the same as model.py without Jev, so a scan costs nothing and
# sends nothing out. Checks it on repos it never saw and against the full method on the ranked repos, then writes it for src/unmarked.ts.
import sys, json, os, glob, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import *
from share import *
from sklearn.model_selection import GroupKFold
from sklearn.metrics import roc_auc_score
D, OUT, DIRS = sys.argv[1] + "/", sys.argv[2], sys.argv[3:]
class Free(Both):
    def X(self, rows):
        N = (np.array([num(r) for r in rows], float) - self.mu) / self.sd
        return hstack([self.v1.transform([r["message"] for r in rows]), self.v2.transform([r["diff"] for r in rows]), csr_matrix(N)]).tocsr()
drop = {tuple(x) for x in json.load(open(D + "edges.json"))} | {(r["repo"], r["sha"]) for r in json.load(open(D + "distorted.json"))}
rows = load([("entire", "agent", D + "pos.jsonl"), ("marked", "agent", D + "marked.jsonl"), ("banned", "human", D + "policy.jsonl"), ("control", "human", D + "controls.jsonl")], [D + "jev.jsonl", D + "jev-controls.jsonl"], drop)
y, g, S, L = (np.array([r[k] for r in rows]) for k in ("y", "repo", "set", "lines"))
if os.path.exists(D + "oof-free.json"): p = np.array(json.load(open(D + "oof-free.json")))
else:
    p = np.zeros(len(rows))
    for tr, te in GroupKFold(10, shuffle=True, random_state=1).split(rows, y, g):
        R = [rows[i] for i in tr]; p[te] = Free().fit(R, y[tr], weights(R)).score([rows[i] for i in te])
    json.dump(p.tolist(), open(D + "oof-free.json", "w"))
full = json.load(open(D + "oof.json")); assert full["sha"] == [r["sha"] for r in rows]
for n, q in (("with Jev", np.array(full["p"])), ("free", p)):
    print(f"{n}: AUC {roc_auc_score(y, q, sample_weight=weights(rows)):.3f}; flagged at 0: " + ", ".join(f"{s} {(q[S == s] > 0).mean():.3f}" for s in ("entire", "marked", "banned", "control")))
M = Free().fit(rows, y, weights(rows)); by = {}
for d in DIRS:
    for f in glob.glob(d + "/*.jsonl"):
        if f.endswith(".pop.jsonl"): continue
        for l in open(f):
            r = json.loads(l)
            if (r["repo"], r["sha"]) not in drop: by.setdefault(r["repo"], {})[r["sha"]] = r
SC = {u: M.score(list(m.values())) for u, m in by.items()}
E = [(s, u, r["lines"]) for u, m in by.items() for s, r in zip(SC[u], m.values()) if r["date"][:7] <= "2025-03"]
R = Rates(p, S, g, L, 0., early=(np.array([e[0] for e in E]), [e[1] for e in E], [e[2] for e in E]))
print("found by size", R.t.round(2), "falsely flagged by size", R.f.round(3), "in the known human sets", R.known.round(3), len(E), "early commits")
ref = json.load(open(D + "shares.json")); a, b, w = [], [], []
for u, m in by.items():
    if u not in ref["repos"] or len(m) < 20: continue
    ln = np.array([r["lines"] for r in m.values()]); (s, _), _ = share(R, u, SC[u], ln, np.ones(len(ln))); a.append(ref["repos"][u]["share"]); b.append(s); w.append(ref["repos"][u]["usd"])
a, b, w = map(np.array, (a, b, w)); d = b - a
print(f"{len(a)} ranked repos, share free against share with Jev: correlation {np.corrcoef(a, b)[0, 1]:.3f}, average difference {d.mean():+.3f}, typical {np.median(abs(d)):.3f}, worst tenth {np.percentile(abs(d), 90):.3f}; dollars {(w * np.where(a > 0, b / np.maximum(a, 1e-9), 0)).sum() / w.sum():.2f}x")
print("projects that ban AI code:", {u: round(float(share(R, u, SC[u], np.array([r["lines"] for r in by[u].values()]), np.ones(len(SC[u])))[0][0]), 3) for u in ("ziglang/zig", "servo/servo", "qemu/qemu", "torvalds/linux", "curl/curl") if u in by})
i1 = len(M.v1.vocabulary_); i2 = len(M.v2.vocabulary_); c = M.m.coef_[0]
def words(v, c): return {t: [float(f"{v.idf_[k]:.5g}"), float(f"{c[k]:.4g}")] for t, k in sorted(v.vocabulary_.items())}
wave = {x: round(max(0., v[0] / v[1]), 4) for x, v in ref["months"].items()}
import gzip
json.dump({"message": words(M.v1, c[:i1]), "diff": words(M.v2, c[i1:i1 + i2]), "num": {"mean": M.mu.tolist(), "sd": M.sd.tolist(), "coef": c[i1 + i2:].tolist()}, "bias": float(M.m.intercept_[0]), "found": R.t.tolist(), "false": R.f.tolist(), "wave": wave, "perToken": json.load(open(D + "prices.json"))["perToken"]}, gzip.open(OUT, "wt"), separators=(",", ":"))
T = [r for m in list(by.values())[::120] for r in list(m.values())[:4]][:30]
json.dump([{**{k: r[k] for k in ("message", "diff", "lines", "files")}, "score": float(s)} for r, s in zip(T, M.score(T))], open(D + "free-check.json", "w"))
print("wrote", OUT, os.path.getsize(OUT) >> 10, "KB")
