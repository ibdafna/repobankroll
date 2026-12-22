# python3 research/classify/fit_check.py <cls dir>   How the combined classifier does on repos it never saw, by set and size of change.
import sys, json, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import *
from sklearn.model_selection import GroupKFold
D = sys.argv[1] + "/"
drop = {tuple(x) for x in json.load(open(D + "edges.json"))} | {(r["repo"], r["sha"]) for r in json.load(open(D + "distorted.json"))}
rows = load([("entire", "agent", D + "pos.jsonl"), ("marked", "agent", D + "marked.jsonl"), ("banned", "human", D + "policy.jsonl"), ("control", "human", D + "controls.jsonl")], [D + "jev.jsonl", D + "jev-controls.jsonl"], drop)
y = np.array([r["y"] for r in rows]); g = np.array([r["repo"] for r in rows]); S = np.array([r["set"] for r in rows]); ln = np.array([r["lines"] for r in rows])
print(len(rows), {s: int((S == s).sum()) for s in sorted(set(S))}, "dropped edges", len(drop))
p = np.zeros(len(rows))
folds = GroupKFold(10, shuffle=True, random_state=1)
for tr, te in folds.split(rows, y, g):
    R = [rows[i] for i in tr]; p[te] = Both().fit(R, y[tr], weights(R)).score([rows[i] for i in te])
json.dump({"p": p.tolist(), "repo": g.tolist(), "set": S.tolist(), "lines": ln.tolist(), "sha": [r["sha"] for r in rows]}, open(D + "oof.json", "w"))
BINS = [(0, 10), (10, 60), (60, 300), (300, 10**9)]
for c in (-1, 0, 1, 2):
    print(f"\ncut {c}: " + ", ".join(f"{s} {(p[S == s] > c).mean():.3f}" for s in ("entire", "marked", "banned", "control")), "| by repo in banned:", {u.split("/")[1]: round(float((p[(g == u) & (S == "banned")] > c).mean()), 2) for u in sorted(set(g[S == "banned"]))})
    for lo, hi in BINS:
        b = (ln >= lo) & (ln < hi); print(f"   {lo}-{hi if hi < 1e9 else ''} lines: " + ", ".join(f"{s} {(p[b & (S == s)] > c).mean():.2f} (n {int((b & (S == s)).sum())})" for s in ("entire", "marked", "banned", "control")))
r = {u: (p[(g == u) & (S == "control")] > 1).mean() for u in set(g[S == "control"]) if ((g == u) & (S == "control")).sum() >= 20}
v = np.array(list(r.values())); print("\ncontrol flag rate by repo at cut 1: median %.2f, 75th %.2f, 90th %.2f, max %.2f" % (np.median(v), *np.percentile(v, [75, 90]), v.max())); print(sorted(((round(float(x), 2), u) for u, x in r.items()), reverse=True)[:12])
