# Contributing to ALGO DETOX

Thank you for helping build **ALGO DETOX — Your Feed. Your Rules.**!

## Prerequisites
- Node.js 22+ (matches CI and Dockerfile runtime)
- `pnpm` 9.15.0

## Local Setup (Clean Checkout)

```bash
git clone https://github.com/venu-glitch/ALGO_DETOX.git
cd ALGO_DETOX
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm test
pnpm bench
```

## Versioning Source of Truth
- **Product & Release Version:** `apps/extension/public/manifest.json` (`"version"`, currently `8.2.2`) is the single source of truth for extension releases, `CITATION.cff`, `MODEL_CARD.md`, `docs/TECHNICAL_REPORT.md`, and `docs/PUBLISHING.md`.
- **Internal Workspace Packages:** Monorepo workspace packages (`packages/*`, `apps/*`) remain private/internal (`1.0.0`) and are linked via `workspace:*`.

## Building the Browser Extensions

```bash
pnpm --filter @algo/extension build
```

This outputs three ready-to-load targets:
- `apps/extension/dist/` — Chrome, Edge, Brave, and Kiwi Browser (Android)
- `apps/extension/dist-firefox/` — Firefox Desktop & Android (Gecko MV3)
- `apps/extension/dist-safari/` — iOS & macOS Safari Web Extension (convert to Xcode via `apps/extension/scripts/convert-safari-xcode.sh`)

## Where Help Is Most Valuable
1. **Platform DOM Adapters (`apps/extension/src/social-content.ts`)**: Keeping Instagram, Facebook, and TikTok selectors reliable across desktop & mobile web.
2. **Multilingual Taxonomy (`packages/taxonomy`)**: Improving genre/topic aliases across Telugu, Hindi, Tamil, Malayalam, Kannada, Korean, Spanish, Japanese, and more.
3. **Ranking Engine (`packages/preferences/src/ranking.ts`)**: Improving Hybrid + MMR diversity + UCB1 exploration scoring.
4. **Accessibility & UI (`apps/extension/public/algo-theme.css`)**: Keyboard navigation, contrast, and mobile ergonomics.

## Pull Request Guidelines
- Keep PRs focused and small.
- Run `pnpm build`, `pnpm typecheck`, and `pnpm test` before opening a PR.
- Be honest about platform capability limits: never fabricate counts, claim server-side algorithm rewrites, or hard-code secrets.
