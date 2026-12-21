# What public Git can tell us about AI cost

Rank **disclosed AI activity on landed changes** over a fixed window. Show recorded checkpoint tokens, estimated additional tokens, their sum and equivalent API dollars separately. Display evidence counts, eligible changes, unsupported changes and a recorded-only sort. “No evidence” is unknown. Suppress ordinal ranks where ordering depends on unsupported extrapolation.

## A. Evidence registry

These are examples, not permanent defaults. Match anchored, case-insensitive terminal trailers after parsing Git structure. Below, C means `Co-authored-by:`, A means raw Git author, P means GitHub PR actor. Append `@users.noreply.github.com` to every numeric email stem. Only explicit model strings supply model evidence.

|Tool|Observed or documented signature|Interpretation|
|---|---|---|
|Claude Code|[Footer](https://github.com/entireio/cli/commit/08820ac7121092775d9885730dbb1835fd25921f) `🤖 Generated with [Claude Code](https://claude.com/claude-code)`, C `Claude <noreply@anthropic.com>` or `Claude Opus 4.6 <noreply@anthropic.com>` including optional `(1M context)` before email. [Branch](https://github.com/entireio/cli/commit/32812bc3fdb17197340c93a6ba522c05dacca7ea) `claude/`. [Action](https://github.com/spatialfridon/AutoGPT/pull/58) P/A `claude[bot]`, `41898282+claude[bot]`|C alone identifies claimed Claude assistance. Context capacity doesn't prove usage.|
|Codex|[Merge](https://github.com/entireio/cli/commit/38fb4a334e4b771e2e67e9a5d1b2fe22c331387f) `codex/`|Weak only. No universal CLI identity verified.|
|Copilot cloud|[P](https://github.com/t-h-omy/Volcanae/pull/420) `Copilot`, `copilot/`, [A](https://github.com/entireio/cli/commit/da49105ec5f996afc1b9a82ccd07edf713feab82) `copilot-swe-agent[bot]` `198982749+Copilot`, [C](https://github.com/entireio/cli/commit/8db1cb8bb251303e2de0f88c9ea715631f106a73) `Copilot` `175728472+Copilot`|[Copilot Autofix powered by AI](https://github.com/entireio/cli/commit/e8ade613b03e7d62799aa87f468b3d5b115f0459) shares C email. Neither identifies IDE agent mode.|
|Cursor|[P](https://github.com/sanyer323/ZL-WORK/pull/321) `cursor[bot]`, `cursor/`, A `Cursor Agent <cursoragent@cursor.com>`, [C](https://github.com/entireio/cli/commit/7e8b54d8b3ff5fd6f1dd1b9a618da398e47c7ae6) `Cursor <cursoragent@cursor.com>`|Model unknown|
|[Devin](https://github.com/alexandrakraszt/PlayTime3DprintedToys/pull/8)|P `devin-ai-integration[bot]`, `devin/`|PR-level|
|[Jules](https://github.com/process-failed-successfully/combined-autonomous-coding/pull/2044)|P/A `google-labs-jules[bot]`, `161369871+google-labs-jules[bot]`|Observed generic feature branch|
|[Factory Droid](https://github.com/Factory-AI/droid-sdk-python/pull/31)|P `factory-droid[bot]`, A `Factory: remote-delegations`, `138933559+factory-droid[bot]`|Name may vary|
|[Aider](https://aider.chat/docs/git.html)|A suffix ` (aider)`, optional [C](https://github.com/Aider-AI/aider/blob/5dc9490bb35f9729ef2c95d00a19ccd30c26339c/aider/repo.py) `aider (<model>) <aider@aider.chat>`|Committer alone insufficient|
|[Amp](https://ampcode.com/docs/integrations/github)|A/C `Amp <amp@ampcode.com>`, `Amp-Thread-ID:`|Deduplicate thread, never publish URL|
|[OpenHands](https://github.com/Vorn-MC/GroundRules/commit/1da9db96f1450cdc2185dea0bb25edf862dc326a)|C `openhands <openhands@all-hands.dev>`|Self-report|
|[Lovable](https://docs.lovable.dev/integrations/azure-devops)|A `gpt-engineer-app[bot]` `159125892+gpt-engineer-app[bot]` or `Lovable` `159125892+lovable-dev[bot]`|Vendor docs for Azure sync, verify GitHub separately|
|[Replit](https://github.com/GavinDu/html5-game-generator/commit/6099c20dc02f5730549700da0174c90bdf3063cf)|`Replit-Commit-Author: Agent`|Self-report|
|[Gemini CLI](https://github.com/google-gemini/gemini-cli/discussions/11447), Antigravity, OpenCode, Windsurf, Kilo, Roo, Copilot IDE|No reliable default verified. Gemini attribution discussion includes custom trailers.|Require explicit provenance. Search hit API limits.|

I cloned Entire CLI and ten checkpoint repositories. PR examples also use GitHub PR and first-commit records. Prefer [Git AI](https://github.com/git-ai-project/git-ai/blob/118f1084f47b0c8553773a4c1ad0cb7d14ab2f33/docs/migrations/sessions-v2-note-format.md) `refs/notes/ai` line ranges and agent_id.tool/model where available. Check paths and line bounds. Link Entire-Checkpoint trailers to metadata. These are forgeable records. Confirm bot actor IDs and editing commits. Record bot-authored, attested mixed, declared assistance and weak hints separately. Exclude hints from estimates. Ignore reviews, Dependabot, Renovate, copied examples and generic AI words.

Count default-branch work once. Group by merged PR or standalone commit, inspect parents for attribution and use landed net diff. Never add merge and children. A squash coauthor establishes participation only. Without attributed hunks, show mixed work separately. Deduplicate session spans and cherry-picks using IDs and stable patch fingerprints with ancestry checks across forks. Exclude mechanical reverts, generated/vendor/minified/lock files, binaries, pure moves and formatting from prediction. Retain actual usage linked to such work once.

## B–C. Calibration and estimation

Search GitHub commits for Entire-Checkpoint on 2026-03-01, sample accessible v1 branches, inspect up to depth 500 of default history. The CSV joins 12-hex IDs to `entire/checkpoints/v1` at checkpoint_tip, path `ID[:2]/ID[2:]/0/metadata.json`. [Schema](https://github.com/entireio/cli/blob/db257fb0d29324cd4e523a87abacac7cddca8419/cmd/entire/cli/agent/types/token_usage.go). Also look for newer `refs/entire/checkpoints/*`. Avoid transcripts.

Keep nonmerges with one ID, one Claude Code session, first encountered per session in reverse log traversal, positive output, no nested child totals and one distinct recognized Opus/Sonnet trailer model. Git numstat without rename detection, 1–2,000 additions plus deletions, reject binary or paths matching `lock\b|vendor/|generated|\.min\.|dist/` case-insensitively. This rough filter misses some artifacts. Model comes from trailer. Counters measure reported checkpoint activity, potentially partial or unrelated, without invoice validation.

**34 distinct checkpoints, five repos, Feb 23–Dec 16 2026.** One repo supplies all 15 version 5.5 rows. Equal-row interpolated quantiles.

|Measure|p25|Median|p75|
|---|---:|---:|---:|
|Changed lines|52|121|318|
|Total tokens|489,658|1,184,800|2,427,523|
|Total / line|5,124|10,273|21,309|
|Output / line|40.9|94.9|145.5|
|Reads / total|88.16%|93.98%|96.97%|
|Reads / input including writes|89.02%|94.54%|97.61%|

For comparable single commits only, draw donor row j uniformly and predict the four-vector **T = (L/Lj) × (fresh, write, read, output)j**, L = eligible changed lines. Preserve correlations. Median total is 10,273L. Restrict to observed 12–1,002 lines. Holding out each repo and using the others’ median ratio gives median multiplicative error 1.92×, worst 20.04×, only 18/34 within 2×. Constant median baseline 2.56×. Do not transfer to other tools or whole PRs without matched data. Expand to stratified donors by tool, era, size and unit, validate on unseen repos and later dates. Benchmark trajectories and monthly totals need separate validation for scope and cache accounting.

For unnamed models, constrain candidates to available tool, surface and date. [Sep 15 2025](https://openai.com/index/introducing-upgrades-to-codex/) GPT-5-Codex became cloud default, local optional. [Sonnet 4.6](https://www.anthropic.com/news/claude-sonnet-4-6) consumer defaults don't establish CLI choice. Estimate weights from independently named sessions per tool-month with repo balancing. Otherwise show default and plausible alternatives as scenarios, leave identity unknown.

## D. Standard USD per million text tokens

Snapshot checked Dec 21 2026. Reprice all history at this snapshot for comparability. Historical rates incomplete. For contemporaneous estimates require dated effective intervals and leave gaps unpriced.

|Model|Fresh|Write 5m / 1h|Read|Output|
|---|---:|---:|---:|---:|
|[Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) Opus 4 / 4.1|15|18.75 / 30|1.50|75|
|Opus 4.5–4.8|5|6.25 / 10|.50|25|
|Sonnet 4.5 / 4.6 (also $3/$15 Feb 17 2026)|3|3.75 / 6|.30|15|
|Opus 5.5|4|5 / 8|.20|20|
|Sonnet 5.5|2|2.50 / 4|.10|10|
|[GPT-5-Codex](https://developers.openai.com/api/docs/models/gpt-5-codex) API from Sep 23 2025|1.25|included|.125|10|
|[GPT-5.2](https://developers.openai.com/api/docs/models/gpt-5.2)|1.75|included|.175|14|
|[Gemini 3.1 Pro Preview](https://aistudio.google.com/docs/pricing) ≤200k / >200k per prompt|2 / 4|see below|.20 / .40|12 / 18|

Cost = dot(T, rates)/1e6. Assume 5m writes and rerun at 1h. For inclusive input subtract cached reads before pricing fresh. Google explicit storage adds $4.50/M token-hours. Branch on request size, never commit aggregate. Exclude tool charges and subscription economics.

## E–G. What skeptics should ask

1. **“You're ranking disclosure.”** Yes. Show coverage and allow corrections. Never infer hidden work from style, frequency or author. Only consider population sensitivity scenarios from consented matched samples with measured disclosure rates, never individual labels.
2. **“Same patch, wildly different reasoning and retries.”** Effort is generally unrecoverable. [Reasoning can already be billed as output](https://developers.openai.com/api/docs/guides/reasoning). Never add twice. Resample whole donor vectors with shared repo and model effects across 10,000 simulations, report p10–90 scenarios and rank stability. Validate coverage before calling them prediction intervals. Failed unlinked work stays outside scope.
3. **“Fake trailers and cache hits buy a top spot for pennies.”** Show fresh, writes, reads and output separately with evidence links. Flag duplicates and outliers, quarantine suspicious records, separate self-reports from corroborated ranks. A million reads at Opus 4.6 costs $0.50 versus $25 for a million output tokens. Neither reveals cash paid.
