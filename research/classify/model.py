# Shared by fit_check.py and shares.py: loads known-answer commits with Jev's answers, and the combined classifier.
import json, re, numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from scipy.sparse import hstack, csr_matrix
QS = ["agent", "message", "narrates", "plain", "shorthand", "thorough"]
def load(sets, jevs, drop):
    J = {}
    for f in jevs:
        for r in map(json.loads, open(f)): J[r["repo"], r["sha"]] = [r["a"][q] for q in QS]
    out, seen = [], set()
    for n, k, f in sets:
        for l in open(f):
            r = json.loads(l); key = (r["repo"], r["sha"])
            if key in drop or key in seen or key not in J: continue
            seen.add(key); out.append(dict(r, set=n, y=int(k == "agent"), a=J[key]))
    return out
def logit(a): a = np.clip(np.array(a, float), .005, .995); return np.log(a / (1 - a))
def num(r):
    m = r["message"]; ls = m.split("\n")
    return [len(m) ** .5, len(ls), sum(l.lstrip().startswith(("-", "*")) for l in ls), np.log1p(r["lines"]), min(len(r["files"]), 40),
            int(bool(re.match(r"^(feat|fix|chore|docs|refactor|test|perf|ci|build|style)(\(.+?\))?!?:", m))), m.count("`"), len(re.findall(r"^\s*#", r["diff"], re.M))]
class Both:
    # Digits are left out of the words: years and version numbers would tell old from new, not person from agent.
    def fit(self, rows, y, w=None):
        self.v1 = TfidfVectorizer(token_pattern=r"[A-Za-z_]{2,}", ngram_range=(1, 2), min_df=3, max_features=20000, sublinear_tf=True); self.v2 = TfidfVectorizer(token_pattern=r"[A-Za-z_]{2,}", min_df=3, max_features=20000, sublinear_tf=True)
        self.v1.fit([r["message"] for r in rows]); self.v2.fit([r["diff"] for r in rows]); N = np.array([num(r) for r in rows], float); self.mu, self.sd = N.mean(0), N.std(0) + 1e-9
        self.m = LogisticRegression(max_iter=4000).fit(self.X(rows), y, sample_weight=w); return self
    def X(self, rows):
        N = (np.array([num(r) for r in rows], float) - self.mu) / self.sd
        return hstack([self.v1.transform([r["message"] for r in rows]), self.v2.transform([r["diff"] for r in rows]), csr_matrix(N), csr_matrix(logit([r["a"] for r in rows]))]).tocsr()
    def score(self, rows): return self.m.decision_function(self.X(rows))
def weights(rows):
    # Each side counts the same in total. Among human commits, half the weight is 2025+ work, so being recent is not evidence of an agent.
    S = np.array([r["set"] for r in rows]); w = np.zeros(len(rows)); share = {"entire": .5, "marked": .5, "banned": .5, "control": .5, "old": 0}
    for s in set(S): w[S == s] = share[s] / (S == s).sum()
    return w * len(rows) / w.sum()
