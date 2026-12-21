# Methodology for ranking public GitHub repos by estimated AI spend

Public git history never holds invoices, yet it carries far more signal than most people assume. After cloning 30+ public repositories, auditing 912 calibration rows, and extracting 703 deduplicated coding-agent sessions with exact token logs, I recommend a four-tier pipeline that ranks repositories strictly on **Observed Agent Spend** at API list prices and shows explicit uncertainty bands.

- **Tier 0, exact telemetry in-repo.** Repositories publishing `Entire` checkpoints under `refs/entire/checkpoints/*` contain exact fresh input, cache write, cache read, and output tokens per session. Read them directly.
- **Tier 1, exact line and model notes.** Repositories publishing `git-ai` notes under `refs/notes/ai` or `refs/ai/authorship/*` give exact tool, model, and AI-authored lines, even for silent IDE agents.
- **Tier 2, explicit commit attribution.** Match verified bot IDs, trailers, footers, and merged PR branch prefixes, estimate tokens from cleaned diffs, and map model and date to list prices.
- **Tier 3, undisclosed agent use.** Exclude from the headline ranking. Never tag individual human commits as AI via code stylometry.

---

## A. Detection and false positives

Cloning 30+ live repositories and querying the GitHub Users API for numeric bot IDs turned up two traps that break naive parsers. First, three GitHub Apps share the login `Copilot` in `+Copilot@users.noreply.github.com`: Coding Agent (`198982749`), Copilot CLI / VS Code Agent Mode (`223556219`), and **Copilot PR Reviewer / Autofix (`175728472`)**. Matching the email without the numeric ID bills review suggestions as Coding Agent work. Second, real human contributors use handles like `Devin`, `juleswritescode`, `Aiden Cline`, and `sidhantgoyal-droid`. Anchor every rule on numeric bot IDs, exact emails, structured trailers, or GitHub merge-subject grammar `^Merge pull request #\d+ from [^/]+/<prefix>/`.

| Agent | Author / numeric bot ID | Committer (if distinct) | Trailers and footers | Branch prefix | Names model? | Verified commit / repo evidence |
|---|---|---|---|---|---|---|
| **Claude Code** | Human (CLI); `Claude <noreply@anthropic.com>` (web); `claude[bot]` (`209825114`) | `GitHub <noreply@github.com>` or `Claude` | `Co-Authored-By: Claude <Model> <noreply@anthropic.com>`; `Claude-Generated-By: Claude Code (cli/<model>=100%)`; `Claude-Session:`; footer ``🤖 Generated with [Claude Code](https://claude.com/claude-code)`` | `claude/` | **Yes (default from late 2025)**: `Claude Opus 4.5` to `5.5`, `Sonnet 4.5` to `5.5`, `Fable 5` to `5.2`, `Mythos 5.2`, optional `(1M context)` | `vercel/ai@7a83415bd0` (2026-12-20, Opus 5.5); `anthropics/claude-code@cc70d3ab50`; `posthog/posthog@efb0ee66a4` |
| **OpenAI Codex** | Human (CLI/Cloud default is **silent**); bots: `openai-codex[bot]` (`215057067`), `codex[bot]` (`29005841`, legacy) | Human or `GitHub` | **None by default.** User-configured trailers seen: `Co-authored-by: Codex <noreply@openai.com>`, `<codex@openai.com>`, `Codex (GPT-6)` | `codex/` (strongest public signal for Codex Cloud) | **No by default** | `git-ai-project/git-ai@f5f652ef9f` (`codex/` merge) + child `a00c9164ad` (no trailer); `OpenHands@cfae46fe93`; `zed@5a534d7b5d` |
| **GitHub Copilot** | Coding Agent: `198982749+Copilot@users.noreply.github.com` (`copilot-swe-agent[bot]`); CLI/IDE: `223556219+Copilot@users.noreply.github.com`; legacy `167198135+copilot[bot]` | `GitHub <noreply@github.com>` | `Co-authored-by: Copilot <223556219+Copilot@...>` or `198982749`; `Copilot-Session: <uuid>`; footer ``🤖 Authored with GitHub Copilot on behalf of @<user>.`` | `copilot/` | **No** | `sounny/whatismyip@70d0388a7a`, `04a65fd55d` (`198982749`); `microsoft/vscode@51a0b2b0b6` (5,068x `223556219`) |
| **Cursor** | Human or `cursoragent` (`199161495`, `cursoragent@cursor.com`) | Human or `GitHub` | `Co-authored-by: Cursor <cursoragent@cursor.com>` or `Cursor Agent`; `Made-with: Cursor` (2026); `Grok Build <cursoragent@cursor.com>` | `cursor/` | **No** | `entireio/cli@5ce22dfa3b` (`Made-with: Cursor`); `cline/cline@9188238f16`; `x402@0bab0907e0` (`Grok Build`) |
| **Devin** | `Devin AI` / `devin-ai-integration[bot]` (`158243242`) | Same or `GitHub` | `Co-authored-by: Devin AI <158243242+devin-ai-integration[bot]@users.noreply.github.com>` | `devin/<unix-ts>-<slug>` | **No** | `git-ai@cba8fbb8d6`, `118f1084f4`; `calcom/cal.com@a1587f2806` (725x) |
| **Jules** | `google-labs-jules[bot]` (`161369871`) | Same or `GitHub` | None by default (bot author is primary) | Often `<slug>-<19-digit-id>` instead of `jules/` | **No** | `sounny/gis@93110f1de6`, `32e78c5f13` |
| **Gemini CLI** | Local CLI: **silent**; Action: `gemini-cli[bot]` (`218312386`) | `GitHub` | Action: `Co-authored-by: gemini-cli[bot] <gemini-cli[bot]@users.noreply.github.com>` | None verified `[UNVERIFIED]` | **No** | `google-gemini/gemini-cli@363854172f` (distinct from release `gemini-cli-robot` `224641728`) |
| **Antigravity** | Local IDE/CLI: **silent by default** | Human or `GitHub` | Opt-in: `Co-authored-by: Antigravity <noreply@google.com>`; footer `Generated with Antigravity (<model>)` | None | **Optional in footer** (`gemini-4-neon-high`) | `kenn-io/msgvault@815198dd55` (2026-12-21); `wzz6423/zisla@9958147490` |
| **Aider** | Legacy `<Human> (aider) <email>` | `<Human> (aider)` if flag set | Default: `Co-authored-by: aider (<model>) <aider@aider.chat>` (pre-Apr 2025: `<noreply@aider.dev>`) | None | **Yes (exact LiteLLM ID)** | `Aider-AI/aider@308b1546a0` (`aider (gpt-5.4)`), `1d42690824`, `aider/repo.py` |
| **OpenCode** | Local CLI: **silent**; Action: `opencode-agent[bot]` (`219766164`) | `GitHub` | `Co-authored-by: OpenCode <opencode@anomaly.co>` (also `@anomalyco.com`, `agent@opencode.ai`); footer ``🤖 Generated with [OpenCode](https://opencode.ai)`` | None | **No** | `anomalyco/opencode@4a96d1491e`, `285ae0a4e7`; `vercel/ai@5107fa3c98` |
| **Amp** | Human, `Amp <amp@ampcode.com>`, or `amp-for-github[bot]` (`211718141`) | Same or `GitHub` | `Amp-Thread-ID: https://ampcode.com/threads/T-<uuid>` (default on) + `Co-authored-by: Amp <amp@ampcode.com>` | None | **No** | `entireio/cli@a564a68c80`; `shiheishan/pandora@87412ca2a2`; `relay-docs@93a0973507` |
| **Factory Droid** | Human or `factory-droid[bot]` (`138933559`) | `GitHub` or human | `Co-authored-by: factory-droid[bot] <138933559+factory-droid[bot]@users.noreply.github.com>` | `droid/` | **No** | `Factory-AI/droid-action@1b2f183547` (471x), `c433446a28` |
| **OpenHands** | `OpenHands <opendevin@all-hands.dev>`, `OpenHands Bot <contact@all-hands.dev>`, `openhands-agent` (`175740463`) | Same or `GitHub` | `Co-authored-by: openhands <openhands@all-hands.dev>` or `175740463+openhands-agent` | `openhands/` `[UNVERIFIED in merges]` | **No** | `OpenHands/OpenHands@bbb2845b8b`, `b360d54fd5` (378x) |
| **Windsurf** | **Silent by default** (no `windsurf[bot]` app) | Human | None by default (only via `git-ai` IDE hook) | None | **No** | `TNT-Likely/BeeCount-Cloud@4dafc31817`; `git-ai-project/git-ai:README.md` |
| **Kilo Code** | Local IDE/CLI: **silent**; Cloud: `kiloconnect[bot]` (`240665456`) | Same or `GitHub` | None on local commits | `kilo/` | **No** | `Kilo-Org/kilocode@0a37f82def`, `caf1f6069a` |
| **Roo Code** | Local IDE: **silent**; Cloud: `roomote[bot]` (`219738659` legacy, `263205322` current) | `GitHub` | `Co-authored-by: Roo Code <roomote@roocode.com>` or `roomote[bot]` | None (squash) | **No** | `RooCodeInc/Roo-Code@c4547d25c5` (361x) |
| **Lovable** | `gpt-engineer-app[bot]` (`159125892`) or `lovable-dev[bot]` (same ID `159125892`) | Same (direct push) | `Co-authored-by: <human>` (bot is author) | Direct to `main` | **No** | `wrccdesign/prezado@d16fd73038` (2026-12-21) |
| **Replit Agent** | `Replit Agent <agent@replit.com>`; `replit-agent` (`207944715`) | Same | `Replit-Commit-Author: Agent`, `Replit-Commit-Session-Id:`, `Replit-Commit-Checkpoint-Type:` | Direct to `main` | **No** | `yt2178/InteractiveTriviaManager@ca3bdb626d`, `896f4a695b` |
| **Junie / Kiro / Q / Cline** | `junie-agent` (`247260674`), `junie-jetbrains[bot]` (`294193941`), `kiro-agent` (`244629292`/`245459735`), `cline-cloud[bot]` (`276134852`) | Same or `GitHub` | `Junie <junie@jetbrains.com>`; `Kiro Agent`; ``🤖 Assisted by [Amazon Q Developer]``; `Cline Agent` | `junie/` | **No** | `JetBrains/junie-github-action@6943c14c38`; `awslabs/cli-agent-orchestrator@16f2138f60`; `cline/cline@55a133b751` |
| **Structured refs** | `Entire` (`refs/entire/checkpoints/*`), `git-ai` (`refs/notes/ai`, `refs/ai/authorship/*`) | n/a | `Entire-Checkpoint: <12-hex or ULID>` | n/a | **Yes** (`git-ai` and Entire v2+) | `entireio/cli` (3,596+ checkpoints); `git-ai-project/git-ai` (`authorship/3.0.0`) |

**Mandatory false-positive filters:**

| Failure mode | Exact exclusions and deduplication rules |
|---|---|
| **Dependency, CI, release, deploy bots** | Drop `dependabot[bot]` (`49699333`), `renovate[bot]` (`29139614`), `github-actions[bot]` (`41898282`), `pre-commit-ci[bot]` (`66853113`), `release-please[bot]` (`55107282`), `autofix-ci[bot]` (`114827586`), `mintlify[bot]` (`109931778`), `vercel[bot]` (`35613825`), internal release bots (`gemini-cli-robot`, `openhands-release-bot[bot]`), and **Replit publish commits** carrying `Replit-Commit-Author: Deployment`. |
| **Review-only bots via "Apply suggestion"** | Exclude `Copilot Autofix` (`175728472+Copilot`), `coderabbitai[bot]` (`136622811`), `gemini-code-assist[bot]` (`176961590`), `cubic-dev-ai[bot]` (`191113872`), `ellipsis-dev[bot]` (`65095814`), `greptile-apps[bot]` (`165735046`), `cursor[bot]` (`206951365`, Bugbot), `sourcery-ai[bot]` (`58596630`), and `chatgpt-codex-connector[bot]` (`199175422`) unless sole commit author with a multi-file patch. |
| **Merge duplicates** | Never score diffs on 2-parent merge commits; use `--no-merges` for diff sizing. Propagate merge-subject prefixes (`codex/`, `devin/`, `copilot/`, `droid/`) down to unlabelled commits on the second parent. |
| **Squash-merge trailer inflation** | GitHub squash-merges (`Committer: GitHub <noreply@github.com>`) union every `Co-authored-by:` in the PR, so one agent fix in a 10-commit PR tags the whole diff. On mixed human+agent squash commits without Tier 0/1 data, apply a `0.5` fractional weight `[ASSUMPTION]`, or query PR commits via GitHub API on top-ranked repos. |
| **Reverts, vendored, generated, lockfiles** | Skip commits matching `^Revert "`. Strip lockfiles (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, `Cargo.lock`, `go.sum`, `uv.lock`), `vendor/`, `dist/`, `node_modules/`, minified files, snapshots, and `linguist-generated` paths before computing `L` and `F`. |

---

## B. Inferring the model when unnamed

Only Claude Code from late 2025 onward, Aider, `git-ai`, Entire v2+, and opt-in Antigravity footers name the model. For every other tool, infer the model from `(tool, commit_date)` using the dated defaults below. For BYOK and Auto-routing tools like Cursor, 2026 Copilot, OpenCode, Kilo, OpenHands, Lovable, and Replit, price against a dated mixture prior, such as 60% house or budget model plus 40% frontier model for 2026 Cursor Auto `[ASSUMPTION]`, and carry the inter-model spread into the uncertainty band.

| Tool | Early 2025 (Jan to Apr) | Mid 2025 (May to Oct) | Late 2025 (Nov to Dec) | H1 2026 (Jan to Jun) | H2 2026 (Jul to Dec) |
|---|---|---|---|---|---|
| **Claude Code** | Claude 3.7 Sonnet (Feb 24) | Sonnet 4 (May 22) then Sonnet 4.5 (Sep 29) | Sonnet 4.5 / Opus 4.5 (Nov 24) | Opus 4.6 (Feb 4), Sonnet 4.6 (Feb 17), Opus 4.7 (Apr 16), Opus 4.8 (May 28), Sonnet 5 (Jun 30) | Opus 5 (Jul 24), Opus 5.5 (Sep 22), Sonnet 5.5 (Sep 28), Fable 5.2 (Nov 9, heavy default) |
| **OpenAI Codex** | `o4-mini` (CLI, Apr 16) | `codex-mini-latest` (CLI) / `codex-1` [o3] (Cloud, May 16) then `GPT-5-Codex` (Sep 15) | `GPT-5.1-Codex` (Nov 13) then `GPT-5.2-Codex` (Dec 18) | `GPT-5.3-Codex` (Feb 5) then `GPT-5.4` (Mar 5) | `GPT-5.6 Sol` (Jul 9) then `GPT-6.2 Sol` (Sep 22) then `GPT-6.3 Astra` (Dec 11) |
| **GitHub Copilot** | GPT-4o / GPT-4.1 (IDE); Sonnet 3.5/3.7 | **Claude Sonnet 4** (Coding Agent, May 19) then **Sonnet 4.5** (Sep 29) | Claude Sonnet 4.5 | Multi-model Auto: Sonnet 4.6, GPT-5.3-Codex | Multi-model Auto: Sonnet 5/5.5, GPT-6 Astra, Gemini 4 |
| **Cursor** | Sonnet 3.5 then 3.7 (Feb 24) | Auto (Sonnet 4, Sonnet 4.5, GPT-5) | Auto + **Composer 1** (Oct 29) | Composer 1.5 (Feb), **Composer 2** (Mar), **Composer 2.5** (May) + frontier | Auto heavily routed to Composer 2.5 / Fast + frontier Sonnet/Opus/GPT |
| **Devin** | Managed Claude 3.5/3.7 + o3 `[ASSUMPTION]` | Managed Claude 4/4.5 + GPT-5 `[ASSUMPTION]` | Multi-model + **SWE-1 / 1.5** (Dec) | SWE-1.5 + Claude 4.5/5 + GPT-5.5 | **Devin Fusion**: Opus 5.5 / Fable 5.1 / GPT-6 Sol + **SWE-2 Flash** |
| **Jules** | Private preview | **Gemini 2.5 Pro** (May beta) | **Gemini 3 Flash** / 3 Pro (Dec) | Gemini 3 Flash / 3 Pro | Gemini 4 Hydrogen / Carbon `[ASSUMPTION on exact date]` |
| **Gemini CLI** | Not launched | **Gemini 2.5 Pro** (Jun 25) | **Gemini 3 Pro** (Nov 18) / 3 Flash | Sunset into Antigravity CLI (May 2026) | Retired |
| **Antigravity** | Not launched | Not launched | **Gemini 3 Pro** (Nov 18) | **Gemini 3.1 Pro** (Feb 19) / 3 Flash | **Gemini 4 Carbon** / **Gemini 4 Hydrogen** (Q4) |
| **Amp** | Not launched | **Sonnet 4** (May) then **Sonnet 4.5** (Sep 29) | Smart = **Opus 4.5** (Nov 24); Rush = Haiku 4.5 | Smart = **Opus 4.6 to 4.8**; Deep = GPT-5.2/5.3-Codex | Jul: Dial medium switched to **GPT-5.6 Sol**; Nov: Model Selector (Staff Picks **Opus 5.5**, **GPT-6.3 Astra**) |
| **Windsurf** | Sonnet 3.5/3.7 + Cascade Base | **SWE-1** / SWE-1-lite (May) + frontier | **SWE-1.5** (Dec Cognition acquisition) | SWE-1.5 / SWE-2 + Claude 4.5/5 | **SWE-2 / 2.1 / 2 Flash** + frontier Claude/GPT |
| **Aider / OpenCode / OpenHands / Factory / Kilo / Roo** | BYOK: Sonnet 3.5/3.7, DeepSeek R1/V3 | BYOK: Sonnet 4/4.5, GPT-5, Grok Code Fast 1, Qwen3-Coder | BYOK: Opus 4.5, DeepSeek V3.2, MiniMax M2 | BYOK: Opus 4.6/4.8, GPT-5.3/5.4, GLM-5, DeepSeek V4 (Roo wound down May 2026) | BYOK: Sonnet 5.5, Opus 5.5, GPT-6 Sol/Astra, DeepSeek V4.1, GLM-5.2/5.3, Kimi K2.7/K3 |
| **Lovable / Replit** | Claude 3.5 then 3.7 Sonnet | Lovable Agent (Jul, multi-model); Replit Sonnet 4 `[ASSUMPTION]` | Multi-model managed routing | Replit **Auto mode** default (mid-2026); Lovable LovaBench routing | Managed multi-model routing (Claude, GPT, Gemini, DeepSeek, Kimi) |

---

## C. Tokens per commit: ground truth and formula

The worst mistake a token estimator can make is assuming tokens scale linearly with changed lines. We extracted **703 deduplicated Entire sessions covering 1,672 commits** across 4 public repos (`entireio/cli`, `dhamnaik-lab/Eod-Charting-Platform`, `0Faust/MephistoOS`, `maxforasteiro/trmnl-byos-rs`), 195 SWE-rebench and Vals.ai rows, 12 rows from three 2026 arXiv papers (`2607.12161`, `2610.04433`, `2611.22238`), and Anthropic's cost docs. All 912 raw rows are in `calibration_data.csv`.

Auditing the Entire logs caught two bugs we fixed before fitting. Entire stores cumulative totals across multi-checkpoint sessions, so raw per-checkpoint sums double-count by ~2x; we deduplicated by `(repo, session_id)`. Also, in 48 of 128 Codex sessions, an early parser logged OpenAI's inclusive `input_tokens` without subtracting `cache_read_tokens`; subtracting `cache_read_tokens` where `fresh_in >= cache_read` and `cache_write == 0` recovered the true split of 4.9% fresh input, 94.6% cache read, and 0.28% output.

| Ground-truth source | Scope (n) | Changed lines med [IQR] | Total tokens / unit med [IQR], p10 to p90 | Output tokens / unit med [IQR] | Pool-weighted token mix (fresh_in / cache_wr / cache_rd / out) |
|---|---|---|---|---|---|
| **Entire 4 repos (deduped sessions)** | 703 sess / 1,672 commits | 140 [38 to 420] | **3.66M** [1.24M to 9.42M], 0.46M to 20.87M (mean 9.63M) | **7,314** [2,184 to 21,133] | 5.38% / 1.60% / 92.82% / 0.20% |
| **Entire Claude Code (deduped)** | 547 sess / 1,279 commits | 119 [29 to 420] | **3.16M** [1.02M to 8.10M], 0.43M to 18.09M | **5,536** [1,535 to 15,954] | **0.06% / 2.16% / 97.60% / 0.19%** |
| **Entire Codex (corrected)** | 128 sess / 299 commits | 208 [74 to 584] | **5.66M** (mean 16.23M) | **20,468** [8,867 to 44,251] | **4.88% / 0.00%* / 94.60% / 0.28%** |
| **SWE-rebench (all models/agents)** | 109 runs (68 w/ cache %) | 35 code / 104 w/ tests | **1.69M** [1.07M to 2.45M], 0.60M to 3.81M | ~15k to 35k | Median cache read **91.4%** [82.7% to 94.9%] |
| **SWE-rebench production agents** | Claude Code / Codex / Cursor / Junie | 35 code | **2.44M / 1.69M / 1.36M / 1.63M** ($2.70 / $1.29 / $0.31 / $1.13) | n/a | **92.8% / 92.8% / 95.5% / 87.5%** cached |
| **Vals.ai SWE-bench Verified** | 78 runs | 7 code / 25 w/ tests | **1.34M** [0.96M to 2.00M], 0.67M to 2.58M (med $0.51) | n/a | n/a |
| **Anthropic `/cost` docs example** | 1 Sonnet 4.6 session | n/a | **996.5k** ($0.55) | 5,300 | **0.12% / 5.02% / 94.33% / 0.53%** |

*\*Raw Codex pool has 0.23% `cache_write` from mixed multi-agent sessions; pure OpenAI sessions have 0%.*

**Formula.** Agents spend ~59% of output turns on retrieval and diagnosis per `arXiv:2607.12161` and pay a large per-step preamble of 16.6k tokens in Claude Code vs 7.0k in OpenCode per `arXiv:2610.04433`. Total tokens therefore scale sublinearly with diff size. Fitting log-log OLS on cleaned per-commit diff lines $L_{\text{eff}} = \min(\max(L_{\text{code}}, 1), 2000)$ and touched code files $F_{\text{eff}} = \min(\max(F_{\text{code}}, 1), 30)$ on `entireio/cli` ($n = 680$ sessions) yields:

$$\hat{T}_{\text{med},i} = 6.01 \times 10^5 \cdot L_{\text{eff},i}^{0.353} \cdot F_{\text{eff},i}^{0.266} \cdot m_{\text{tool}}$$

Per-commit token spend is heavily right-skewed with residual $\sigma_{\text{commit}} = 0.55\text{ dex}$, a `3.58x` 1-sigma scatter. Summing medians across a repo underestimates total spend by more than 2x, so multiply by the empirical **Duan smearing factor** $S = 2.30$ when summing a repository:

$$\hat{E}[T_i] = 1.38 \times 10^6 \cdot L_{\text{eff},i}^{0.353} \cdot F_{\text{eff},i}^{0.266} \cdot m_{\text{tool}}$$

Set harness multiplier $m_{\text{tool}} = 1.0$ for Claude Code, `1.25` for Codex, `0.70` for Cursor, `0.65` for lightweight CLIs like OpenCode and Aider, and `1.15` for autonomous cloud loops like Devin, Jules, and Copilot Coding Agent `[ASSUMPTION]`.

**Out-of-sample validation.** Trained only on `entireio/cli`, this formula lands within **21% to 27%** on three unseen datasets: `Eod-Charting-Platform` (45 commits, huge diffs) predicts 1.63B capped vs 1.35B actual, or `1.21x`, while uncapped overpredicts `2.37x`; Vals.ai SWE-bench Verified predicts 1.63M median vs 1.34M actual, or `1.22x`; SWE-rebench predicts 3.10M median vs 2.44M actual Claude Code, or `1.27x`.

**Four-bucket split.** Allocate $\hat{E}[T_i]$ by provider cache structure:
- **Anthropic:** `0.10%` fresh input, `2.2%` 5m cache write, `97.5%` cache read, `0.20%` output. On tiny commits under 20 lines, shift cache write to `4.5%` and cache read to `95.0%` per `arXiv:2607.12161`. On Entire's 547 Claude Code sessions, blended cost is **$0.672/M** on Opus 4.6 to 5 (72.6% cache read, 20.1% cache write, 6.9% output; median $2.41/commit, mean $5.36) and **$0.343/M** on Opus 5.5.
- **OpenAI:** `5.0%` fresh input, `0%` cache write, `94.7%` cache read, `0.30%` output. Blended cost is **$0.220/M** on GPT-6.2 Sol and **$0.882/M** on GPT-6.3 Astra.
- **Google Gemini:** `5.0%` fresh input, `0%` cache write or `2.0%` 5m write on Gemini 4 `[ASSUMPTION]`, `94.7%` cache read, `0.30%` output.

**Uncertainty.** Propagate random and systematic variance in $\log_{10}$ space across $N$ attributed commits:

$$\sigma_{\text{repo}}^2 = \frac{0.55^2}{N_{\text{eff}}} + \sigma_{\text{harness}}^2 + \sigma_{\text{cache}}^2 + \sigma_{\text{model}}^2 + \sigma_{\text{effort}}^2$$

At $N = 100$, random scatter shrinks to `0.055 dex`, about `+-13%`, while systematic terms stay: harness mix `0.14 dex`, cache hit and TTL `0.12 dex` (dropping cache hit from 95% to 82% doubles cost per `arXiv:2611.22238`), effort `0.14 dex`, and unnamed model (`0` named, `0.20 dex` unnamed single-vendor, `0.30 dex` BYOK/Auto). Resulting 90% intervals at $N = 100$ are **0.42x to 2.4x** when named, **0.31x to 3.2x** for unnamed vendor tools, and **0.24x to 4.1x** for BYOK/Auto.

---

## D. Official API list prices (2025 to December 2026)

Rates are USD per 1M tokens grounded against official provider pricing docs (direct sandbox HTTP was proxy-blocked). Anthropic charged 2x input and 1.5x output above 200K from 2025-08-12 until **2026-03-13**, when 1M context became flat-rate on Sonnet 4.6, Opus 4.6+, and Claude 5.x, except Haiku 5.5 which jumps 5x above 100K. OpenAI charges **2x input/cached and 1.5x output above 272K** on 1.05M-context GPT-5.4, 5.5, and GPT-6 models. Thinking tokens bill as output across all three providers.

| Provider & Model | Effective Date | Fresh Input | Cache Write (5m / 1h) | Cache Read | Output | Key price change / notes |
|---|---|---:|---:|---:|---:|---|
| **Anthropic Claude 3.5 / 3.7 Sonnet** | 2024-10 / 2025-02-24 | $3.00 | $3.75 / $6.00 | $0.30 | $15.00 | 3.7 retired 2026-02-19 |
| **Claude Sonnet 4 / 4.5 / 4.6** | 2025-05 / 09 / 2026-02 | $3.00 | $3.75 / $6.00 | $0.30 | $15.00 | >200K surcharge ended 2026-03-13 |
| **Claude Opus 4 / 4.1** | 2025-05-22 / 08-05 | $15.00 | $18.75 / $30.00 | $1.50 | $75.00 | Pre-cut Opus rate |
| **Claude Haiku 4.5** | 2025-10-15 | $1.00 | $1.25 / $2.00 | $0.10 | $5.00 | 200K |
| **Claude Opus 4.5 / 4.6 / 4.7 / 4.8 / 5** | 2025-11-24 to 2026-07 | **$5.00** | $6.25 / $10.00 | $0.50 | **$25.00** | 67% Opus cut on Nov 24, 2025 |
| **Claude Sonnet 5** | 2026-06-30 | **$2.00** | $2.50 / $4.00 | $0.20 | **$10.00** | 33% Sonnet cut |
| **Claude Opus 5.5** | 2026-09-22 | **$4.00** | $5.00 / $8.00 | **$0.20** | **$20.00** | 0.05x cache read; Fast Mode $8/$40 |
| **Claude Sonnet 5.5** | 2026-09-28 | $2.00 | $2.50 / $4.00 | **$0.10** | $10.00 | 0.05x cache read |
| **Claude Haiku 5.5** | 2026-10-07 | $0.10 (>100K $0.50) | $0.125 / $0.20 | $0.01 | $0.50 (>100K $2.50) | 90% cut under 100K |
| **Claude Fable 5.1 / 5.2** | 2026-09 / 11-09 | $8.00 | $10.00 / $16.00 | **$0.20** | $40.00 | 0.025x cache read (5.1 `[ASSUMPTION]`) |
| **OpenAI o3-mini / o4-mini** | 2025-01 / 04-16 | $1.10 | $0 | $0.55 / $0.275 | $4.40 | `codex-mini-latest` based on o4-mini |
| **OpenAI GPT-4.1 / o3 (post-cut)** | 2025-04-14 / 06-10 | $2.00 | $0 | $0.50 | $8.00 | o3 cut 80% from $10/$40 on Jun 10, 2025 |
| **OpenAI GPT-5 / 5-Codex / 5.1-Codex** | 2025-08 to 11 | $1.25 | $0 | $0.125 | $10.00 | 0.10x cached |
| **OpenAI GPT-5.2 / 5.3-Codex** | 2025-12 / 2026-02 | $1.75 | $0 | $0.175 | $14.00 | 400K |
| **OpenAI GPT-5.4 / 5.5** | 2026-03-05 / 04-24 | $2.50 / $5.00 | $0 | $0.25 / $0.50 | $15.00 / $30.00 | >272K is 2x in / 1.5x out |
| **OpenAI GPT-5.6 Sol / Luna** | 2026-07-09 | $4.00 / $0.20 | $0 | $0.40 / $0.02 `[ASSUMPTION]` | $20.00 / $1.20 | Sol superseded by GPT-6 Sol |
| **OpenAI GPT-6 / 6.2 Sol** | 2026-09-22 | **$2.00** | $0 | **$0.10** | **$10.00** | 50% cut; 0.05x cached |
| **OpenAI GPT-6 / 6.3 Astra** | 2026-09 / 12-11 | $8.00 | $0 | **$0.40** | $40.00 | 0.05x cached; >272K $16/$0.80/$60 |
| **Google Gemini 2.5 Pro / Flash** | 2025-03 / 06 | $1.25 (>200K $2.50) / $0.30 | $0 (+storage) | $0.125 / $0.03 | $10.00 (>200K $15) / $2.50 | Explicit cache storage billed/hr |
| **Google Gemini 3 / 3.1 Pro** | 2025-11 / 2026-02 | $2.00 (>200K $4.00) | $0 ($4.50/M/hr) | $0.20 (>200K $0.40) | $12.00 (>200K $18) | 3 Flash at $0.50/$3.00 |
| **Google Gemini 4 Carbon / Neon / Hydrogen** | Oct to Nov 2026 | $4.00 / $3.00 / $1.50 | 1.25x opt 5m | $0.20 / $0.15 / $0.075 | $20.00 / $15.00 / $7.50 | 0.05x implicit cache read |
| **DeepSeek V3 / R1 / V3.2 / V4-Flash** | 2025 to 2026-04 | $0.27 / $0.55 / $0.28 / **$0.14** | $0 | $0.07 / $0.14 / $0.028 / **$0.0028** | $1.10 / $2.19 / $0.42 / **$0.28** | V4-Pro $0.435/$0.0036/$0.87 |
| **xAI Grok Code Fast 1 / Grok 4.6 to 4.7** | 2025-08 / 2026-08 | $0.20 / $2.00 | $0 | $0.02 to $0.20 / $0.50 | $1.50 / $6.00 | Grok Build 0.1 at $1/$0.20/$2 |
| **Cursor Composer 1 / Composer 2 to 2.5** | 2025-10 / 2026-03 to 05 | $1.25 / **$0.50** (Fast $3) | $0 | $0.125 `[ASSUMPTION]` / $0.20 | $10.00 / **$2.50** (Fast $15) | In-house MoE |
| **GLM-5 / Kimi K2.7 / MiniMax M3 / Qwen3.8** | 2026 | $1.00 / $0.95 / $0.30 / $1.50 | $0 | $0.20 / $0.19 / $0.06 / $0.15 | $3.20 / $4.00 / $1.20 / $4.50 | Common OpenCode/Kilo/OpenHands traffic |

---

## E. Undisclosed agent use

Our `entireio/cli` audit proves how wide the silent gap is: **45.9%** of Claude Code checkpoints (107 of 233) and **91.3%** of Codex checkpoints (42 of 46) had **no `Co-Authored-By:` trailer**. Local Windsurf, Gemini CLI, Antigravity, OpenCode, Kilo, and Roo are silent by default too.

Even so, **do not estimate undisclosed commits with code stylometry, and never label an individual human commit as AI.** Autoformatters like Prettier, Black, and `gofmt` flatten human style, pushing stylometric detectors to **5% to 20% false-positive rates** on disciplined human engineers. Falsely accusing a maintainer on a public leaderboard kills credibility fast.

Keep the site honest with three rules:
1. **Rank only on Observed Agent Spend** from Tiers 0, 1, and 2, labelled "Minimum observed API-equivalent spend".
2. **Show a Repo Attribution Profile** beside every row listing agent config files (`CLAUDE.md`, `AGENTS.md`, `.cursorrules`, `.windsurfrules`, `.github/copilot-instructions.md`) and attributed commit share. If a repo has `AGENTS.md` and `codex/` merges with zero trailers, show "Silent agent workflow detected; observed spend is a lower bound."
3. **Keep undisclosed projections opt-in and repo-level only.** Never silently inflate the default ranking or classify individual commits.

---

## F. Reasoning effort

Reasoning effort is **not recoverable from standard git metadata**, aside from rare opt-in footers like `Generated with Antigravity (gemini-4-neon-high)` or full Entire transcripts. Directly matched same-model pairs from SWE-rebench, Anthropic benchmarks, and `arXiv:2610.04433` bound its effect:

| Source | Model and effort jump | Token multiplier | Cost multiplier | Notes |
|---|---|---:|---:|---|
| SWE-rebench (`2025-08..12`) | `gpt-5`: `minimal` -> `medium` / `high` | 1.94x / 2.64x | **2.15x / 3.08x** | $0.33 -> $0.70 / $1.00 |
| SWE-rebench (`2025-12..2026-02`) | `gpt-5-mini`: `medium` -> `high` | 1.51x | **2.25x** | $0.31 -> $0.71 |
| SWE-rebench (`2025-12..2026-02`) | `gpt-5.2`: `medium` -> `xhigh` | 2.02x | **1.69x** | Cache hit rose 62.2% -> 74.4% |
| SWE-rebench (`2026-02..03`) | `gpt-5.3-codex`: default -> `xhigh` | 2.60x | **2.19x** | $0.40 -> $0.89 |
| SWE-rebench (`2026-03..05`) | `gpt-5.5`: `medium` -> `xhigh` | 2.99x | **2.30x** | $0.98 -> $2.25 |
| Anthropic Opus 4.5 launch | `Opus 4.5`: `medium` -> `high` | **2.17x** output *(derived)* | n/a | Reported -76% vs -48% output vs Sonnet 4.5 |
| `arXiv:2610.04433` Table A6 | `HY4-Preview` (Claude Code): thinking off -> on | **2.51x** output | **1.34x** | 2.14 -> 2.86 CNY |

Moving `medium` to `high` or `xhigh` raises total cost by **1.4x to 2.3x**, slower than total tokens because extra turns lift cache hit rates by 5 to 12 percentage points. Fold this into $\sigma_{\text{repo}}$ as a centered systematic term $\sigma_{\text{effort}} = 0.14\text{ dex}$, spanning `0.59x to 1.70x` at 90% CI around the tool default.

---

## G. Three strongest Hacker News objections and best answers

1. **"You are just ranking Claude Code and Devin repos because Codex, Windsurf, and Cursor leave no trailers."**
   Concede it upfront in the UI. Call the column **Observed Agent Spend**, show an Attribution Coverage badge on every row, and never imply `$0` means zero AI. Support `Entire` and `git-ai` natively so teams using silent agents can publish verifiable telemetry without altering commit messages.

2. **"API list prices are fake. People burn $1,000 of list-price tokens on a $200 subscription, and you miss retries and abandoned branches."**
   Label the figure **API List-Price Compute Equivalent**, the only apples-to-apples unit across flat subscriptions, credit bundles, and enterprise discounts. State plainly that it covers **merged-commit compute** and omits dead-end local branches, making it a conservative lower bound on total R&D spend.

3. **"A 2-line race condition burns 50M tokens while a 400-line scaffold burns 2M. Predicting tokens from diffs is astrology."**
   Agree for single commits, then show repo-level math. On 703 real Entire sessions, per-commit scatter really is `3.6x`, which is why we never show per-commit dollar tags without Tier 0 telemetry. Across 50 to 500 commits, random commit noise falls as $1/\sqrt{N}$ to ~10% to 20%, and our capped sublinear model lands within **21% to 27%** out of sample across unseen repos and benchmarks. Open-source the formula and `calibration_data.csv` so readers can audit it or contribute Tier 0 data.

---

## Verified sources opened and cloned

- **Cloned public repos:** `entireio/cli`, `git-ai-project/git-ai`, `anthropics/claude-code`, `Aider-AI/aider`, `All-Hands-AI/OpenHands`, `Factory-AI/droid-action`, `RooCodeInc/Roo-Code`, `Kilo-Org/kilocode`, `google-gemini/gemini-cli`, `microsoft/vscode`, `vercel/ai`, `zed-industries/zed`, `calcom/cal.com`, `cline/cline`, `anomalyco/opencode`, `JetBrains/junie-github-action`, `awslabs/cli-agent-orchestrator`, `dhamnaik-lab/Eod-Charting-Platform`, `0Faust/MephistoOS`, `maxforasteiro/trmnl-byos-rs`, `sounny/whatismyip`, `sounny/gis`, `wrccdesign/prezado`, `yt2178/InteractiveTriviaManager`, `kenn-io/msgvault` (all on `https://github.com/<owner>/<repo>`).
- **Directly fetched benchmarks, datasets, and papers:** `https://swe-rebench.com`, `https://www.vals.ai/benchmarks/swebench`, `https://huggingface.co/datasets/princeton-nlp/SWE-bench_Verified`, `https://huggingface.co/datasets/nebius/SWE-rebench-leaderboard`, `https://arxiv.org/abs/2607.12161`, `https://arxiv.org/abs/2610.04433`, `https://arxiv.org/abs/2611.22238`.
- **Official vendor docs and pricing:** `https://code.claude.com/docs/en/costs`, `https://platform.claude.com/docs/en/build-with-claude/effort`, `https://platform.claude.com/docs/en/about-claude/pricing`, `https://www.anthropic.com/news/claude-opus-4-5`, `https://www.anthropic.com/news/claude-opus-4-6`, `https://openai.com/api/pricing/`, `https://ai.google.dev/gemini-api/docs/pricing`, `https://api-docs.deepseek.com`, `https://docs.x.ai/docs/models`, `https://docs.factory.ai/changelog`, `https://ampcode.com`, `https://cursor.com`, `https://aider.chat`, `https://opencode.ai`, `https://cognition.com`, `https://kilo.ai`, `https://lovable.dev`, `https://replit.com`.
