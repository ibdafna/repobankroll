# Turns classifier scores into the likely share of agent work in a repo. No commit is judged alone: a repo's flag rate is
# corrected by how often the classifier flags people (false) and finds agents (true), which depend on the size of the change.
#   share = (flag rate - false rate) / (true rate - false rate), within each size group
# A repo with 2021-22 commits brings its own false rate, pulled toward the overall one because it rests on 30 commits at most.
import numpy as np
BINS = [(0, 10), (10, 60), (60, 300), (300, 10**12)]
def binof(lines): return np.digitize(lines, [10, 60, 300])
class Rates:
    def __init__(s, p, S, g, lines, cut=0., prior=40, own=True):
        b = binof(np.array(lines)); f = p > cut; s.cut, s.prior = cut, prior; s.t = np.zeros(4); s.f = np.zeros(4); s.own = {}
        for k in range(4):
            m = b == k; s.t[k] = np.mean([f[m & (S == q)].mean() for q in ("entire", "marked")])
            s.f[k] = np.mean([f[m & (S == q)].mean() for q in ("banned", "control")]) # half recent work, half older
        for u in set(g[S == "control"]) if own else ():
            m = (g == u) & (S == "control"); e = s.f[b[m]].sum(); s.own[u] = (f[m].sum() + prior * s.f.mean()) / (e + prior * s.f.mean()) # flags seen over flags expected
    def false(s, repo): return np.minimum(s.f * s.own.get(repo, 1.), .6)
def share(R, repo, p, lines, cost, rng=None, boots=0):
    # returns (share of commits, share of cost) that is likely agent work, and a list of the same from resampled commits
    b = binof(lines); fl = p > R.cut; f = R.false(repo); w = (fl - f[b]) / (R.t[b] - f[b]) # an unbiased, noisy guess for each commit; only its average means anything
    est = lambda i, w=w: (float(np.clip(w[i].mean(), 0, 1)), float(np.clip((w[i] * cost[i]).sum() / max(cost[i].sum(), 1e-9), 0, 1)))
    a = np.arange(len(p)); out = []
    for _ in range(boots):
        i = rng.choice(a, len(a)); d = f * np.exp(rng.normal(0, .5)); t = np.clip(R.t + rng.normal(0, .1), .3, .99); d = np.minimum(d, t - .1) # the rates are uncertain too
        out.append(est(i, (fl - d[b]) / (t[b] - d[b])))
    return est(a), out
