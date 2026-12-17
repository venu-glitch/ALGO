# ALGO DETOX — Your Feed. Your Rules.

*Developed by **Devo AI Research Lab***

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-orange.svg)](LICENSE)
[![Extension: v8.2.2](https://img.shields.io/badge/Extension-v8.2.2-FF7417.svg)](#browser-extension-targets)

## The Problem
One curious click on YouTube, Instagram, or TikTok can hijack your feed for weeks. Engagement algorithms optimize for watch time, not your intent — flooding your screen with doomscrolling Shorts/Reels, clickbait, synthetic AI slop, and content that doesn't match your language, mood, or family's age. You can't simply tell platforms what you want to see right now and switch cleanly when your context changes.

## The Solution: ALGO DETOX — Your Feed. Your Rules.
**ALGO DETOX** is an open-source (**AGPL-3.0**), local-first browser extension developed by **Devo AI Research Lab** focused on **Chrome desktop + YouTube Home & Shorts** (with English, Telugu, and Hindi as initial focus languages; other platforms/browsers are experimental):

- **Netflix-style Genre × Language × Region profiles:** Switch between Study, Comedy, Telugu/Hindi/English regional feeds, or Focus mode in one tap — without waiting weeks to retrain an algorithm.
- **Family Filter / Kids Learning Profiles (Ages 4–7, 8–12, 13–16):** Metadata-based age-tier starter profiles that steer discovery toward learning/kids topics and hide Shorts by default for ages 4–12. *(Metadata-based aid only — does not replace YouTube Kids, OS parental controls, or adult supervision.)*
- **AI-Label / AI-Slop Metadata Filter:** Deterministically filters visible titles, channels, and hashtags containing AI disclosures, generative-tool names, or `#aislop` tags. *(Unlabelled AI content can pass, and legitimate videos discussing AI tools may be filtered — recover in one click via **Show anyway** or **Allow creator**.)*
- **Strict Detox & Temporary Mode:** Hides Shorts shelves and auto-restores your profile when your timer ends — powered locally by a transparent 7-rank preference engine and Hybrid + MMR + UCB1 reranking, with no account or server required in local-first mode (see [`PRIVACY.md`](PRIVACY.md) for optional API data flows).

---

## Live Demo

> Watch the live Chrome demo recording: **[`docs/media/algo-demo.mp4`](docs/media/algo-demo.mp4)**

### YouTube Home Reranking & 380 px Control Popup (Telugu + Hyderabad)
![ALGO YouTube and Popup Before and After](docs/media/algo-youtube-popup.png)

### Instagram Reels Live Detection, Filtering & Auto-Skip
![ALGO Instagram Reels Before and After](docs/media/algo-instagram-reels.png)

---

## Key Features

- **Netflix-Style Genre × Language × Region Controls:** Switch Language (`English`, `Telugu`, `Hindi`, plus additional experimental languages), Region (`Global`, `India`, `Hyderabad`, `Mumbai`, `USA`, `UK`, etc.), and Include/Avoid genre chips (`Rom-Coms`, `Sitcoms`, `Stand-up`, `Drama`, `Thrillers`, `K-Drama`, `Learning`, `Kids Learning`, `Science for Kids`, etc.) to reshape your YouTube Home feed immediately.
- **Family Filter / Kids Learning Profiles (Metadata-Based Aid):** Choose **Kids 4–7 (Early Learner)**, **Kids 8–12 (Explorer)**, or **Teen 13–16 (Safe Study & Fun)** as a starter profile or filter on any profile — filters age-inappropriate metadata signals, hides YouTube Shorts by default for ages 4–12, and steers YouTube Home discovery toward learning, stories, and science. *Because filtering inspects visible text metadata only, harmful videos with misleading titles can slip through; it does not replace YouTube Kids, OS parental controls, or adult supervision.*
- **AI-Label / AI-Slop Metadata Filter:** One-click toggle that filters visible synthetic-content disclosures, generative-tool names (`Sora`, `Midjourney`, `Runway Gen`, `Kling AI`, `ElevenLabs`, `Suno`, `Veo`), `#aislop` / `#aigenerated` tags, and AI-slop formats, showing the matched metadata signal in explanations. *Unlabelled AI content can pass, and legitimate educational/news videos discussing AI tools may be filtered.*
- **YouTube Shorts Filtering & Recovery:** Dedicated Shorts detector with live scanned/filtered counters, inline `+ More` / `Never show` creator controls, pause/mute overlays with **Next Short →**, **Show anyway**, and **Allow creator**, plus auto-skip.
- **7-Rank Deterministic Filter + Hybrid MMR/UCB1 Ranking (`packages/preferences`):** Transparent rule evaluation combined with Intent, Creator Affinity, Freshness, UCB1 Exploration (`Match vs. Discovery` slider), and Maximal Marginal Relevance (MMR) anti-repeat diversity.
- **Temporary Mode (`chrome.alarms`):** Run a 15 / 30 / 60-minute timed profile with live countdown, pause/resume, and automatic restore.
- **Expanded Management View (`manager.html`):** Full-page dashboard for **Overview, Feed, Rules, Profiles** (create, activate, rename, duplicate, delete), **Activity** (local, clearable), and **Settings** (Cross-Profile Sync Codes + Factory Reset).
- **Strict Detox Mode:** Hides Shorts shelves and distracting sidebars.
- **Cross-Profile Sync Codes:** Transfer profiles, learned creators, and settings across Chrome profiles in one click — no account required.

---

## Support Matrix & Browser Extension Targets

The **supported MVP** is **Chrome desktop + YouTube Home and Shorts** (minimal production permissions: `storage`, `alarms`, and `https://www.youtube.com/*` / `https://m.youtube.com/*` only; no `tabs`, `localhost`, or preview hosts). Other platforms and browsers are **experimental / planned** and use optional host permissions.

| Surface / Browser | Status | Manual Verification | Limitations |
| --- | --- | --- | --- |
| **Chrome Desktop + YouTube Home & Shorts** | **Supported MVP** | Verified in live Chrome QC (v8.2.1; v8.2.2 follow-up patches unit-tested) | Relies on visible DOM metadata & selectors; platform DOM changes may require selector updates. |
| **Instagram Reels (Web)** | **Experimental** | Spot-checked in Chrome QC (v8.2.1) | Optional host permission only; not enabled in default production content scripts. |
| **Facebook / TikTok (Web)** | **Experimental** | Not verified in current build | Optional host permission only; selectors may break without notice. |
| **Firefox (Desktop & Android)** | **Experimental / Planned** | Manifest built & unit-tested; not manually verified in current build | Gecko MV3 target generated by `build.mjs`. |
| **Kiwi Browser (Android)** | **Experimental / Planned** | Not verified in current build | Shares Chromium bundle (`apps/extension/dist/`). |
| **Safari (iOS / macOS)** | **Experimental / Planned** | Not verified in current build | Requires macOS Xcode conversion (`convert-safari-xcode.sh`). |

Run `pnpm --filter @algo/extension build` to build production manifests from source (or `pnpm --filter @algo/extension build:dev` for local `localhost` bridge development). Legacy prebuilt v8.2.2 archives remain in [`releases/v8.2.2/`](releases/v8.2.2/) for reference.

---

## Monorepo Architecture

```
ALGO/
├── apps/
│   ├── extension/        # Multi-target MV3 extension (Chrome/Kiwi, Firefox Android, iOS Safari)
│   ├── web/              # React + Vite + Tailwind Web PWA & ALGO Discovery Feed
│   └── api/              # NestJS REST + SSE backend (profiles, YouTube discovery, AI classifier)
├── packages/
│   ├── preferences/      # Deterministic 7-rank filter + Hybrid/MMR/UCB1 ranking engine
│   ├── taxonomy/         # Multilingual genre & topic taxonomy
│   ├── shared/           # Shared TypeScript domain types
│   ├── validation/       # Shared Zod validation schemas
│   └── api-client/       # Typed REST + SSE client
├── docs/
│   ├── PUBLISHING.md     # Open-source & Chrome/Firefox/Edge/Safari store publishing guide
│   └── media/            # Demo video & screenshots
├── LICENSE               # GNU AGPL-3.0 License
├── PRIVACY.md            # Local-first Privacy Policy (Store-ready)
└── CONTRIBUTING.md       # Contributor setup & guidelines
```

---

## Quick Start (Developers)

```bash
git clone https://github.com/venu-glitch/ALGO_DETOX.git
cd ALGO_DETOX
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm test
pnpm bench
```

- Start API (`http://localhost:4000`): `pnpm dev:api`
- Start Web PWA (`http://localhost:5173`): `pnpm dev:web`
- Build all 3 extension targets: `pnpm --filter @algo/extension build`
- Run offline multilingual ablation benchmark: `pnpm bench`

---

## Synthetic Invariant Benchmark, Beta Validation & Reproducibility

![ALGO DETOX v8.2.0 Synthetic Invariant & Regression Benchmark](docs/media/algo-benchmark-v8.2.0.png)

ALGO separates hard deterministic preference enforcement (7-rank lexicographic precedence) from soft Hybrid + MMR + UCB1 reranking (`@algo/preferences`) and provides an offline, reproducible **synthetic invariant & regression benchmark** (`@algo/eval`) — used to verify algorithmic invariants, not population-level real-world accuracy.

- [Technical Report (`docs/TECHNICAL_REPORT.md`)](docs/TECHNICAL_REPORT.md) — Formal 7-rank + Family/AI-Label metadata lattice, Hybrid + MMR + UCB1 equations, 364-item / 7-scenario synthetic regression ablation, bootstrap CIs (`p < 0.001`), and MMR × UCB1 Pareto analysis.
- [Benchmark Dataset Card (`packages/eval/DATASET_CARD.md`)](packages/eval/DATASET_CARD.md) — Synthetic invariant dataset schema & `pnpm bench:export` JSONL publisher.
- [Held-Out Human-Labelled Dataset Plan (`docs/HELD_OUT_DATASET_PLAN.md`)](docs/HELD_OUT_DATASET_PLAN.md) — Planned human-annotated corpus with inter-annotator agreement (`κ`/`α`), creator-grouped test separation, and disaggregated error reporting.
- [Beta Recruitment & Operations Kit (`docs/BETA_RECRUITMENT.md`)](docs/BETA_RECRUITMENT.md) & [Tracker Template (`docs/beta-tracker-template.csv`)](docs/beta-tracker-template.csv) — 28–30 adult recruitment plan, 8 screening questions, pre-registered thresholds, and Day 3/7/14 check-ins.
- [Local Beta Metrics & Feedback Export (`docs/BETA_METRICS.md`)](docs/BETA_METRICS.md) — User-reviewed JSON feedback export spec with zero automatic telemetry.
- [Beta & User Study Protocol (`docs/USER_STUDY_PROTOCOL.md`)](docs/USER_STUDY_PROTOCOL.md) — Draft protocol (not yet IRB-reviewed) paired with the extension's zero-PII **Beta Feedback Export / Study JSONL** tools.
- [Chrome Web Store Listing Draft (`docs/CHROME_WEB_STORE_LISTING.md`)](docs/CHROME_WEB_STORE_LISTING.md) — Narrowed Chrome + YouTube MVP copy, permission justifications, privacy disclosures, and screenshot checklist.
- [Model & System Card (`MODEL_CARD.md`)](MODEL_CARD.md) — Intended use, non-claims, classifier failure modes, bias, and privacy boundaries.
- [Reproducibility Guide (`REPRODUCIBILITY.md`)](REPRODUCIBILITY.md) — Exact commands to reproduce build, tests, `pnpm bench`, `pnpm bench:export`, and CI-built beta bundles (`.github/workflows/beta-release.yml`).
- [Citation Metadata (`CITATION.cff`)](CITATION.cff) — Machine-readable citation file.

---

## Honest Capability Boundaries

- ALGO renders its own ranked Home grid on YouTube and filters/auto-skips visible browser DOM items on supported websites.
- ALGO does **not** rewrite private server-side recommendation algorithms or modify native iOS/Android apps.
- Instagram, Facebook, and TikTok web adapters are **beta** and depend on live platform DOM structure.
- The `pnpm bench` dataset (`packages/eval/src/dataset.ts`) is an offline, hand-labeled synthetic regression benchmark — not a population-representative user study.

---

## Documentation & License

- [Technical Report](docs/TECHNICAL_REPORT.md)
- [Model & System Card](MODEL_CARD.md)
- [Reproducibility Guide](REPRODUCIBILITY.md)
- [Citation Metadata](CITATION.cff)
- [Publishing & Open-Source Rollout Guide](docs/PUBLISHING.md)
- [Privacy Policy](PRIVACY.md)
- [Contributing Guide](CONTRIBUTING.md)
- [GNU AGPL-3.0 License](LICENSE)

---

## Contact

- **Organization:** Devo AI Research Lab
- **Email:** [venu@vibesecur.com](mailto:venu@vibesecur.com) (support, research collaboration, and commercial licensing inquiries)
- **GitHub:** [github.com/venu-glitch/ALGO_DETOX](https://github.com/venu-glitch/ALGO_DETOX)
