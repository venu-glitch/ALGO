# ALGO DETOX Model & System Card

**System:** ALGO DETOX Preference & Safety Engine (`@algo/preferences`), Deterministic Multilingual Classifier (`@algo/taxonomy`), and Browser Extension (`apps/extension`)  
**Version:** 8.2.0  
**License:** AGPL-3.0

---

## 1. System Overview & Intended Use

ALGO is a **local-first, scrutable preference-enforcement and reranking system** that allows users to declare explicit **Genre × Language × Region** rules and apply them to:
1. ALGO-owned discovery feeds (`apps/web` and the YouTube Home in-place grid).
2. Visible content items rendered in browser DOMs on supported web platforms (YouTube, Instagram, Facebook, TikTok).

**Intended Users:** Individuals seeking explicit, transparent control over their web feeds; multilingual and diaspora viewers; students and deep-work users seeking distraction reduction; and HCI/RecSys researchers studying scrutable client-side reranking.

---

## 2. Out-of-Scope Uses & Explicit Non-Claims

- **Does NOT rewrite server-side algorithms:** ALGO cannot access or modify the private server-side recommendation models of YouTube, Instagram, Facebook, or TikTok. It only reranks ALGO-owned candidate lists and filters/dims/skips items already visible in the browser DOM.
- **Not a certified parental-control or pixel-level AI-detection guarantee:** ALGO DETOX's **Child-Safe Mode** (`kids_4_7`, `kids_8_12`, `teen_13_16`) and **No AI Videos** shield operate deterministically on visible metadata (titles, creator names, hashtags, and synthetic-content disclosures). They cannot inspect raw video frames/audio or replace OS-level parental controls, and unlabeled AI content without metadata cues will pass through.
- **Not for automated scraping or bulk harvesting:** ALGO is designed for interactive personal browsing, not bulk data extraction.

---

## 3. Data, Training & Classifier Assumptions

- **Zero Pre-Trained Weights in Stage 1:** `@algo/taxonomy` and `@algo/preferences` are purely deterministic TypeScript modules (Unicode script ranges, curated taxonomy keywords, 7-rank precedence rules, Hybrid + MMR + UCB1 equations). No user data is used to train external models.
- **Optional Stage-2 LLM Classification (`apps/api`):** Only invoked on server-configured deployments when deterministic confidence is below threshold; never required for the standalone browser extension.
- **Benchmark Data Caveat:** `packages/eval/src/dataset.ts` is an offline, synthetic, hand-labeled regression dataset (**7 scenarios, 364 candidates across 7 languages**, including a Child-Safe + No AI Videos scenario) used for ablation, safety-guardrail, and invariant testing. Its metrics should not be generalized as population-level accuracy on arbitrary internet video titles.

---

## 4. Known Limitations, Bias & Failure Modes

| Failure Mode | Cause | Current Mitigation / Honesty Boundary |
| :--- | :--- | :--- |
| **Romanized Multilingual Recall Gaps** | Titles written in Latin script without explicit language/region cue words default to English (`en`). | Measured openly in `pnpm bench` (**Macro-F1 0.944, Micro-F1 0.942**; non-English recall ~0.875 on ambiguous romanized slices); explicit platform language hints override fallback when available. |
| **Unlabeled AI Content** | Generative videos with zero AI hashtags, tool names, or synthetic-content disclosures cannot be detected from text metadata alone. | Documented transparently as a metadata-level shield; users can also one-click block repeat AI-slop creators via **Never show**. |
| **DOM Selector Fragility** | Social platforms frequently obfuscate or rename HTML elements (e.g., Facebook Watch, TikTok). | Fallback video-container heuristics in `social-content.ts`; IG/FB/TikTok labeled honestly as **beta**. |
| **Creator/Filter Bubble Risk** | Heavy explicit excludes + boosted creators can over-narrow discovery. | UCB1 exploration slots (\(\epsilon \in [0, 0.5]\)) + MMR diversity penalty (\(\lambda \in [0.5, 0.95]\)) + 1-click Temporary Mode & Factory Reset. |
| **Mobile Native App Sandboxing** | iOS and Android prevent extensions from modifying official native apps. | Targets mobile web browsers (Firefox Android, Kiwi Android, Safari iOS Web Extension). |

---

## 5. Privacy, Security & Ethics

- **Local-First by Default:** Profiles, rules, creator bandit counters, and activity logs stay in `chrome.storage.local` (and optional `chrome.storage.sync` across the user's own signed-in browser profiles).
- **No Telemetry or Ad Tracking:** ALGO collects no analytics, browsing history, or personally identifiable information. See [`PRIVACY.md`](./PRIVACY.md).
- **Transparency & Reversibility:** Every filter decision exposes its exact matched rule rank and value, and users can pause, dim instead of hide, switch profiles, or reset all state at any time.
