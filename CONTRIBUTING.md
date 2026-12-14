# Contributing to ALGO

Thank you for helping build **ALGO — Your Feed. Your Rules.**!

## Prerequisites
- Node.js 20+
- `pnpm` 9+

## Local Setup

```bash
git clone https://github.com/venu-glitch/ALGO.git
cd ALGO
pnpm install
pnpm build
pnpm typecheck
pnpm test
```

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
