# python3 -I research/classify/jev.py out.jsonl name:agent|human:file.jsonl ... [--limit n]
# Asks TypeSafe's Jev about each known-answer commit and keeps the answers in out.jsonl, so a stopped run carries on.
# The key comes from TYPESAFE_API_KEY. Only what collect.ts kept is sent: message without trailers, files, start of the diff.
# No repo name, author or date goes out, so Jev can't answer from knowing the project.
import sys, os, json, time, random, threading, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
args = sys.argv[1:]; limit = int(args[args.index("--limit") + 1]) if "--limit" in args else None
out, sets = args[0], [a.split(":", 2) for a in args[1:] if a.count(":") == 2]
KEY = os.environ.get("TYPESAFE_API_KEY") or sys.exit("TYPESAFE_API_KEY is not set")
URL = os.environ.get("TYPESAFE_URL", "https://api.typesafe.ai/v1/systemone")
Q = lambda i, t=None, f=None: {"type": "noul", "instructions": i, **({"criteria": {"true": t, "false": f}} if t else {})}
QUESTIONS = {
    "agent": Q("Was this commit written by an AI coding agent, such as Claude Code, Codex or Cursor, rather than typed by a person?",
               "The message and code read as produced by an AI coding agent: a thorough, evenly structured explanation of what changed and why, comments that narrate the code, broad and tidy changes with tests or docs alongside",
               "The message and code read as typed by a person: terse, informal or uneven wording, project shorthand, small targeted edits, little narration"),
    "plain": Q("Was this commit written by an AI agent?"),
    "message": Q("Does the commit message read as if a language model wrote it?"),
    "narrates": Q("Do comments added in the diff explain or narrate the code more than an experienced developer usually would?"),
    "thorough": Q("Does this commit add tests, docs or edge-case handling beyond the main change it describes?"),
    "shorthand": Q("Does the commit message use terse shorthand, slang or an informal personal voice?"),
}
done = set()
if os.path.exists(out): done = {(r["set"], r["repo"], r["sha"]) for r in map(json.loads, open(out))}
todo = []
for n, k, f in sets:
    rows = [json.loads(l) for l in open(f) if l.strip()]
    if limit: random.Random(1).shuffle(rows); rows = rows[:limit]
    todo += [(n, k, r) for r in rows if (n, r["repo"], r["sha"]) not in done]
lock, tok, bad, fh = threading.Lock(), [0], [0], open(out, "a")
def ask(job):
    n, k, r = job
    state = {"commit_message": r["message"][:4000], "files_changed": [f"{p} +{a} -{d}" for p, a, d in r["files"][:40]], "start_of_diff": r["diff"][:8000]}
    body = json.dumps({"model": "jev-latest", "state": state, "questions": QUESTIONS}).encode()
    for i in range(7):
        try:
            q = urllib.request.Request(URL, body, {"Authorization": "Bearer " + KEY, "Content-Type": "application/json", "User-Agent": "commit-classifier"})
            d = json.load(urllib.request.urlopen(q, timeout=60)); break
        except urllib.error.HTTPError as e:
            if e.code == 401: print("the key was refused (401)", flush=True); os._exit(1)
            if e.code not in (429, 500, 502, 503, 529) or i == 6:
                with lock: bad[0] += 1; print("skipped", e.code, e.read()[:200], flush=True)
                return
        except OSError as e:
            if i == 6:
                with lock: bad[0] += 1; print("skipped", e, flush=True)
                return
        time.sleep(min(30, 2 ** i) * (.5 + random.random()))
    with lock:
        tok[0] += d["usage"]["input_tokens"]
        fh.write(json.dumps({"set": n, "y": int(k == "agent"), "repo": r["repo"], "sha": r["sha"], "model": d["model"], "a": {q: v["noul"] for q, v in d["answers"].items()}}) + "\n"); fh.flush()
t = time.time()
with ThreadPoolExecutor(int(os.environ.get("JOBS", 12))) as ex: list(ex.map(ask, todo))
print(f"asked {len(todo) - bad[0]}, failed {bad[0]}, already had {len(done)}; {tok[0]:,} input tokens in {time.time() - t:.0f}s")
