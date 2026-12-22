# Turns classifier scores into the likely share of agent work in a repo. No commit is judged alone: a repo's flag rate is
# corrected by how often the classifier flags people (false) and finds agents (true), which depend on the size of the change.
#   share = (flag rate - false rate) / (true rate - false rate), within each size group
# A repo with 2021-22 commits brings its own false rate, pulled toward the overall one because it rests on 30 commits at most.
import numpy as np
BINS = [(0, 10), (10, 60), (60, 300), (300, 10**12)]
def binof(lines): return np.digitize(lines, [10, 60, 300])
class Rates:
    # early: (scores, repos, lines) of commits from January to March 2025 in the ranked repos, when hardly anyone used coding
    # agents. They are flagged about twice as often as the known human sets, so they set the false rate: stricter, and close
    # to today's code. Whatever agent work they do contain makes the result lower, not higher.
    def __init__(s, p, S, g, lines, cut=0., prior=40, own=True, early=None):
        b = binof(np.array(lines)); f = p > cut; s.cut, s.prior = cut, prior; s.t = np.zeros(4); s.f = np.zeros(4); s.own = {}
        E = early and (early[0] > cut, np.array(early[1]), binof(np.array(early[2])))
        for k in range(4):
            m = b == k; s.t[k] = np.mean([f[m & (S == q)].mean() for q in ("entire", "marked")])
            s.f[k] = np.mean([f[m & (S == q)].mean() for q in ("banned", "control")]) # half recent work, half older
        if E: s.known = s.f.copy(); s.f = np.array([E[0][E[2] == k].mean() for k in range(4)])
        if not own: return
        for u in set(g[S == "control"]) | (set(E[1]) if E else set()):
            m = (g == u) & (S == "control"); seen, exp = f[m].sum(), (s.known if E else s.f)[b[m]].sum() # flags seen, flags expected
            if E: e = E[1] == u; seen += E[0][e].sum(); exp += s.f[E[2][e]].sum()
            s.own[u] = (seen + prior * s.f.mean()) / (exp + prior * s.f.mean())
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
