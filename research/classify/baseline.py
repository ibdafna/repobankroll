# python3 -I research/classify/baseline.py name:agent|human:file.jsonl ... [--hold name]
# A classifier that needs no outside service: words in the message, the diff's identifiers, a few counts; logistic
# regression. Scored only on repos it never saw (grouped by repo), so it can't win by recognising a repo.
# --hold name: also train without that set and then score it, to see whether what was learned carries over to it.
import sys, json, re, numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GroupKFold
from sklearn.metrics import roc_auc_score
from scipy.sparse import hstack, csr_matrix
args = sys.argv[1:]; hold = args[args.index("--hold") + 1] if "--hold" in args else None
sets = [a.split(":", 2) for a in args if a.count(":") == 2]
rows = [dict(json.loads(l), set=n, y=int(k == "agent")) for n, k, f in sets for l in open(f) if l.strip()]
y = np.array([r["y"] for r in rows]); g = np.array([r["repo"] for r in rows]); S = np.array([r["set"] for r in rows])
def num(r):
    m = r["message"]; lines = m.split("\n")
    return [len(m) ** .5, len(lines), sum(l.lstrip().startswith(("-", "*")) for l in lines), np.log1p(r["lines"]), len(r["files"]),
            int(bool(re.match(r"^(feat|fix|chore|docs|refactor|test|perf|ci|build|style)(\(.+?\))?!?:", m))), m.count("`"), len(re.findall(r"^\s*#", r["diff"], re.M))]
N = np.array([num(r) for r in rows], float); N = (N - N.mean(0)) / (N.std(0) + 1e-9)
def fit_score(tr, te):
    v1 = TfidfVectorizer(ngram_range=(1, 2), min_df=3, max_features=20000, sublinear_tf=True); v2 = TfidfVectorizer(token_pattern=r"[A-Za-z_]{2,}", min_df=3, max_features=20000, sublinear_tf=True)
    X = lambda idx, fit: hstack([(v1.fit_transform if fit else v1.transform)([rows[i]["message"] for i in idx]), (v2.fit_transform if fit else v2.transform)([rows[i]["diff"] for i in idx]), csr_matrix(N[idx])]).tocsr()
    return LogisticRegression(max_iter=3000, class_weight="balanced").fit(X(tr, True), y[tr]).predict_proba(X(te, False))[:, 1]
def report(p, label):
    print(f"{label}: AUC {roc_auc_score(y, p):.3f}")
    for t in (.5, .7, .9): print(f"  cut {t}: " + ", ".join(f"{n} called agent {(p[S == n] >= t).mean():.2f}" for n, _, _ in sets))
p = np.zeros(len(rows))
for tr, te in GroupKFold(5).split(rows, y, g): p[te] = fit_score(tr, te)
print(f"{len(rows)} commits in {len(set(g))} repos: " + ", ".join(f"{n} {(S == n).sum()}" for n, _, _ in sets))
report(p, "unseen repos")
if hold:
    out, inn = np.where(S == hold)[0], np.where(S != hold)[0]
    q = p.copy(); q[out] = fit_score(inn, out)
    print(f"trained without {hold}, then scored it:"); [print(f"  cut {t}: {hold} called agent {(q[out] >= t).mean():.2f}") for t in (.5, .7, .9)]
json.dump({"p": p.tolist(), "set": S.tolist()}, open("baseline_scores.json", "w"))
