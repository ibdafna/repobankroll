# python3 research/classify/publish.py <shares.json>   Writes what the site needs: data/unmarked.json and data/shared.json.
# A repo with no mark at all gets a figure only when its range stays above zero: people who avoid agents must not be billed for a guess.
import sys, json, gzip, glob, os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../data/"); d = json.load(open(sys.argv[1])); scans = {}
for f in glob.glob(R + "scans/*.json.gz"): r = json.loads(gzip.open(f).read()); scans[r["repo"]] = r
out, held = {}, 0
for u, r in d["repos"].items():
    if r["share"] <= 0 or r["usd"] <= 0: continue
    if not scans[u]["commits"] and not (r["shareLow"] > 0 and r["low"] > 0): held += 1; continue
    out[u.lower()] = {"commits": round(r["share"] * r["n"]), "of": r["n"], "share": round(r["share"], 3), "usd": round(r["usd"], 2), "low": round(r["low"], 2), "high": round(r["high"], 2), "tokens": round(r["tokens"]), "months": {k: round(v, 4) for k, v in r["months"].items()}}
meta = {k: d[k] for k in ("sens", "found", "false", "known", "sampled")}
json.dump({"meta": meta, "checked": sorted(u.lower() for u in d["repos"]), "repos": out}, open(R + "unmarked.json", "w"), separators=(",", ":"))
shared = {}
for a, (b, ids) in d["ids"].items():
    own = {c["sha"][:14] for c in scans[a]["commits"]} & {c["sha"][:14] for c in scans[b]["commits"]}
    shared[a.lower()] = {"source": b, "commits": len(ids) + len(own), "marked": sorted(own)}
json.dump(shared, open(R + "shared.json", "w"), separators=(",", ":"))
print(len(out), "repos with likely unmarked work,", held, "without any mark held at $0;", {k: (v["source"], v["commits"], len(v["marked"])) for k, v in shared.items()})
