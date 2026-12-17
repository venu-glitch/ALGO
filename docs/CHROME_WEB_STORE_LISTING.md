# Chrome Web Store Listing Draft — ALGO DETOX

> **Scope Alignment:** This draft matches the narrowed **Chrome Desktop + YouTube Home & Shorts MVP** (production manifest `apps/extension/public/manifest.json`). Do not add claims about Instagram, Facebook, TikTok, or mobile browsers to the Chrome Web Store listing until those surfaces are supported and verified.

---

## 1. Store Metadata

- **Name:** ALGO DETOX — Your Feed. Your Rules. (YouTube Feed Control)
- **Short Summary (≤ 132 chars):** Local-first Genre × Language × Region profiles, ranking modes & metadata filters for YouTube Home and Shorts. No account required.
- **Category:** Productivity
- **Primary Languages:** English, Telugu, Hindi
- **License:** Open Source (GNU AGPL-3.0)
- **Support Contact:** `venu@vibesecur.com` · `https://github.com/venu-glitch/ALGO_DETOX/issues`

---

## 2. Full Store Description

Take explicit control of your YouTube Home and Shorts feed directly in Chrome — locally, transparently, and without creating an account.

**What ALGO DETOX Does (YouTube Home & Shorts on Chrome Desktop):**
- **Portable Genre × Language × Region Profiles:** Switch between Study, Comedy, Telugu/Hindi/English, or Focus profiles in one click, or run a timed **Temporary Mode** that automatically restores your previous profile when the timer ends.
- **Understandable Ranking Modes:** Choose **Focused** (max 3 items/creator in the first screen), **Balanced** (recommended, max 2/creator), or **Diverse** (max 1/creator) to keep one channel from taking over your Home feed while honoring creators you explicitly allow-list.
- **1-Click False-Positive Recovery & Fail-Open Design:** Use **Show anyway**, **Allow creator**, **Never show**, or **Pause** at any time. If YouTube changes page layouts, ALGO DETOX fails open to restore native YouTube rather than leaving a blank screen.
- **Metadata-Based Family Filter & AI-Label Filter:** Optional toggles that inspect visible titles, channel names, hashtags, and disclosures to filter age-inappropriate or AI-labeled metadata, showing the matched signal in explanations.

**Honest Boundaries & Disclosures:**
- ALGO DETOX filters visible content in your browser and renders an ALGO-owned YouTube Home grid. It does **not** modify YouTube's private server-side recommendation algorithm.
- **Family Filter** is metadata-based only and does **not** replace YouTube Kids, OS parental controls, or adult supervision. Misleading metadata can let inappropriate videos through.
- **AI-Label Filter** inspects visible labels/disclosures only: unlabelled AI videos can pass, and legitimate videos discussing AI may occasionally be filtered.
- **Not affiliated with or endorsed by YouTube or Google LLC.** YouTube is a trademark of Google LLC.

---

## 3. Permission Justifications (Chrome Web Store Reviewer Form)

| Permission / Host | Justification |
| :--- | :--- |
| `storage` | Stores the user's preference profiles, ranking mode, include/exclude rules, and local activity log in `chrome.storage.local` (and optional Chrome Sync across the user's own signed-in Chrome profiles). |
| `alarms` | Fires a local browser alarm to automatically restore the user's previous profile when a Temporary Mode countdown timer expires. |
| `https://www.youtube.com/*`, `https://m.youtube.com/*` | Required to render the user's ranked ALGO Home grid, filter visible YouTube cards and Shorts according to user-declared rules, and expose 1-click Show anyway / Allow creator / Never show controls. |
| `optional_host_permissions` (Instagram, Facebook, TikTok) | Not requested on install. Reserved for experimental future support and never granted unless explicitly requested and approved by the user. |

*Note: `tabs`, `localhost`, and preview domains are **not** present in the production manifest.*

---

## 4. Chrome Web Store Privacy Disclosures

- **Single Purpose:** Client-side feed preference filtering and local reranking for YouTube Home and Shorts.
- **Data Collection:** ALGO DETOX collects **no** personal information, browsing history, watch history, analytics, or advertising identifiers.
- **Remote Code:** None. All filtering, classification, and ranking code is bundled locally in the extension package.
- **Data Transfer / Sale:** None. User-reviewed feedback exports (`Manager → Activity → Beta Feedback Export`) are copied/downloaded locally only when explicitly initiated by the user.
- **Privacy Policy URL:** `https://github.com/venu-glitch/ALGO_DETOX/blob/main/PRIVACY.md`

---

## 5. Screenshot Checklist (1280×800 PNG, before Store Submission)

- [ ] **Screenshot 1:** Popup (`380×580`) showing Active Profile, **Quick Setup** or **Focused / Balanced / Diverse** ranking modes, and **Pause** control.
- [ ] **Screenshot 2:** YouTube Home showing the ALGO-ranked grid with plain-language ranking reasons and active badges (no overlap with YouTube header).
- [ ] **Screenshot 3:** YouTube Shorts showing filtered overlay with **Next Short →**, **Show anyway**, and **Allow creator** recovery buttons.
- [ ] **Screenshot 4:** Popup showing **Family Filter** & **AI-Label Filter** with the upfront metadata-limitation disclaimer visible.
- [ ] **Screenshot 5:** Expanded Manager **Activity** tab showing **Beta Feedback Export (User-Reviewed)** JSON preview.

---

## 6. Support & Rollback Process

- **User Support:** `venu@vibesecur.com` and GitHub Issues (`https://github.com/venu-glitch/ALGO_DETOX/issues`), targeting ≤ 72-hour triage for false-positive or YouTube DOM breakage reports.
- **Emergency Mitigation:** Users can click **Pause** in the popup for instant native YouTube restoration while a selector fix is packaged and released through CI (`.github/workflows/beta-release.yml`).
