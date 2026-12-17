# Open-Source & Store Publishing Guide for ALGO DETOX

This guide explains how to open-source ALGO DETOX cleanly and publish the browser extensions across every major store.

## 1. Open-Source Readiness Checklist
- [x] **License:** `LICENSE` (GNU AGPL-3.0 — OSI open-source copyleft that prevents closed-source commercial clones while supporting commercial dual-licensing).
- [x] **Privacy Policy:** `PRIVACY.md` (mandatory for Chrome Web Store, Firefox AMO, and Apple App Store).
- [x] **Contributor Guide:** `CONTRIBUTING.md`.
- [x] **Demo Media:** `docs/media/algo-demo.mp4` and before/after screenshots.
- [ ] **GitHub Repository Settings:** Set repository visibility to **Public**, add topics (`chrome-extension`, `firefox-addon`, `safari-extension`, `youtube`, `instagram`, `digital-wellbeing`, `child-safety`, `no-ai`, `recommendation-engine`), and create a **GitHub Release** (`v8.2.2`) attaching the 3 extension bundles and `packages/eval/exports/*.jsonl`.

## 2. Store Publishing Possibilities

| Store / Channel | Fee | Review Time | Requirements & Gotchas |
| --- | --- | --- | --- |
| **GitHub Releases (Direct)** | Free | Instant | Attach `algo-detox-chrome-kiwi-v8.2.2.zip`, `algo-detox-firefox-android-v8.2.2.xpi`, and `algo-detox-safari-ios-v8.2.2.zip`. Best for early adopters, developers, and Android Kiwi users. |
| **Chrome Web Store** | $5 one-time | 1–5 days | Build production bundle via `pnpm --filter @algo/extension build` (`apps/extension/dist/`). Production permissions are minimized to `storage`, `alarms`, and YouTube (`https://www.youtube.com/*`, `https://m.youtube.com/*`) only — no `tabs`, `localhost`, or preview hosts; experimental social sites live in `optional_host_permissions`. Include `PRIVACY.md` URL, 1280×800 screenshots, and honest metadata-only disclaimers for Family Filter and AI-Label filtering. |
| **Microsoft Edge Add-ons** | Free | 2–5 days | Upload the **exact same** Chrome zip (`algo-detox-chrome-kiwi-v8.2.2.zip`). Zero extra code. |
| **Firefox Add-ons (AMO — Desktop & Android)** | Free | 1–3 days | Upload `algo-detox-firefox-android-v8.2.2.xpi` + source zip (since `esbuild` bundles TypeScript). Works on both Firefox Desktop and **Firefox Android**. |
| **Apple App Store (iOS & macOS Safari)** | $99/year | 2–7 days | Run `apps/extension/scripts/convert-safari-xcode.sh` on macOS with Xcode, sign with your Apple Developer Team, and submit via App Store Connect. |

## 3. Recommended Rollout Order
1. **Today (Free):** Make GitHub repo **Public** and publish **GitHub Release `v8.2.2`** with the 3 bundles + benchmark JSONL + demo video.
2. **Week 1 ($5 total):** Submit to **Chrome Web Store**, **Microsoft Edge Add-ons**, and **Firefox AMO (Desktop + Android)**.
3. **Week 2–3 ($99/yr):** Convert & sign the **iOS Safari** build on macOS/Xcode and submit to the Apple App Store.
4. **Open-Core / Dual-License Monetization (Optional):** Keep the core extension & deterministic engine **AGPL-3.0 open source**, offer commercial licenses for closed-source integrators (contact: **[venu@vibesecur.com](mailto:venu@vibesecur.com)**), and charge for hosted **ALGO Cloud** (multi-device sync, managed YouTube Data API v3 backend, AI multilingual classifier, and Family/Focus dashboards).
