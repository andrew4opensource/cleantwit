---
id: 0006
title: Local AI review through Ollama
status: proposed
date: 2026-12-01
---

# 0006: Local AI review through Ollama

## Context

Word lists miss tweets with no listed word (sarcasm, harassment, oversharing, images) and flag harmless ones. Competing tools use AI for this, and most send post text to a hosted service. `constraints.md` allows no remote calls other than the user's Chrome talking to x.com, and `playwright` is the only runtime dependency.

We need text and image understanding in English, Bahasa Indonesia and code-mixed tweets, with a short written reason, and without tweets leaving the computer.

## Options considered

1. **Hosted AI API**: best quality, no local download. Sends tweets to a third party and needs an API key, which breaks local-only and no-credentials.
2. **Laya in-process**: small, fast, calibrated. Adds a PyTorch-sized dependency, writes no reasons, needs labelled data to work well, has weak published toxicity results and no Indonesian results we could find.
3. **Transformers, MLX or llama.cpp in-process**: full control, including video. Heavy, platform-specific dependencies that cleantwit would have to package and support.
4. **Apple Foundation Models**: no download on supported Macs. macOS only, Indonesian is not a listed language, and its guardrails can refuse the content we need to read.
5. **Ollama as a separate local program, called over HTTP**: works on macOS, Linux and Windows, accepts images and a JSON schema, and Python's standard library is enough. The user installs it and downloads a multi-gigabyte model. Ollama also offers cloud models, so a localhost address alone does not mean local inference.

## Decision

We will use option 5, off until the user starts it, with `qwen3.5:4b` as the proposed default model. The default is confirmed or replaced by the evaluation in spec 0012 before the feature is `implemented`.

- **Suggestions only.** AI output never writes `reviews.json`, never builds a delete plan and never hides a keyword match. The reviewed delete flow (ADR 0003) is unchanged.
- **Loopback only.** The URL must be plain `http` with host `localhost`, `127.0.0.1` or `::1`. Requests bypass system proxies and refuse redirects.
- **Local models only.** Before sending any tweet, cleantwit reads the model's metadata and refuses it if `remote_host` or `remote_model` is set, or if the metadata cannot be read. Setup tells users how to turn off Ollama's cloud features (`OLLAMA_NO_CLOUD=1`).
- **No downloads by cleantwit.** It never pulls a model. It prints the `ollama pull` command and the user runs it.
- **Fixed output.** Every request sends a JSON schema, with thinking off and temperature 0. cleantwit validates the answer itself. A failed or invalid answer is stored as an error, never as "not flagged".
- **Tweets are data.** Tweet text is a JSON-encoded value in the user message, separate from instructions. The model has no tools.
- **No new Python dependency.** HTTP uses `urllib.request`.
- **Laya is deferred.** It may return as an optional ranker once users have enough Keep / Remove decisions to train it.

## Consequences

- Positive: catches what word lists miss, stays local and free, and the model can be swapped.
- Negative: extra setup, several gigabytes of disk and memory, slow runs on weak machines, and model mistakes in both directions. Structured output and prompt separation reduce prompt injection but cannot rule it out.
- Limit: cleantwit cannot detect a local tunnel or a modified Ollama that forwards requests. The docs say so.
- Follow-ups when accepted: reword "Local-only" in `constraints.md` to allow loopback calls to a local model server chosen by the user, and add the optional dependency on Ollama to its Stack section. Video needs its own ADR because it adds frame extraction and speech recognition.
