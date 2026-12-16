# Model Quality Tiers & Task Suitability

Meterline refuses to recommend a cheaper model solely because its per-token price is lower. Every model in `packages/shared/src/pricing/catalog.ts` is assigned an explicit **per-task suitability tier** across all six workload task types:

- **`frontier`**: Best-in-class reasoning, coding, and complex multi-step reliability. Eligible for all three quality requirements (`must_stay_frontier`, `good_enough`, `cheapest_that_works`).
- **`strong`**: High-competence production tier suitable for most commercial workloads with minor headroom trade-offs on the hardest edge cases. Eligible for `good_enough` and `cheapest_that_works`.
- **`economy`**: Fast, low-cost tier suited to high-volume, bounded, or straightforward tasks. Eligible **only** for `cheapest_that_works`.
- **`unsuitable`**: Never recommended for that task type—even under `cheapest_that_works`—because failure modes (hallucinated tool arguments, truncated code diffs, instruction drift) outweigh token savings.

---

## Quality Requirement Rules

1. **`must_stay_frontier`** — Only `frontier` models for the selected task type may be recommended. Small-model easy-traffic routing is **disabled**.
2. **`good_enough`** — `frontier` and `strong` models for the selected task type may be recommended; up to 40% (default configurable) of easy requests may route to a suitable `strong` or `frontier` model (never `economy`).
3. **`cheapest_that_works`** — `frontier`, `strong`, and `economy` models may be recommended, while `unsuitable` models are strictly blocked.

---

## A. Verified Benchmark & Provider Documentation Findings (Checked 2026-12-16)

Only figures directly observed in official model documentation or public leaderboards are listed here:

1. **Artificial Analysis Intelligence Index & Cost-per-Task** — https://artificialanalysis.ai/leaderboards/models
   - `gpt-6.3-astra`, `claude-opus-5-5`, and `claude-fable-5-2` anchor top intelligence tiers.
   - `gemini-4-neon`: **61.0** on the Intelligence Index (max reasoning effort).
   - `gemini-3.8-flash`: **59** on the Intelligence Index (high reasoning effort), driven by agentic and tool-use evaluations (e.g., $\tau^3$-Banking and Terminal-Bench).
   - `gpt-6.2-sol`: **~57** on the Intelligence Index (max reasoning effort), averaging ~$1.01/task with lower token verbosity than high-effort `claude-sonnet-5-5` (**~55–56**).
   - `deepseek-flash` (served as **DeepSeek-V4.1-Flash-1214**, Max configuration): up to **41** on the Intelligence Index.
   - `mistral-large-4`: **26–38** on the Intelligence Index depending on reasoning effort level.
2. **SWE-bench Pro / Multilingual & Terminal-Bench 4.x (Official Provider Docs)**
   - **OpenAI** (`https://platform.openai.com/docs/models`): `gpt-6.3-astra` scores **67.3%** on Terminal-Bench 4.1 and **89.6%** on Vals Code Migration v1.1.
   - **Anthropic** (`https://platform.claude.com/docs/en/about-claude/models/overview`): `claude-opus-5-5` scores **89.9%** on SWE-bench Pro, **93.9%** on SWE-bench Multilingual, and **~65.8%** on Terminal-Bench 4.1; `claude-sonnet-5-5` scores **81.3%** on SWE-bench Pro and **70.6%** on Terminal-Bench 4.0.
3. **Vals AI Index & GPQA Diamond** — https://www.vals.ai/
   - `gpt-6.3-astra` leads the Vals Index and Vals Science Index, closely followed by `claude-fable-5-2` and `gemini-4-neon`.
   - `gpt-6.2-sol` scores **96.0%** on GPQA Diamond (non-tool setting).
4. **LMArena (Chatbot Arena)** — https://lmarena.ai/
   - Human-preference Elo rankings informing `chat` and general instruction-following placements.
5. **Official Provider Model Documentation**
   - OpenAI Models: https://platform.openai.com/docs/models
   - Anthropic Models: https://platform.claude.com/docs/en/about-claude/models/overview
   - Google Gemini Models (`gemini-3.8-flash` documented as an agentic workhorse with configurable thinking levels, code execution, computer use, and function calling): https://ai.google.dev/gemini-api/docs/models & https://ai.google.dev/gemini-api/docs/pricing
   - Mistral Models: https://docs.mistral.ai/getting-started/models
   - DeepSeek Models & Pricing: https://api-docs.deepseek.com/quick_start/pricing
   - Together AI Serverless Models: https://docs.together.ai/docs/serverless-models

---

## B. Meterline Conservative Internal Suitability Judgments

Where standardized public per-task benchmarks are missing (such as domain-specific `summarisation`, enterprise `rag_qa`, strict-JSON `classification_extraction`, and small open-weight edge models), Meterline assigns **conservative operational heuristics** that require workload-specific evaluation before production cutover. **No missing benchmark scores are fabricated or extrapolated.**

### Task-by-Task Tier Matrix

| Model ID | Chat | Classification / Extraction | Summarisation | Code Gen | RAG / Q&A | Agentic / Multi-step |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `gpt-6.3-astra` | frontier | frontier | frontier | frontier | frontier | frontier |
| `gpt-6.2-sol` | frontier | frontier | frontier | strong | frontier | strong |
| `gpt-6.1-terra` | strong | strong | strong | strong | strong | strong |
| `gpt-6-luna` | economy | strong | economy | economy | economy | economy |
| `claude-fable-5-2` | frontier | frontier | frontier | frontier | frontier | frontier |
| `claude-opus-5-5` | frontier | frontier | frontier | frontier | frontier | frontier |
| `claude-sonnet-5-5` | frontier | frontier | frontier | frontier | frontier | strong |
| `claude-haiku-5-5` | economy | strong | economy | economy | economy | economy |
| `gemini-4-carbon` | frontier | frontier | frontier | frontier | frontier | frontier |
| `gemini-4-neon` | frontier | frontier | frontier | strong | frontier | frontier |
| `gemini-4-hydrogen` | strong | strong | strong | strong | strong | strong |
| `gemini-3.8-flash` | strong | strong | strong | economy | strong | economy |
| `gemini-3.5-flash-lite` | economy | economy | economy | economy | economy | **unsuitable** |
| `mistral-large-4` | strong | strong | strong | strong | strong | strong |
| `mistral-small-4` | economy | strong | economy | economy | economy | economy |
| `ministral-3-14b` | economy | economy | economy | economy | economy | **unsuitable** |
| `ministral-3-3b` | economy | economy | economy | **unsuitable** | economy | **unsuitable** |
| `deepseek-v4-pro` | strong | strong | strong | strong | strong | strong |
| `deepseek-flash` (`DeepSeek-V4.1-Flash-1214`) | strong | strong | strong | strong | strong | economy |
| `Qwen/Qwen4-Max` | strong | strong | strong | strong | strong | strong |
| `Qwen/Qwen3.7-Plus` | economy | strong | economy | economy | economy | economy |
| `Qwen/Qwen3.5-9B` | economy | economy | economy | economy | economy | **unsuitable** |
| `meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo` | economy | economy | economy | **unsuitable** | economy | **unsuitable** |

---

## Tier Rationale & Judgment Notes

1. **Gemini 3.8 Flash (`code_generation` & `agentic_multi_step` — Retained Conservative `economy`)**:
   - **Benchmark & Official Evidence**: Google's documentation (`https://ai.google.dev/gemini-api/docs/models`) positions `gemini-3.8-flash` as an "agentic workhorse" with configurable thinking levels, computer use, and code execution, and Artificial Analysis (`https://artificialanalysis.ai/leaderboards/models`) records **59** on the Intelligence Index at high reasoning effort.
   - **Conservative Judgment**: Meterline retains `economy` (rather than upgrading to `strong`/`frontier`) for `code_generation` and `agentic_multi_step` because: (a) achieving peak agentic scores requires high thinking effort, which increases billed thinking/output tokens (`$3.75/1M` promotional, rising to `$7.50/1M` on `2027-01-01`), and (b) public multi-file SWE-bench Pro parity against `claude-opus-5-5` (`89.9%`) or `claude-sonnet-5-5` (`81.3%`) is not established at default low-latency thinking settings. Teams should run a workload-specific evaluation before promoting it to `strong` in production.
2. **Claude Sonnet 5.5 (`code_generation` vs. `agentic_multi_step`)**:
   - `claude-sonnet-5-5` achieves `81.3%` on SWE-bench Pro (`frontier` for single-turn `code_generation`), while Artificial Analysis observes high token verbosity/cost-per-task at maximum effort; Meterline conservatively places it in `strong` for long-horizon `agentic_multi_step`, reserving `frontier` for `claude-opus-5-5`, `claude-fable-5-2`, `gpt-6.3-astra`, `gemini-4-carbon`, and `gemini-4-neon`.
3. **DeepSeek-V4.1-Flash-1214 (`deepseek-flash`)**:
   - Despite a mid-pack Intelligence Index ceiling (`41` Max on Artificial Analysis), `deepseek-flash` is engineered for high-volume coding and RAG workflows at `$0.30/$1.20` Peak (`$0.15/$0.60` Off-Peak). Meterline places it in `strong` for `chat`/`classification_extraction`/`summarisation`/`code_generation`/`rag_qa` as a conservative heuristic requiring repo-level validation, and `economy` for `agentic_multi_step` where multi-turn tool-recovery evidence is thinner than `deepseek-v4-pro`.
4. **Heuristic Placements Lacking Task-Specific Public Leaderboards**:
   - `classification_extraction` (`gpt-6-luna`, `claude-haiku-5-5`, `mistral-small-4`, `Qwen/Qwen3.7-Plus` in `strong`), `summarisation`, `rag_qa`, and small open-weight tiers (`ministral-3-14b`, `ministral-3-3b`, `Qwen/Qwen3.5-9B`, `Meta-Llama-3.1-8B-Instruct-Turbo`, `gemini-3.5-flash-lite`) lack standardized per-task public leaderboard breakdowns and are **heuristics requiring workload-specific evaluation**.
   - Ultra-compact models (`ministral-3-3b`, `Meta-Llama-3.1-8B-Instruct-Turbo`, `Qwen/Qwen3.5-9B`, `gemini-3.5-flash-lite`) are marked **`unsuitable`** for `agentic_multi_step` (and `3B`/`8B` for `code_generation`) because tool-argument and syntax errors compound across multi-step loops.
5. **Why Benchmark Scores Do Not Guarantee Identical Real-World Performance**:
   - **Thinking/reasoning token inflation**: High-effort modes emit hidden reasoning tokens billed at output rates, inverting per-1M list comparisons.
   - **Harness & prompt sensitivity**: Coding and agentic scores depend heavily on tool scaffolding and retry harnesses.
   - **Domain & format drift**: Enterprise terminology, multilingual prompts, and strict JSON schemas diverge from academic benchmarks like GPQA Diamond.
   - **Context cliffs**: `claude-haiku-5-5` (>100K) and `gpt-6.3-astra` (>272K) shift pricing tiers and recall characteristics at long contexts.
6. **Recommendations Avoided Under Strict Quality (`must_stay_frontier`)**:
   - When `must_stay_frontier` is selected, Meterline blocks **all** `strong`, `economy`, and `unsuitable` downgrades and disables small-model easy-traffic routing.
