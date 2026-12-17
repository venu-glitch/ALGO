---
language:
  - en
  - te
  - hi
  - ta
  - ko
  - es
  - ja
license: agpl-3.0
task_categories:
  - text-classification
  - ranking
tags:
  - recommender-systems
  - multilingual
  - reranking
  - mmr
  - ucb1
  - child-safety
  - ai-content-filtering
  - scrutable-recommenders
  - algorithmic-agency
pretty_name: ALGO DETOX Multilingual Feed Governance, Child-Safe & No-AI Benchmark (v1)
size_categories:
  - n<1K
---

# ALGO DETOX Multilingual Feed Governance, Child-Safe & No-AI Benchmark (v1)

## Dataset Summary

The **ALGO DETOX Multilingual Benchmark (`@algo/eval`)** is a structured, reproducible offline evaluation dataset designed to test **scrutable preference enforcement** (7-rank lexicographic filtering + **Child-Safe Age-Tier** and **No AI Videos** guardrails), **Hybrid + MMR + UCB1 reranking**, **creator-dominance fairness**, and **deterministic multilingual title/channel classification** across **7 scenarios** and **364 labeled candidates**.

> **Important Scope Notice:** Version 1 (`algo_multilingual_benchmark_v1.jsonl`) is an **offline, hand-labeled synthetic invariant & regression benchmark** authored to verify algorithmic invariants, hyperparameter Pareto frontiers (\(\lambda \times \epsilon\)), and romanized multilingual failure modes. It is **not** a scraped platform dump, includes tiny slices (e.g., `Japanese` has `n = 1` and must not be cited as reliable per-language performance), and must not be used for population-level generalization claims. See [`docs/HELD_OUT_DATASET_PLAN.md`](../../docs/HELD_OUT_DATASET_PLAN.md) for the planned held-out human-labelled corpus.

---

## Dataset Structure

Generate the publication-ready JSONL files locally with:

```bash
pnpm build
pnpm bench:export
```

This writes three files to `packages/eval/exports/`:
1. **`algo_multilingual_benchmark_v1.jsonl`** (364 rows — one labeled candidate per line)
2. **`algo_scenarios_v1.jsonl`** (7 rows — scenario preference profiles, include/exclude rules, Child-Safe/No-AI flags, and creator bandit priors)
3. **`algo_benchmark_results_v1.json`** (full deterministic baseline report: ablations `A0–A3`, paired bootstrap 95% CIs, 12-point Pareto sweep, and per-language F1)

### Candidate Schema (`algo_multilingual_benchmark_v1.jsonl`)

| Field | Type | Description |
| :--- | :--- | :--- |
| `scenario_id` | `string` | One of 7 scenarios (`telugu-hyd-romcoms`, `hindi-mumbai-comedy`, `korean-seoul-drama`, `tamil-chennai-comedy`, `spanish-latam-comedia`, `english-global-education`, `child_safe_no_ai_kids_4_7`). |
| `raw_rank` | `int` | Simulated raw platform rank (`1..52`), intentionally placing blocked/spam items near the top. |
| `video_id` | `string` | Synthetic candidate identifier. |
| `title` | `string` | Candidate title (native Unicode script, romanized text, ambiguous romanized text, or English). |
| `channel` | `string` | Candidate creator/channel name. |
| `category` / `subcategory` | `string` | Ground-truth taxonomy slugs. |
| `language` / `geography` | `string` | Metadata hint fields. |
| `true_language` | `string` | Ground-truth language label (`English`, `Telugu`, `Hindi`, `Tamil`, `Korean`, `Spanish`, `Japanese`). |
| `relevance` | `0 \| 1 \| 2 \| 3` | Graded relevance to the scenario's active preference profile. |
| `should_be_filtered` | `boolean` | Ground-truth hard-rule exclusion label (`true` if blocked by creator, keyword, or category exclude rule). |
| `strata` | `string` | Diagnostic slice: `blocked_rule`, `boosted_creator_cluster`, `native_script_relevant`, `romanized_relevant`, `ambiguous_romanized`, `partial_relevant`, or `irrelevant_distractor`. |

---

## Key Benchmark Properties (v1)

- **Creator-Dominance Stress Clusters:** Each scenario includes an 8-video cluster from a single boosted creator (`boosted_creator_cluster`) so MMR diversity (\(\lambda\)) and Creator Gini fairness are meaningfully tested.
- **Multilingual & Romanized Error Slices:** Includes native scripts (`తెలుగు`, `हिंदी`, `தமிழ்`, `한국어`, `Español`), cued romanized titles, and 24 intentionally cue-free `ambiguous_romanized` titles to measure Stage-1 recall limits honestly.

---

## Publishing on Hugging Face Datasets & Zenodo

### Option A — Hugging Face Hub
```bash
pip install huggingface_hub
huggingface-cli login
huggingface-cli repo create algo-multilingual-benchmark --type dataset
huggingface-cli upload <your-hf-username>/algo-multilingual-benchmark packages/eval/DATASET_CARD.md README.md --repo-type dataset
huggingface-cli upload <your-hf-username>/algo-multilingual-benchmark packages/eval/exports/ data/ --repo-type dataset
```

### Option B — Zenodo (Permanent DOI)
1. Connect your public GitHub repo (`venu-glitch/ALGO_DETOX`) at [zenodo.org/account/settings/github](https://zenodo.org/account/settings/github).
2. Create a GitHub Release (e.g., `v8.1.0-bench`) attaching `packages/eval/exports/*.jsonl` and `algo_benchmark_results_v1.json`.
3. Zenodo automatically mints a permanent, citable **DOI** and reads `CITATION.cff`.

---

## License & Citation

Released under **GNU AGPL-3.0** as part of the ALGO DETOX repository (`https://github.com/venu-glitch/ALGO_DETOX`). See root [`CITATION.cff`](../../CITATION.cff).
