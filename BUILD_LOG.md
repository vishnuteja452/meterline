# Meterline — Build Log

## Day 1 — 2026-12-16
**Hours worked:** 3.5
**Shipped today:**
- Phase 1: Initialized npm workspaces monorepo (`packages/shared`, `apps/api`, `apps/web`), Git repository on `main`, strict TypeScript base config, Tailwind CSS v3 PostCSS pipeline, and Vitest smoke suites (`d86d12d`).
- Phase 2: Inspected the 8-page Credex assignment PDF and researched official pricing pages across 6 providers (`openai`, `anthropic`, `google`, `mistral`, `deepseek`, `together`). Implemented 23 verified model entries in `packages/shared/src/pricing/catalog.ts`, shared Zod schemas in `packages/shared/src/schemas/`, the deterministic cost & 5-step non-double-counting optimization waterfall engine in `packages/shared/src/engine/calculator.ts`, and Vitest suites (`pricing.test.ts` + `calculator.test.ts`). Authored `PRICING_SOURCES.md`, `MODEL_TIERS.md`, and `ARCHITECTURE.md` at the repo root.
- Phase 2 Audit Corrections: Fixed routing quality-tier constraint in `findBestRoutingTarget()` (`good_enough` restricted to `strong`/`frontier`); updated `Qwen/Qwen4-Max` pricing (`$1.50/$4.50`, cache read `$0.075`); implemented context-threshold pricing (`gpt-6.3-astra` >272K, `claude-haiku-5-5` >100K including cache reads/writes, and `needs_review_unverified_long_context` withholding for unverified >272K tiers); implemented injectable `pricingAsOf` date-aware switching for `gemini-3.8-flash` (promotional `$0.75/$3.75/$0.075/$0.375/$1.875` through `2026-12-31`, standard `$1.50/$7.50/$0.15/$0.75/$3.75` from `2027-01-01`); made uniform-length context-threshold uncertainty explicit (`pricingAccuracy`, `savingsVerified`, `assumeUniformRequestLengths` enforcement for `true`/`false`, optional `aboveThresholdRequestShare` flagged as `estimate_explicit_threshold_split` with `savingsVerified: false`, and explicit warnings even below thresholds); updated `deepseek-flash` (`DeepSeek-V4.1-Flash-1214`) & Chinese public holiday peak-hour notes; separated verified benchmark evidence (`41` on DeepSeek V4.1 Flash 1214, `59` on Gemini 3.8 Flash) from conservative suitability heuristics in `MODEL_TIERS.md`.
**Learned:**
- Windows Application Control blocks native `.node` Rollup addons (`ERR_DLOPEN_FAILED`), which is cleanly resolved via `@rollup/wasm-node` and pure-JS Tailwind CSS v3 without altering system policies.
- Official pricing nuances matter: DeepSeek uses 2x Peak/Off-Peak UTC pricing with two active first-party models (`deepseek-v4-pro`, `deepseek-flash`) and no Batch API; Together AI's 50% batch discount only covers designated audio models, not serverless chat LLMs; Anthropic's `claude-haiku-5-5` jumps 5x above 100K input tokens.
**Stuck on:**
- Briefly hit missing transitive dependencies during reinstall until nested workspace `node_modules` directories were cleaned alongside root `node_modules`.
**Tomorrow:**
- Implement Phase 3 (Express API routes, Zod environment validation, security middleware, and integration tests) once Phase 2 is reviewed and approved.
