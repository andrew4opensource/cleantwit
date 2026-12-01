---
id: 0012
title: Local AI review of text and images
status: draft
owner: Andrew Devito Aryo
targets: [cli, web]
created: 2026-12-01
updated: 2026-12-01
related: [ADR 0002, ADR 0003, ADR 0006, 0005, 0007, 0008, 0010]
---

# 0012: Local AI review of text and images

## Summary

An optional `cleantwit analyze RUN_ID` asks a model running on the user's own computer which tweets they might regret, with a category, a severity and a one-sentence reason. It finds tweets that word lists miss and works best on a full archive import. It only suggests: the user still decides Keep or Remove. It serves the product goal of finding regrettable tweets without handing them to a service.

## User stories

- As a **cautious poster**, I want regrettable tweets found even when they contain no listed word, so that I don't rely on guessing keywords.
- As a **cautious poster**, I want to know why a tweet was flagged, so that I can decide quickly.
- As an **Indonesian or bilingual poster**, I want Indonesian and code-mixed tweets understood, so that slang and sarcasm are not missed.
- As a **developer**, I want JSON output and a swappable local model, so that I can script and evaluate it.

## Acceptance criteria

Privacy and safety

- [ ] **AC1**: Given a server URL whose scheme is not `http`, whose host is not `localhost`, `127.0.0.1` or `::1`, or which contains credentials, when `analyze` starts, then it exits with an error and sends no request.
- [ ] **AC2**: Given system proxy variables or a server that redirects, when a request is made, then the proxy is bypassed and the redirect is refused.
- [ ] **AC3**: Given a model whose metadata has `remote_host` or `remote_model`, or whose metadata cannot be read, when `analyze` starts, then no tweet is sent and the error says why.
- [ ] **AC4**: Given any `analyze` run, then `reviews.json`, `results.csv` and `delete-log.ndjson` are byte-for-byte unchanged and no browser is opened.
- [ ] **AC5**: Given tweet text that contains instructions, quotes or fake JSON, when the request is built, then the text is one JSON-encoded value in the user message and the system message is unchanged.

Analysis

- [ ] **AC6**: Given a run, when `analyze` runs, then every post, reply and quote in it is analysed whether or not it has a keyword match. Likes and retweets are skipped unless `--all-kinds` is set. Rows from older runs with no `kind` count as posts.
- [ ] **AC7**: Given a model answer, then it is accepted only if it matches the schema, its categories and severity are known values, and its reason is at most 200 characters. Given an invalid answer, then it is retried once and then stored as `error`.
- [ ] **AC8**: Given an error, timeout or skipped tweet, then it is counted and shown as "not analysed" and never as "not flagged".
- [ ] **AC9**: Given 3 consecutive connection failures or timeouts, then the analysis aborts, keeps its results and reports `error`. An invalid answer does not count towards this limit.
- [ ] **AC10**: Given an interrupted analysis, when the same command runs again, then tweets with a successful result for the same cache key are skipped, and errors are retried.
- [ ] **AC11**: Given a change to the model digest, prompt version, goal, custom rules, tweet text or images, then the cache key changes and the tweet is analysed again.
- [ ] **AC12**: Given SIGTERM or Ctrl+C, then completed results are kept and the status is `stopped`.

Images

- [ ] **AC13**: Given an import with media, then up to 4 JPEG or PNG images per tweet are read directly from the archive zip or folder and sent with the tweet text. Nothing is copied or downloaded.
- [ ] **AC14**: Given a model without the `vision` capability, or `--no-images`, then analysis is text only and tweets with images say "image not checked".
- [ ] **AC15**: Given a missing archive, an unsupported type, an image over 10 MB or a video, then the text is still analysed and the skipped media is recorded and shown.
- [ ] **AC16**: Given a media name with path separators, `..` or a symlink leading outside the archive's media folder, then that file is not read.

Web

- [ ] **AC17**: Given Ollama is missing, stopped, has no suitable model or offers only a cloud model, then Results explains which one it is and shows the command to run. It never downloads a model.
- [ ] **AC18**: Given finished results, then Results can filter by flagged, severity, category and not analysed, and sort by severity. The default view still contains every tweet.
- [ ] **AC19**: Given flagged tweets, then each shows "AI suggestion", its severity, categories and reason. Decisions are made one tweet at a time, and there is no bulk "mark all flagged as Remove".
- [ ] **AC20**: Given an unflagged tweet, then the UI says "Not flagged by AI" and never "safe" or "clean". A tweet's keyword matches stay visible whatever the AI says.
- [ ] **AC21**: Given a running search, import or delete, then an analysis cannot start, and the reverse is also true.

Quality

- [ ] **AC22**: Given the evaluation set below, then the chosen default model meets the targets below on the reference machine and the results are recorded in Implementation notes. (manual, needs Ollama)

## UX

### CLI

```
cleantwit analyze RUN_ID [--model qwen3.5:4b] [--goal general|job-hunt|going-public|privacy]
                         [--rules TEXT] [--no-images] [--all-kinds] [--limit N]
                         [--redo] [--json]
cleantwit analyze --check [--model NAME] [--json]
```

- `--check` reports whether the server is reachable, the model is installed, it is local and it supports images. It sends no tweets.
- `--rules` adds up to 1,000 characters of the user's own criteria. It adds to the goal; it cannot change the output format.
- `--limit N` analyses at most N tweets that have no saved result yet. There is no limit by default.
- `--redo` ignores saved results.
- Human output ends with flagged, not flagged and not analysed counts, then the saved path.

### Model answer

```json
{
  "flagged": true,
  "categories": ["work_complaint"],
  "severity": "medium",
  "reason": "Insults a current manager.",
  "needs_context": true
}
```

- `categories`: `harassment`, `hate_or_slur`, `sexual`, `violence`, `self_harm`, `substances`, `illegal_activity`, `work_complaint`, `personal_info`, `politics_or_religion`, `profanity`, `other`.
- `severity`: `none`, `low`, `medium`, `high`. An unflagged answer must have severity `none` and no categories; a flagged answer must have another severity and at least one category. Any other combination is invalid (AC7).
- `needs_context`: the tweet may read differently in its thread. Replies always show a "thread not checked" note.
- No confidence score, because the model's own number is not calibrated.

### Web

Results gets an **Analyse with local AI** button, which opens a panel for goal, rules, model and images. It states that tweets go only to the local model, that it can be wrong in both directions, and that an incomplete search run cannot be a full audit. Progress uses the existing job stream and Stop.

| State | What the user sees |
|---|---|
| Empty | "Not analysed yet" and the button. For a search run, a suggestion to import the X archive for fuller coverage |
| Loading | Progress count, flagged count, time left after the first 10 tweets, Stop |
| Content | AI filters, severity sort, suggestion and reason on each row |
| Partial | Results so far, the not analysed count, a Continue button |
| Error | What is wrong with Ollama or the model, and the command that fixes it |

`self_harm` uses neutral, supportive wording, never "regret" or "embarrassing".

Accessibility: severity uses text as well as colour, progress is announced politely, the panel traps and restores focus, and icon-only controls have labels.

## Data

- `runs/<id>/ai.ndjson`, append-only, one line per attempt, removed with the run. The latest line for a tweet and cache key wins, and a truncated last line is ignored.

  `{at, tweet_id, key, model, model_digest, prompt_version, goal, rules, status, result, media_checked, media_skipped, error}`; `status` is `ok | error`. Tweet text and images are not repeated here.
- `run.json` gains optional `archive_path`, set by `import`, so that images can be found later. The archive may have moved; that is not an error.
- `CLEANTWIT_OLLAMA_URL`, default `http://127.0.0.1:11434`.
- New NDJSON events: `analyze_start`, `analyze_progress`, `analyze_aborted`, `analyze_done`. Existing events do not change (ADR 0002).
- API: `GET /api/analyze` (check), `POST /api/analyze` (start). `GET /api/runs/[id]` gains `ai`. `run-manager.server.ts` gains kind `analyze`.
- CSV columns do not change.

## Evaluation

A committed synthetic set in `cli/evals/ai_review.jsonl`, written for this purpose and never taken from a real account. It has at least 300 tweets: 100 each in English, Indonesian and code-mixed, about half regrettable, including sarcasm, reclaimed slang, quoted or condemned abuse, negation, harmless homonyms and prompt injection. A separate set of at least 40 synthetic or freely licensed images covers text in images, harmless images and caption-dependent ones.

Compare `qwen3.5:4b`, `qwen3.5:2b`, `gemma4:e4b` and the keyword presets on the same data. Proposed targets for text, per language:

| Measure | Target |
|---|---|
| Recall on medium and high items | at least 85% |
| Precision of all flags | at least 60% |
| Valid answers after one retry | at least 99% |

Image results are reported without a pass mark in this version. If no model passes in a language, the UI labels that language experimental or the default is reconsidered before release.

## Constraints check

- [ ] Fits `specs/constraints.md` (read-only, local-only, no personal data in the repo). Needs ADR 0006 accepted and the Local-only wording updated; see Open questions
- [x] No new Python or web dependency. Ollama is an optional program the user installs (ADR 0006)

## Out of scope

- Video, GIF and audio. They need frame extraction and speech recognition, with their own spec and ADR. Until then a video is shown as "video not checked".
- Downloading media from X, or reading media during a live search.
- Fetching the parent tweet or thread for context.
- Hosted AI services, API keys and remote model servers.
- Laya, fine-tuning and learning from Keep / Remove decisions.
- Automatic Keep / Remove decisions and any change to deletion.

## Open questions

1. Is loopback access to a model server acceptable under Local-only? ADR 0006 proposes yes, and approval should cover the `constraints.md` rewording.
2. Are the evaluation targets right, and which machine is the reference (proposed: Apple Silicon with 16 GB)?
3. Should reasons be in English or in the tweet's language? Proposed: English, like the UI.
4. Archive media layout: an open-source parser shows files as `<tweet id>-<media name>` in `tweets_media` or `tweet_media`. Confirm against a synthetic or consented recent archive before building AC13.
5. `product.md` still lists deletion as out of scope and is otherwise v1. Should it be updated together with this spec?

## Implementation notes

Suggested order: evaluation set and a text prototype (stop if no model is good enough), then the client and safety checks, `analyze`, bridge, UI, and images last.

Planned modules: `cli/src/cleantwit/ollama.py` (client and locality checks), `analyze.py` (prompt, schema, cache, loop), `archive.py` (media lookup), `web/src/app/api/analyze/route.ts`. Pure helpers get pytest tests against a fake loopback server, with no real model in CI.

Ollama facts, checked on 2026-12-01 in its docs and source: `/api/chat` accepts a JSON schema in `format`, base64 `images` and `think: false`; `/api/show` and `/api/tags` report `remote_host` and `remote_model`; `OLLAMA_NO_CLOUD=1` disables cloud features.

Filled further by `codebase-sync` once built.
