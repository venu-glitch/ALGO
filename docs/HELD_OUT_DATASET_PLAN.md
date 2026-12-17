# Held-Out Human-Labelled Dataset Plan

> **Purpose:** The bundled `packages/eval/src/dataset.ts` dataset (7 scenarios, 364 synthetic candidates) is an **offline synthetic invariant & regression benchmark**. It verifies deterministic rule precedence, creator caps, and Pareto trade-offs, but it cannot measure real-world classification accuracy. This document specifies the plan for collecting and evaluating an independent, held-out, human-labelled corpus before making external accuracy claims.

---

## 1. Corpus Scope & Sampling Strategy

- **Target Size:** At least **600–900 real public YouTube video metadata records** (title, channel name, visible hashtags/disclosures, duration — no private user watch history), stratified across:
  - **English:** ≥ 200 items
  - **Telugu** (native script + romanized/Tollywood): ≥ 200 items
  - **Hindi** (Devanagari + Hinglish/romanized): ≥ 200 items
  - **Hard Negative / Edge Slices:**
    - ≥ 60 cue-free romanized Telugu/Hindi titles
    - ≥ 60 videos discussing AI educationally/critically (legitimate AI-topic false-positive stress test) vs. ≥ 60 visibly AI-labeled/generative-tool videos
    - ≥ 60 kids-safe educational videos vs. ≥ 60 misleadingly titled/clickbait videos for Family Filter boundary testing
- **No Tiny Unreported Slices:** Any language or feature slice with `n < 30` must be flagged explicitly as underpowered and excluded from headline F1 claims.

---

## 2. Strict Tuning / Test Separation

1. Split collected items **by channel (`creator`-grouped split)** — **60% dev/tuning, 40% locked held-out test** — so the same creator never appears in both tuning and test splits.
2. Freeze the held-out test file with a **SHA-256 hash** before any keyword/rule iteration.
3. Never inspect individual held-out test errors to hand-tune regexes or keyword lists; run the held-out test split only for final reporting via `loadExternalJsonlCandidates()`.

---

## 3. Annotation Guidelines & Inter-Annotator Agreement

- **Annotators:** At least **2 independent fluent annotators per language** (Telugu, Hindi, English) labeling each item blinded to ALGO's predictions.
- **Labels per Item:**
  1. `true_language`: primary language of the video metadata (`English`, `Telugu`, `Hindi`, `Mixed`, `Other`).
  2. `topic_slug`: primary `@algo/taxonomy` category/subcategory.
  3. `family_suitability`: `suitable_4_7`, `suitable_8_12`, `suitable_13_16`, `adult_or_unsuitable`, `uncertain_from_metadata`.
  4. `ai_metadata_signal`: `explicit_ai_disclosure_or_tool`, `discusses_ai_legitimately`, `no_ai_signal`.
- **Agreement Threshold:** Compute and report **Cohen's κ** (for 2 annotators) or **Krippendorff's α** (for 3+ annotators) on every label dimension before adjudication. Target `κ ≥ 0.75` for language and `κ ≥ 0.70` for Family/AI metadata labels; resolve disagreements via documented adjudication notes rather than silently dropping hard items.

---

## 4. Error Reporting Requirements

Report results **disaggregated by language and feature** (never only a single aggregate number):
- Per-language Precision, Recall, F1, and support (`n`) for **native script** vs. **romanized** titles separately.
- **AI-Label Filter:** Precision/Recall on explicit AI-labeled items AND **false-positive rate** on legitimate videos discussing AI.
- **Family Filter:** Recall on visibly unsuitable metadata AND **false-negative rate** on misleading-metadata items (documenting the metadata-only ceiling transparently).
- **Confidence Intervals:** Report 95% bootstrap confidence intervals and `p < 0.001` bounds (never `p = 0.0000`).
