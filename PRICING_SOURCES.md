# Pricing Sources

All token prices below are expressed in **USD per 1M tokens** and represent a **dated pricing snapshot verified on 2026-12-16** directly from official provider pricing documentation. Because providers update promotional rates and context tiers over time, this catalogue must be refreshed before time-bound promotional periods expire (specifically **Google Gemini 3.8 Flash** before **2027-01-01**). Where a provider does not publish or support a rate (or where a context-threshold rate is unverified), that capability is marked **unavailable / unverified** rather than guessed.

> **Assumed Discount Note (Not a Public Provider Price):** Meterline's **20% committed-capacity discount** is an assumed platform scenario specified by the Meterline product brief (`0.20` off remaining list-price spend after public optimizations). It is **not** a published rate from OpenAI, Anthropic, Google, Mistral, DeepSeek, or Together AI.

---

## OpenAI
- `gpt-6.3-astra` (GPT-6.3 Astra — flagship):
  - Standard (<=272,000 input tokens): input $8.00 / output $40.00 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Prompt caching (<=272,000 input tokens): write (30m TTL) $10.00 (12-hr TTL $20.00) / read $0.40 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Batch API (<=272,000 input tokens, 50% off): input $4.00 / output $20.00 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Long-context tier (>272,000 input tokens, applies to whole request): input $16.00 / output $60.00 / cache read $0.80 / 30m cache write $20.00 (12-hr TTL $40.00) per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Long-context Batch API (>272,000 input tokens): unavailable / not separately verified in catalogue.
- `gpt-6.2-sol` (GPT-6.2 Sol — mid-tier):
  - Standard (<=272,000 input tokens): input $2.00 / output $10.00 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Prompt caching (<=272,000 input tokens): write (30m TTL) $2.50 / read $0.10 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Batch API (50% off): input $1.00 / output $5.00 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Long-context tier (>272,000 input tokens): unverified — requests >272K trigger `needs_review_unverified_long_context` and withhold savings.
- `gpt-6.1-terra` (GPT-6.1 Terra — mid-tier):
  - Standard (<=272,000 input tokens): input $1.00 / output $5.00 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Prompt caching (<=272,000 input tokens): write (30m TTL) $1.25 / read $0.05 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Batch API (50% off): input $0.50 / output $2.50 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Long-context tier (>272,000 input tokens): unverified — requests >272K trigger `needs_review_unverified_long_context` and withhold savings.
- `gpt-6-luna` (GPT-6 Luna — smallest):
  - Standard (<=272,000 input tokens): input $0.10 / output $0.50 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Prompt caching (<=272,000 input tokens): write (30m TTL) $0.125 / read $0.01 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Batch API (50% off): input $0.05 / output $0.25 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-16
  - Long-context tier (>272,000 input tokens): unverified — requests >272K trigger `needs_review_unverified_long_context` and withhold savings.

---

## Anthropic
- `claude-fable-5-2` (Claude Fable 5.2 — flagship): input $8.00 / output $40.00 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
  - Prompt caching: write (5m TTL) $10.00 / read $0.20 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
  - Batch API (50% off): input $4.00 / output $20.00 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
  - Notes: 1-hr TTL cache write is $16.00/1M (2x base input). US-only `inference_geo` adds a 1.1x multiplier.
- `claude-opus-5-5` (Claude Opus 5.5 — flagship): input $4.00 / output $20.00 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
  - Prompt caching: write (5m TTL) $5.00 / read $0.20 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
  - Batch API (50% off): input $2.00 / output $10.00 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
- `claude-sonnet-5-5` (Claude Sonnet 5.5 — mid-tier): input $2.00 / output $10.00 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
  - Prompt caching: write (5m TTL) $2.50 / read $0.10 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
  - Batch API (50% off): input $1.00 / output $5.00 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
- `claude-haiku-5-5` (Claude Haiku 5.5 — smallest):
  - Standard (<=100,000 input tokens): input $0.10 / output $0.50 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
  - Prompt caching (<=100,000 input tokens): write (5m TTL) $0.125 (1-hr TTL $0.20) / read $0.01 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
  - Batch API (<=100,000 input tokens, 50% off): input $0.05 / output $0.25 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
  - Long-context tier (>100,000 input tokens, applies to whole request): input $0.50 / output $2.50 / cache read $0.05 / 5m cache write $0.625 (1-hr TTL $1.00) per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-16
  - Long-context Batch API (>100,000 input tokens): unavailable / not separately verified in catalogue.

---

## Google Gemini
- `gemini-4-carbon` (Gemini 4 Carbon — flagship): input $4.00 / output $20.00 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Prompt caching: write unavailable (implicit caching active without separate write fee; 1.25x write surcharge scheduled Jan 12, 2027) / read $0.20 per 1M tokens (95% discount) — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Batch API (50% off): input $2.00 / output $10.00 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
- `gemini-4-neon` (Gemini 4 Neon — mid-tier): input $3.00 / output $15.00 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Prompt caching: write unavailable (no current write surcharge) / read $0.15 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Batch API (50% off): input $1.50 / output $7.50 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
- `gemini-4-hydrogen` (Gemini 4 Hydrogen — mid-tier): input $1.50 / output $7.50 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Prompt caching: write unavailable (no current write surcharge) / read $0.075 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Batch API (50% off): input $0.75 / output $3.75 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
- `gemini-3.8-flash` (Gemini 3.8 Flash — mid-tier, time-sensitive promotional snapshot):
  - Current promotional Paid Tier (through December 31, 2026): input $0.75 / output $3.75 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Standard Paid Tier (effective January 1, 2027): input $1.50 / output $7.50 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Prompt caching: write unavailable / read $0.075 per 1M tokens through 2026-12-31 ($0.15 per 1M tokens from 2027-01-01; 90% discount) — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Batch API (50% off): input $0.375 / output $1.875 per 1M tokens through 2026-12-31 ($0.75 / $3.75 per 1M tokens from 2027-01-01) — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Notes: Engine switches deterministically between promotional and post-expiry rates via the injected `pricingAsOf` option (default snapshot `2026-12-16`; no wall-clock `Date.now()` inside calculations). Output includes thinking tokens.
- `gemini-3.5-flash-lite` (Gemini 3.5 Flash-Lite — smallest): input $0.30 / output $2.50 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Prompt caching: write unavailable / read $0.03 per 1M tokens (90% discount) — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16
  - Batch API (50% off): input $0.15 / output $1.25 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-16

---

## Mistral
- `mistral-large-4` (`mistral-large-latest` — flagship): input $0.70 / output $2.10 per 1M tokens — https://mistral.ai/pricing — checked 2026-12-16
  - Prompt caching: write unavailable (not published) / read $0.07 per 1M tokens — https://mistral.ai/pricing — checked 2026-12-16
  - Batch API (50% off): input $0.35 / output $1.05 per 1M tokens — https://docs.mistral.ai/getting-started/models — checked 2026-12-16
  - Notes: Regional EU/US inference endpoints add ~10%.
- `mistral-small-4` (`mistral-small-latest` — mid-tier): input $0.15 / output $0.60 per 1M tokens — https://mistral.ai/pricing — checked 2026-12-16
  - Prompt caching: unavailable (exact cached input rate is not explicitly published in the verified rate card) — https://mistral.ai/pricing — checked 2026-12-16
  - Batch API (50% off): input $0.075 / output $0.30 per 1M tokens — https://mistral.ai/pricing — checked 2026-12-16
- `ministral-3-14b` (Ministral 3 14B — mid-tier): input $0.20 / output $0.20 per 1M tokens — https://mistral.ai/pricing — checked 2026-12-16
  - Prompt caching: unavailable (not published in verified rate card) — https://mistral.ai/pricing — checked 2026-12-16
  - Batch API (50% off): input $0.10 / output $0.10 per 1M tokens — https://mistral.ai/pricing — checked 2026-12-16
- `ministral-3-3b` (Ministral 3 3B — smallest): input $0.10 / output $0.10 per 1M tokens — https://mistral.ai/pricing — checked 2026-12-16
  - Prompt caching: unavailable (not published in verified rate card) — https://mistral.ai/pricing — checked 2026-12-16
  - Batch API (50% off): input $0.05 / output $0.05 per 1M tokens — https://mistral.ai/pricing — checked 2026-12-16

---

## DeepSeek
- `deepseek-v4-pro` (served by `DeepSeek-V4-Pro-0813` — flagship, Peak baseline): input $1.32 / output $3.96 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-16
  - Prompt caching: write unavailable (automatic prefix caching with no write fee) / read $0.044 per 1M tokens (Peak) — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-16
  - Batch API: unavailable (DeepSeek does not publish a separate Batch API discount; instead offers 50% lower Off-Peak pricing at $0.66 input / $1.98 output / $0.022 cache hit). Peak hours are 01:00–04:00 and 06:00–10:00 UTC Monday–Friday **excluding Chinese public holidays**; all other hours, weekends, and Chinese public holidays are Off-Peak — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-16
- `deepseek-flash` (served by `DeepSeek-V4.1-Flash-1214` — smallest/economical, Peak baseline): input $0.30 / output $1.20 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-16
  - Prompt caching: write unavailable (automatic prefix caching with no write fee) / read $0.006 per 1M tokens (Peak) — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-16
  - Batch API: unavailable (Off-Peak rate is 50% lower at $0.15 input / $0.60 output / $0.003 cache hit). Peak hours are 01:00–04:00 and 06:00–10:00 UTC Monday–Friday **excluding Chinese public holidays**; all other hours, weekends, and Chinese public holidays are Off-Peak — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-16
  - Notes: DeepSeek officially retired legacy `deepseek-chat` and `deepseek-reasoner` aliases and currently publishes only two active first-party API models (`deepseek-v4-pro` and `deepseek-flash`). Meterline does not invent a third DeepSeek model.

---

## Together AI (Hosted Open-Weight Provider)
- `Qwen/Qwen4-Max` (flagship): input $1.50 / output $4.50 per 1M tokens — https://www.together.ai/pricing — checked 2026-12-16
  - Prompt caching: write unavailable (shared fleet automatic prefix cache) / read $0.075 per 1M tokens — https://www.together.ai/pricing — checked 2026-12-16
  - Batch API: unavailable (Together AI's 50% batch discount applies only to designated audio models, not serverless chat LLMs) — https://docs.together.ai/docs/serverless-models — checked 2026-12-16
- `Qwen/Qwen3.7-Plus` (mid-tier): input $0.32 / output $1.28 per 1M tokens — https://www.together.ai/pricing — checked 2026-12-16
  - Prompt caching: unavailable (not explicitly published in verified docs) — https://www.together.ai/pricing — checked 2026-12-16
  - Batch API: unavailable (50% discount restricted to designated audio models) — https://docs.together.ai/docs/serverless-models — checked 2026-12-16
- `Qwen/Qwen3.5-9B` (smallest): input $0.17 / output $0.25 per 1M tokens — https://docs.together.ai/docs/serverless-models — checked 2026-12-16
  - Prompt caching: unavailable (not explicitly published) — https://docs.together.ai/docs/serverless-models — checked 2026-12-16
  - Batch API: unavailable (50% discount restricted to designated audio models) — https://docs.together.ai/docs/serverless-models — checked 2026-12-16
- `meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo` (smallest): input $0.18 / output $0.18 per 1M tokens — https://docs.together.ai/docs/serverless-models — checked 2026-12-16
  - Prompt caching: unavailable (Together AI documentation states prompt caching is not supported on this model) — https://docs.together.ai/docs/serverless-models — checked 2026-12-16
  - Batch API: unavailable (50% discount restricted to designated audio models) — https://docs.together.ai/docs/serverless-models — checked 2026-12-16
