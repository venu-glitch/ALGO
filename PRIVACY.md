# ALGO DETOX Privacy Policy

**Effective Date:** December 2026  
**Project:** ALGO DETOX — Your Feed. Your Rules. (Open Source, AGPL-3.0)

ALGO DETOX is designed to be **local-first**: the core browser extension works without an account and without connecting to any ALGO server.

## 1. Local-First Extension Mode (Default — No Account Required)
When you use the ALGO DETOX browser extension by itself, your data stays in your browser's `chrome.storage.local` (and optionally `chrome.storage.sync` if you enable Chrome Sync):
- Your preference profiles (name, selected language, region, include/avoid topics, boosted/blocked creators, family/AI-label filter toggles).
- Extension settings (Full Hide vs. Dim mode, Strict Detox toggle, per-platform enable flags, Match vs. Discovery ratio, and active Temporary Mode timer).
- A local activity log of your own preference changes (clearable in one click inside **Manager → Activity**).
- On-page filtering runs locally in your browser using `@algo/preferences` against visible video/post titles, creator names, and hashtags.
- YouTube feed discovery fetches public YouTube pages/results directly from your browser matching your chosen Genre, Language, and Region.
- Optional Sync Codes (`ALGO1:...`) are encoded locally by you for manual copy/paste between browser profiles without an account.

## 2. Optional Hosted / Self-Hosted API Mode (Explicit Opt-In)
The `apps/api` backend and `apps/web` dashboard are **optional**. If you choose to register or connect your extension to an ALGO API server, that server receives and stores:
- **Account data:** email address, salted bcrypt password hash, display name, preferred language, and timezone.
- **Profile & sync data:** preference profiles, active profile state, activation history, extension heartbeat timestamp, and content feedback you explicitly submit.
- **Optional external LLM classification (disabled by default):** video titles and channel names submitted to `POST /v1/content/classify` are classified locally with deterministic rules unless the server operator explicitly sets `ENABLE_EXTERNAL_LLM_CLASSIFIER=true` and configures an LLM provider key (Gemini, OpenAI, or Azure OpenAI). Only when enabled are ambiguous titles/channel names sent to that configured LLM provider.
- **Optional YouTube Data API v3:** if the server operator configures `YOUTUBE_API_KEY`, server-side discovery queries are sent to Google's YouTube Data API v3 using your selected Genre, Language, and Region keywords.

## 3. What ALGO DETOX Does NOT Do
- Does **not** sell, rent, or trade your personal data or browsing history.
- Does **not** include third-party advertising SDKs, analytics trackers, or background telemetry beacons.
- Does **not** collect your YouTube or social-media passwords, cookies, or private messages.

## 4. Exporting & Deleting Your Data
- **Extension (local):** Clear all stored data at any time via **Manager → Settings → Factory Reset**, or by uninstalling the extension.
- **Optional API:** Export your account data via `GET /v1/account/export` or permanently delete your account and profiles via `DELETE /v1/account`.

## 5. Contact & Security Disclosures
For privacy questions or private security vulnerability reports, email **[venu@vibesecur.com](mailto:venu@vibesecur.com)** (see also `SECURITY.md`) or open a non-sensitive issue at [https://github.com/venu-glitch/ALGO_DETOX](https://github.com/venu-glitch/ALGO_DETOX).
