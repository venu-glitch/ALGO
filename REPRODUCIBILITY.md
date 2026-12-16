# Reproducibility Guide

This document provides exact instructions to reproduce ALGO's build, type checks, unit tests, offline multilingual benchmark (`pnpm bench`), and cross-browser extension bundles from a clean checkout.

---

## 1. Environment Prerequisites

- **Node.js:** `>= 20.x` (verified on `v22.11.0`)
- **pnpm:** `>= 9.x`
- **OS:** Linux or macOS (macOS + Xcode 15+ is required only for converting `apps/extension/dist-safari` into an iOS/macOS `.xcodeproj`)

---

## 2. Clean Build, Typecheck, Test & Benchmark Suite

From a clean checkout with no pre-existing `dist/` directories:

```bash
git clone https://github.com/venu-glitch/ALGO_DETOX.git
cd ALGO_DETOX
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm test
pnpm bench
```

Expected results:
- All 6 workspace packages (`@algo/shared`, `@algo/validation`, `@algo/api-client`, `@algo/taxonomy`, `@algo/preferences`, `@algo/eval`) resolve cleanly via TypeScript project references (`tsconfig.json`) and compile alongside all 3 apps (`apps/api`, `apps/web`, `apps/extension`) with zero errors.
- All **33 unit, safety & benchmark invariant tests** pass via Vitest.
- **Release version source of truth:** `apps/extension/public/manifest.json` (`8.2.2`).

---

## 3. Reproducing & Exporting the Offline Benchmark (`pnpm bench` & `pnpm bench:export`)

```bash
pnpm build
pnpm bench
pnpm bench:export
```

This runs `packages/eval/dist/cli.js` against the labeled dataset in `packages/eval/src/dataset.ts` (**7 scenarios — 6 multilingual Genre × Language × Region scenarios plus 1 Child-Safe Ages 4–7 + No AI Videos Shield scenario — totaling 364 labeled candidates across 7 languages**) and prints:

1. **Table 1 — Ranking & Filtering Ablation Study (`k = 10`):** `A0` (Raw) through `A3` (Full ALGO) across Rule Compliance %, NDCG@10, ILD@10, Unique Creators@10 %, Creator Gini, and Latency p50/p95.
2. **Table 2 — Paired Bootstrap Significance Tests:** 2,000 deterministic seeded resamples computing 95% confidence intervals and two-sided \(p\)-values for `A3 vs A0`, `A3 vs A1`, and `A3 vs A2`.
3. **Table 3 — MMR (\(\lambda\)) × UCB1 (\(\epsilon\)) Pareto Sensitivity Sweep:** 12-point grid exposing the relevance vs. creator-fairness trade-off.
4. **Table 4 — Deterministic Language Classifier:** Per-language Precision, Recall, F1, Macro-F1, and Micro-F1 with platform language hints stripped.

`pnpm bench:export` writes Hugging Face / Zenodo-ready JSONL artifacts (`algo_multilingual_benchmark_v1.jsonl`, `algo_scenarios_v1.jsonl`, `algo_benchmark_results_v1.json`) to `packages/eval/exports/` (see `packages/eval/DATASET_CARD.md`).

**Determinism Note:** All ranking, Pareto, bootstrap, and classifier metrics are **100% deterministic** across runs. Only wall-clock latency (`p50`/`p95` ms) varies slightly with CPU load.

**Interpretation Caveat:** `packages/eval/src/dataset.ts` is an offline synthetic stress-test benchmark. Reproducing these numbers confirms algorithmic behavior and invariants, not empirical efficacy on live user populations (see `docs/USER_STUDY_PROTOCOL.md` for the human-subjects study design).

---

## 4. Reproducing Cross-Browser Extension Bundles

```bash
pnpm --filter @algo/extension build
```

This generates three independent Manifest V3 targets:
- `apps/extension/dist/` — Chrome, Edge, Brave, and Kiwi Android
- `apps/extension/dist-firefox/` — Firefox Desktop and Firefox Android
- `apps/extension/dist-safari/` — Safari iOS & macOS Web Extension

To wrap the Safari bundle into an Xcode project on macOS:

```bash
bash apps/extension/scripts/convert-safari-xcode.sh
```

---

## 5. Known Platform Access Limitations During Verification

Automated headless or unauthenticated VM testing cannot bypass third-party login walls or anti-bot CAPTCHAs on signed-in Facebook Home/Reels or TikTok feeds. Live verification of those surfaces requires an interactive signed-in browser session.
