# python3 -I research/classify/compare.py jev.jsonl name:agent|human:file.jsonl ...
# Jev, the free baseline and both together on the same commits, always scored on repos they never trained on.
# "fair" compares agent commits only with the 2025+ human set (named banned): old human commits make any classifier look good.
import sys, json, re, numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GroupKFold
from sklearn.metrics import roc_auc_score
from scipy.sparse import hstack, csr_matrix
sets = [a.split(":", 2) for a in sys.argv[2:]]
J = {(r["set"], r["repo"], r["sha"]): r["a"] for r in map(json.loads, open(sys.argv[1]))}
rows = [dict(r, set=n, y=int(k == "agent"), a=J[n, r["repo"], r["sha"]]) for n, k, f in sets for r in map(json.loads, open(f)) if (n, r["repo"], r["sha"]) in J]
y = np.array([r["y"] for r in rows]); g = np.array([r["repo"] for r in rows]); S = np.array([r["set"] for r in rows])
qs = sorted(rows[0]["a"]); A = np.array([[r["a"][q] for q in qs] for r in rows]); L = np.log(np.clip(A, .005, .995) / (1 - np.clip(A, .005, .995)))
def num(r):
    m = r["message"]; ls = m.split("\n")
    return [len(m) ** .5, len(ls), sum(l.lstrip().startswith(("-", "*")) for l in ls), np.log1p(r["lines"]), len(r["files"]),
            int(bool(re.match(r"^(feat|fix|chore|docs|refactor|test|perf|ci|build|style)(\(.+?\))?!?:", m))), m.count("`"), len(re.findall(r"^\s*#", r["diff"], re.M))]
N = np.array([num(r) for r in rows], float); N = (N - N.mean(0)) / (N.std(0) + 1e-9)
lr = lambda: LogisticRegression(max_iter=3000, class_weight="balanced")
def text(tr, te):
    v1 = TfidfVectorizer(ngram_range=(1, 2), min_df=3, max_features=20000, sublinear_tf=True); v2 = TfidfVectorizer(token_pattern=r"[A-Za-z_]{2,}", min_df=3, max_features=20000, sublinear_tf=True)
    f = lambda ix, m: hstack([getattr(v1, m)([rows[i]["message"] for i in ix]), getattr(v2, m)([rows[i]["diff"] for i in ix]), csr_matrix(N[ix])]).tocsr()
    return f(tr, "fit_transform"), f(te, "transform")
P = {k: np.zeros(len(rows)) for k in ("free baseline", "Jev, 6 questions fitted", "both")}
for tr, te in GroupKFold(5).split(rows, y, g):
    X, Z = text(tr, te)
    P["free baseline"][te] = lr().fit(X, y[tr]).predict_proba(Z)[:, 1]
    P["Jev, 6 questions fitted"][te] = lr().fit(L[tr], y[tr]).predict_proba(L[te])[:, 1]
    P["both"][te] = lr().fit(hstack([X, csr_matrix(L[tr])]).tocsr(), y[tr]).predict_proba(hstack([Z, csr_matrix(L[te])]).tocsr())[:, 1]
for i, q in enumerate(qs): P[f"Jev alone: {q}"] = A[:, i] if q != "shorthand" else 1 - A[:, i]
fair = (y == 1) | (S == "banned")
print(f"{len(rows)} commits in {len(set(g))} repos: " + ", ".join(f"{n} {(S == n).sum()}" for n, _, _ in sets))
for k, p in P.items():
    h = np.sort(p[S == "banned"]); print(f"\n{k}: AUC fair {roc_auc_score(y[fair], p[fair]):.3f}, all {roc_auc_score(y, p):.3f}")
    for fp in (.01, .03, .05):
        c = h[int(np.ceil(len(h) * (1 - fp))) - 1]
        print(f"  {fp:.0%} of 2025+ human commits flagged: " + ", ".join(f"{n} {(p[S == n] > c).mean():.0%}" for n, _, _ in sets if n != "banned"))
