# ALGO — Universal Content Preference & Control Platform

**Your Feed. Your Rules.**

ALGO is a universal content preference and control platform combining one deterministic preference engine with two day-one consumption modes:
- **Mode A — In-Place Browser Filtering (`apps/extension`)**: Chrome/Edge Manifest V3 extension that runs `@algo/preferences` locally (< 50 ms) on YouTube desktop with offline cached rules.
- **Mode B — ALGO Discovery Feed (`apps/web`)**: Standalone responsive React/Vite Web PWA that renders weighted content mixes (e.g. 40% Comedy, 25% Travel, 20% Music, 15% Motivation) on any mobile or desktop browser via official YouTube Data API v3 (with a built-in curated catalog fallback).

## Monorepo Structure

```
algo/
├── apps/
│   ├── api/              # NestJS REST + SSE backend (auth, profiles, sync, expiry, discovery, classifier)
│   ├── web/              # React + Vite + Tailwind Web PWA & ALGO Discovery Feed
│   └── extension/        # Chrome / Edge Manifest V3 extension + YouTube browser adapter
├── packages/
│   ├── shared/           # Shared TypeScript domain types
│   ├── taxonomy/         # Versioned 13-category data-driven taxonomy & aliases
│   ├── validation/       # Shared Zod validation schemas
│   ├── preferences/      # Pure deterministic 7-rank precedence engine + weighted slot allocator
│   └── api-client/       # Typed REST + SSE client
├── infrastructure/       # Docker Compose (Postgres + Redis)
└── documentation/        # ALGO Master PRD v2.0
```

## Quick Start

```bash
pnpm install
pnpm build
pnpm test

# Terminal 1: Start API (http://localhost:4000)
pnpm dev:api

# Terminal 2: Start Web PWA (http://localhost:5173)
pnpm dev:web

# Build Chrome/Edge Extension (load apps/extension/dist unpacked in chrome://extensions)
pnpm build:extension
```

See `.env.example` for optional `DATABASE_URL` (PostgreSQL), `YOUTUBE_API_KEY` (live YouTube Data API v3), and `GEMINI_API_KEY`.

## Capability Boundary

ALGO always stores, syncs, and activates preferences, renders weighted mixes in **ALGO Discovery**, and filters supported browser feeds where permitted. It does **not** rewrite internal ranking algorithms inside third-party native mobile apps; the UI reports exact adapter capability statuses (`filtering_active`, `partially_supported`, `unsupported`).
