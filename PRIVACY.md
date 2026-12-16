# ALGO Privacy Policy

**Effective Date:** December 2026  
**Project:** ALGO — Your Feed. Your Rules. (Open Source)

ALGO is designed to be **local-first and privacy-respecting**.

## 1. Data Stored Locally in Your Browser
When you use the ALGO browser extension, the following data is stored locally in `chrome.storage.local` (and optionally mirrored to `chrome.storage.sync` when your browser's sync feature is enabled):
- Your preference profiles (name, selected language, region, include/avoid topics, boosted/blocked creators).
- Extension settings (Full Hide vs. Dim mode, Strict Detox toggle, per-platform enable flags, Match vs. Discovery ratio, and active Temporary Mode timer).
- A local, privacy-conscious activity log of your own preference changes (clearable in one click inside **Manager → Activity**).

## 2. What ALGO Does NOT Collect
- ALGO does **not** sell, rent, or trade your personal data or browsing history.
- ALGO does **not** inject third-party analytics, ad trackers, or telemetry beacons.
- ALGO does **not** transmit your social-media passwords, private messages, or cookies.

## 3. Page Content & Network Requests
- **On-page filtering** runs locally in your browser using `@algo/preferences` against visible video/post titles, creator handles, and hashtags.
- **YouTube feed discovery** fetches public YouTube results matching your chosen Genre, Language, and Region (either directly or via your configured ALGO API backend).
- **Optional Sync Codes** (`ALGO1:...`) are encoded locally by you so you can copy/paste your profiles between Chrome profiles without an account.

## 4. Deleting Your Data
You can clear all stored ALGO data at any time via **Manager → Settings → Factory Reset**, or by uninstalling the extension.

## 5. Contact
For privacy questions or security disclosures, email **[venu@vibesecur.com](mailto:venu@vibesecur.com)** or open an issue at [https://github.com/venu-glitch/ALGO_DETOX](https://github.com/venu-glitch/ALGO_DETOX).
