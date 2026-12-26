# Repo Bankroll

One page that ranks GitHub repos by the AI tokens spent writing them, and what those tokens would cost at list price. It covers the 1,000 most starred repos and any public repo a visitor scans.

## Run it

    bun src/server.ts            # http://localhost:3000
    bun test

Run `bun install` first. Git is needed too. Settings are environment variables, all optional:

| Variable | What it does |
| --- | --- |
| `PORT`, `HOST` | Where to listen. 3000 and 0.0.0.0 by default |
| `DATA_DIR` | Where the results of visitors' scans are kept, in `pasted`. `data` by default. Put it on a disk that lasts |
| `WORK_DIR` | Where repos are copied during a scan. `/tmp` by default. Large repos need several GB |
| `GITHUB_TOKEN` | Reads star counts, and the branch names of pull requests before the first figure instead of minutes after it. It needs to read public repos only. Needed in production |
| `SCAN_USER` | The user git runs as. The Dockerfile sets `scan`, who can write only to `WORK_DIR` and can't read the server's keys. Needs the server to start as root |
| `SCANS` | `off` stops new scans and leaves everything else up |
| `SCAN_WORKERS`, `SCANS_PER_HOUR` | Scans at once (2) and from everyone together in an hour (1,500) |
| `SCAN_MINUTES`, `SCAN_DISK_GB`, `SCAN_MEMORY_GB`, `DISK_FREE_GB` | What one visitor's scan may use: 6 minutes to the first figure, 3 GB of disk, 1 GB for each git process, and never the last 3 GB of the disk |
| `TRUST_PROXY` | `fly` on Fly, `cloudflare` behind Cloudflare: which proxy header names the visitor, so the limit of 10 scans an hour applies per visitor. Only the named proxy's header is trusted |
| `SITE_NAME` | The name on the page, the share cards and the posts. `Repo Bankroll` by default |
| `PUBLIC_URL` | The site's public address, such as `https://example.com`, for share links and card images. Any other host name is redirected there. Without it, the address comes from the request and the proxy's `X-Forwarded-Proto` |

## Sharing

Every repo has its own address, `/owner/repo`. Opening it shows that repo, and scans it first if it is new. Posting it shows a share card.

The page is a check (`public/check.js` draws it for both the page and the share images). It is made out to the model maker with the most marked work, "and others" when any of the money belongs to someone else. The signature and the rosette are the repo's monthly spend; the digits along the bottom are its rank, the commits read and its tokens in millions. While a repo is scanned the amount climbs, and the signature is drawn once the figure stands. A repo that can't be read gets VOID and the reason.

- `/card/owner/repo.png`: the 1,200 by 630 card social sites show for that address, drawn on the server (`src/card.ts`, fonts in `assets/`). `/card.png` is the home page's card.
- `/front/owner/repo.png?h=1` to `h=4`: the same bill as a newspaper front page. Posting it uses `/owner/repo?front=1`.
- `/badge/owner/repo.svg`: a README badge showing the repo's cost.
- An opened repo has a share panel: the card, a post to edit with a few lines to choose from, buttons for X, Bluesky, LinkedIn, Threads, Reddit and Hacker News, copy, download, the device's own share sheet on phones, and the badge's Markdown.

Cards and page heads are cached in memory and dropped when a scan changes the ranking.

## How a number is made

1. **Read the history** (`src/git.ts`). A copy without file contents, from January 2025, default branch only. Merges belong to their pull request. A change that was cherry-picked or rebased counts once.
2. **Find the agent's mark** (`src/detect.ts`). Commit author, co-author trailers, tool footers, session links, and agent branch names. Squashing a pull request drops its branch name from git, so `src/branches.ts` asks GitHub's search for merged pull requests from `codex/`, `claude/` and the other agent branches. Review bots don't count, and neither do people who happen to be called Claude or Devin. Work without a mark is estimated separately, in step 6.
3. **Measure the change.** Lines added and removed, leaving out lock files, vendored code, JSON, snapshots and other generated files.
4. **Turn lines into tokens** (`src/estimate.ts`, `data/model.json`). The curve is fitted to public repos that publish their real token records with [Entire](https://github.com/entireio/cli). There are three curves: for a single commit, for a squashed pull request, and for a pull request whose commits are visible. The last one also uses the number of commits, which says more about the cost than the lines do.
4b. **Allow for the codebase's size** (`research/size_factor.py`, `data/files.json`). An agent reads more of a big codebase before it changes anything. In the token records, the same change cost 1.26 times the curve in codebases of 300 files or more and 0.78 times in smaller ones, so each repo's estimate is multiplied by its size class. A new scan counts its own files.
5. **Price it** (`src/prices.ts`). Official list prices, split into fresh input, cache writes, cache reads and output in the proportions the records show.
6. **Estimate the unmarked work** (`research/classify`, `data/unmarked.json`). For each ranked repo, `sample.ts` takes a random sample of the commits step 2 found no mark on. TypeSafe's Jev answers six questions about each one (`jev.py`, needs `TYPESAFE_API_KEY`), and a free word-based classifier combines those answers with the text (`model.py`). `share.py` corrects the flag rate for the classifier's mistakes, by size of change and by repo, using commits from early 2025 as the false-alarm baseline. `shares.py` scales up to all unmarked commits and prices them like marked ones; `publish.py` writes the site's data. The result is a share per repo, never a verdict on a commit. With fewer than three marked commits, the estimate counts only if its whole range is above zero (`estimate.ts`). Repos visitors paste in are checked on the spot by `src/unmarked.ts`, with the part of the classifier that needs no outside service (`free.py` trains it, `live_check.ts` compares it with the published figures: about 0.94 correlation, on average 5 points lower).
7. **Count borrowed history once** (`data/shared.json`). Four ranked repos grew out of another ranked repo. The commits they share count for the source.

A ranked repo's saved scan holds only what the commits showed. Tokens and dollars are worked out when the server starts, so a new price or a better curve applies without scanning again. A pasted repo keeps its finished result, and is scanned again when someone opens it a day later.

## What the numbers are worth

One change can easily be off by a factor of four, and the page prints the range. Totals are steadier, but every repo shares the same curve, so an error in the curve moves all of them together. Trust the order of magnitude and the rough order of the ranking, not the last digits.

- About 70 percent of the total is agent work that nobody marked, estimated per repo (step 6). It rests on a classifier, not on what a commit states. `research/catch_rate.ts` measures how much goes unmarked: of 26,927 commits that Entire stamped as made in an agent session, 47 percent carry a mark we read (Claude Code 59, Codex 6).
- Many marks name the tool but not the model. Those are priced on the same tool's named models that quarter, or on its default at the time, and each repo shows how many of its dollars rest on that.
- Effort settings appear on well under one percent of agent commits, so they are not priced.
- List price is not what anyone paid. Subscriptions and discounts are invisible from outside.
- The repos that publish token records are mostly small and keen on agents. They may not work the way a large project does.

## Refresh the data

    WORK_DIR=/big/disk bun src/bulk.ts list.txt 8      # scans each owner/name in the list that has no scan yet

`data/top.json` is the list of the 1,000 most starred repos with their star counts. To scan a repo again, delete its file in `data/scans` first. ClickHouse and other very large repos need about 15 GB of free disk each.

To refit the curves, run `research/extract_receipts.py` on a clone of each repo that publishes token records, with its checkpoint refs fetched, then:

    python3 research/fit.py receipts/ calibration.json
    bun research/build_model.ts calibration.json survey.json

`bun research/snapshot.ts out.html`, with the server running, writes the whole ranking as one file that needs no server. It can't scan, so it replays the scans in `research/replays.json`.

`research/council` holds the two independent reviews, by Codex and Antigravity, that the method is based on.

## While a pasted repo is scanned

The page shows the scan as it happens. It asks `/api/scan/owner/name` for news a few times a second, and gets:

- **How big it is, first.** GitHub's API gives the exact number of commits since January 2025 in under a second. A repo over the limit, or a name that doesn't exist, is refused then, before anything is copied. This takes two API calls a scan, so set `GITHUB_TOKEN`: without it GitHub allows 60 an hour, and the count is left out once they are used up.
- **About how long it takes.** Worked out from the number of commits, and corrected by how fast this server's last scans were (`usual` and `pace` in `src/server.ts`).
- **The money so far.** `readHistory` prices signed commits in batches while the next batch downloads. A batch never splits a pull request, so the running figure ends exactly at the marked total. The likely unmarked work comes with the final figure.

The scan belongs to the server, not to the page. Reloading, or opening the repo's link elsewhere, joins the scan that is running.

## What a pasted repo can and can't do

Nothing in a repo is ever run. A scan makes a bare copy with no working files, reads it with git and deletes it. Only `github.com/owner/name` is fetched, over https, and the name is checked before git sees it.

- Limits on each visitor's scan are in `src/limits.ts`. Over any of them, git and its helpers are killed and the copy is deleted. `src/bulk.ts` is not held to them.
- The limits stop git, not our own code, and a clock can't fire while that code is busy. So anything that reads commit messages, names or paths has to stay quick however long or odd they are. `test/hostile.test.ts` checks that.
- Only the finished result of a pasted repo is kept, a few KB, and it replaces the last one in one step.
- Git is first in line to be ended if the Machine runs out of memory, ahead of the site.
- Each address gets 10 scans an hour, one running and one waiting. A /64 of IPv6 counts as one address. Another site can't call the scan address from a visitor's browser, but it can send them to `/owner/repo`, which scans that repo as theirs.
- The ranking holds only the repos in `data/top.json`, because anyone can forge agent commits in a repo of their own. A pasted repo gets its own page, images and the place it would take.
- Not covered: a flood from many addresses can still fill the queue, so new visitors would wait. Everything already scanned keeps working. `SCANS=off` is the switch for that.
