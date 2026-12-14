# ALGO — Your Feed. Your Rules.

[![License: MIT](https://img.shields.io/badge/License-MIT-orange.svg)](LICENSE)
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
├── LICENSE               # MIT License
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
```

- Start API (`http://localhost:4000`): `pnpm dev:api`
- Start Web PWA (`http://localhost:5173`): `pnpm dev:web`
- Build all 3 extension targets: `pnpm --filter @algo/extension build`

---

## Honest Capability Boundaries

- ALGO renders its own ranked Home grid on YouTube and filters/auto-skips visible browser DOM items on supported websites.
- ALGO does **not** rewrite private server-side recommendation algorithms or modify native iOS/Android apps.
- Instagram, Facebook, and TikTok web adapters are **beta** and depend on live platform DOM structure.

---

## Documentation & License

- [Publishing & Open-Source Rollout Guide](docs/PUBLISHING.md)
- [Privacy Policy](PRIVACY.md)
- [Contributing Guide](CONTRIBUTING.md)
- [MIT License](LICENSE)
