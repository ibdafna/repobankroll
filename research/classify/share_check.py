# python3 research/classify/share_check.py <cls dir>   Mixes known commits into made-up repos and checks the share comes back right.
import sys, json, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from share import *
o = json.load(open(sys.argv[1] + "/oof.json")); p, S, g, L = (np.array(o[k]) for k in ("p", "set", "repo", "lines")); y = np.isin(S, ["entire", "marked"]); rng = np.random.default_rng(3)
A = [u for u in set(g[y]) if (y & (g == u)).sum() >= 15]; H = [u for u in set(g[~y]) if (~y & (g == u)).sum() >= 25]; B = sorted(set(g[S == "banned"]))
for cut in (-.5, 0., .5, 1.):
    print(f"cut {cut}")
    for pi in (0, .05, .2, .5, .8):
        E, C, cov = [], [], []
        for _ in range(150):
            a, h = rng.choice(A), (rng.choice(B) if rng.random() < .5 else rng.choice(H)); hold = (g != a) & (g != h) # rates never see the repos being tested
            R = Rates(p[hold], S[hold], g[hold], L[hold], cut, own=False); n = 100; k = rng.binomial(n, pi)
            i = np.concatenate([rng.choice(np.where(y & (g == a))[0], k), rng.choice(np.where(~y & (g == h))[0], n - k)]).astype(int); c = np.minimum(np.maximum(L[i], 1), 8000) ** .3
            (s, sc), bs = share(R, "?", p[i], L[i], c, rng, 60); E.append(s - k / n); lo, hi = np.percentile([x[0] for x in bs], [10, 90]); cov.append(lo - .005 <= k / n <= hi + .005)
        E = np.array(E); print(f"  true share {pi:.0%}: average error {E.mean():+.3f}, typical miss {np.median(abs(E)):.3f}, worst tenth {np.percentile(abs(E), 90):.3f}, inside the 80% range {np.mean(cov):.0%}")
