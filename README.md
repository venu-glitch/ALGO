# ALGO DETOX — Your Feed. Your Rules.

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-orange.svg)](LICENSE)
[![Extension: v8.1](https://img.shields.io/badge/Extension-v8.1-FF7417.svg)](#browser-extension-targets)

**ALGO** is an open-source content preference and feed-control platform that gives you Netflix-style **Genre × Language × Region** controls, deterministic 7-rank filtering, Hybrid + MMR + UCB1 ranking, Temporary Mode timers, and Strict Detox across desktop and mobile web.

---

## Live Demo

> Watch the live Chrome demo recording: **[`docs/media/algo-demo.mp4`](docs/media/algo-demo.mp4)**

### YouTube Home Reranking & 380 px Control Popup (Telugu + Hyderabad)
![ALGO YouTube and Popup Before and After](docs/media/algo-youtube-popup.png)

### Instagram Reels Live Detection, Filtering & Auto-Skip
![ALGO Instagram Reels Before and After](docs/media/algo-instagram-reels.png)

---

## Key Features

- **Netflix-Style Genre × Language × Region Controls:** Switch Language (`English`, `Telugu`, `Hindi`, `Tamil`, `Malayalam`, `Kannada`, `Korean`, `Spanish`, `Japanese`, etc.), Region (`Global`, `India`, `Hyderabad`, `Mumbai`, `USA`, `UK`, etc.), and Include/Avoid genre chips (`Rom-Coms`, `Sitcoms`, `Stand-up`, `Drama`, `Thrillers`, `K-Drama`, `Learning`, etc.) to reshape your feed immediately.
- **7-Rank Deterministic Filter + Hybrid MMR/UCB1 Ranking (`packages/preferences`):** Transparent rule evaluation combined with Intent, Creator Affinity, Freshness, UCB1 Exploration (`Match vs. Discovery` slider), and Maximal Marginal Relevance (MMR) anti-repeat diversity.
- **Temporary Mode (`chrome.alarms`):** Run a 15 / 30 / 60-minute timed profile with live countdown, pause/resume, and automatic restore.
- **Expanded Management View (`manager.html`):** Full-page dashboard for **Overview, Feed, Rules, Profiles** (create, activate, rename, duplicate, delete), **Activity** (privacy-conscious, clearable), and **Settings** (Cross-Profile Sync Codes + Factory Reset).
- **Strict Detox Mode:** Hides Shorts shelves, Reels/Explore clutter, and distracting sidebars.
- **Cross-Profile Sync Codes:** Transfer profiles, learned creators, and settings across Chrome profiles in one click — no account required.

---

## Browser Extension Targets

Running `pnpm --filter @algo/extension build` produces three ready-to-install targets supporting both desktop and mobile web (`m.youtube.com`, `m.instagram.com`, `m.facebook.com`, `m.tiktok.com`):

| Target Directory | Browsers | Install Method |
| --- | --- | --- |
| `apps/extension/dist/` | **Chrome, Edge, Brave** (Desktop) & **Kiwi Browser** (Android) | Load unpacked in `chrome://extensions` (Developer mode ON) or load `.zip` in Kiwi Android. |
| `apps/extension/dist-firefox/` | **Firefox** (Desktop & Android) | Load via `about:debugging` or package as `.xpi` for Firefox Android / AMO. |
| `apps/extension/dist-safari/` | **Safari** (iOS, iPadOS & macOS) | Run `bash apps/extension/scripts/convert-safari-xcode.sh` on macOS with Xcode. |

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
git clone https://github.com/venu-glitch/ALGO.git
cd ALGO
pnpm install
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

## Research Artifacts & Reproducibility

ALGO separates hard deterministic preference enforcement (7-rank lexicographic precedence) from soft Hybrid + MMR + UCB1 reranking (`@algo/preferences`) and provides an offline, reproducible multilingual ablation benchmark (`@algo/eval`).

- [Technical Report (`docs/TECHNICAL_REPORT.md`)](docs/TECHNICAL_REPORT.md) — Formal 7-rank lattice, Hybrid + MMR + UCB1 equations, 312-item ablation, bootstrap CIs, and MMR × UCB1 Pareto analysis.
- [Benchmark Dataset Card (`packages/eval/DATASET_CARD.md`)](packages/eval/DATASET_CARD.md) — Hugging Face / Zenodo-ready dataset schema & `pnpm bench:export` JSONL publisher.
- [User Study Protocol (`docs/USER_STUDY_PROTOCOL.md`)](docs/USER_STUDY_PROTOCOL.md) — IRB-ready within-subjects HCI/RecSys study design paired with the extension's zero-PII **Export Study JSONL** tool.
- [Model & System Card (`MODEL_CARD.md`)](MODEL_CARD.md) — Intended use, non-claims, classifier failure modes, bias, and privacy boundaries.
- [Reproducibility Guide (`REPRODUCIBILITY.md`)](REPRODUCIBILITY.md) — Exact commands to reproduce build, tests, `pnpm bench`, `pnpm bench:export`, and cross-browser bundles.
- [Citation Metadata (`CITATION.cff`)](CITATION.cff) — Machine-readable citation file for academic papers.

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
