# Reproducibility Guide

This document provides exact instructions to reproduce ALGO's build, type checks, unit tests, offline multilingual benchmark (`pnpm bench`), and cross-browser extension bundles from a clean checkout.

---

## 1. Environment Prerequisites

- **Node.js:** `>= 20.x` (verified on `v22.11.0`)
- **pnpm:** `>= 9.x`
- **OS:** Linux or macOS (macOS + Xcode 15+ is required only for converting `apps/extension/dist-safari` into an iOS/macOS `.xcodeproj`)

---

## 2. Clean Build, Typecheck & Test Suite

From the repository root:

```bash
pnpm install
pnpm build
pnpm typecheck
pnpm test
```

Expected results:
- All 6 workspace packages (`@algo/shared`, `@algo/validation`, `@algo/api-client`, `@algo/taxonomy`, `@algo/preferences`, `@algo/eval`) and 3 apps (`apps/api`, `apps/web`, `apps/extension`) compile with zero errors.
- All **26 unit & benchmark invariant tests** pass via Vitest.

---

## 3. Reproducing the Offline Benchmark (`pnpm bench`)

```bash
pnpm build
pnpm bench
```

This runs `packages/eval/dist/cli.js` against the labeled dataset in `packages/eval/src/dataset.ts` (3 multilingual Genre × Language × Region scenarios, 39 candidates across English, Telugu, Hindi, Tamil, Korean, and Spanish) and prints:

1. **Table 1 — Ranking & Filtering Ablation Study (`k = 10`):**
   - `A0`: Raw platform order
   - `A1`: 7-rank deterministic filter only
   - `A2`: 7-rank filter + Hybrid scoring (`exploreRatio = 0`, `diversityLambda = 0.95`)
   - `A3`: Full ALGO (`exploreRatio = 0.20`, `diversityLambda = 0.72`, UCB1 + MMR)
   - Metrics: Rule Compliance %, NDCG@10, ILD@10, Unique Creators@10 %, Creator Gini, and Latency p50/p95 (ms, 15 iterations/scenario).
2. **Table 2 — Deterministic Language Classifier (`classifyMetadataDeterministic`):**
   - Evaluated with platform language hints stripped (title + channel only).
   - Metrics: Support, Precision, Recall, and F1 per language.

**Determinism Note:** All ranking metrics (Rule Compliance, NDCG@10, ILD@10, Unique Creators@10, Creator Gini) and classifier metrics (Precision, Recall, F1) are **100% deterministic** across runs. Only wall-clock latency (`p50`/`p95` ms) varies slightly with CPU load.

**Interpretation Caveat:** `packages/eval/src/dataset.ts` is an offline synthetic regression benchmark. Reproducing these numbers confirms algorithmic behavior and invariants, not empirical efficacy on live user populations.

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
