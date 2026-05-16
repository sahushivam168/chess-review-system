# Chess Review System

Coach-grade Chess.com game review platform. Pulls a player's last 12 months of games, runs Stockfish 17 (WASM) analysis in the browser, classifies moves, surfaces critical moments and missed wins, integrates the Lichess endgame tablebase, and produces per-move plain-English commentary via Google Gemini Flash (free tier).

This is the implementation of `Chess_Review_PRD_v1.0.md` (v1.0).

## Layout

```
apps/
  api/           Node 20 + Express + Mongoose + Zod
  web/           React 18 + Vite + TypeScript + Tailwind + chessground
packages/
  shared/        Zod schemas & TS types shared between web and api
```

## Quick start (local dev)

Prerequisites: Node 20+, npm 10+, MongoDB 6+.

```bash
cp .env.example .env
# Edit .env — set MONGO_URI, JWT_SECRET, GEMINI_API_KEY, SEED_ADMIN_*
# (GEMINI_API_KEY is optional; without it you get a templated fallback explainer.)

npm install
npm run build -w @chess-review/shared
npm run seed:admin    # creates the default admin from env vars
npm run dev           # starts api (4000) and web (5173) in parallel
```

Open http://localhost:5173 and log in with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`.

## Adding more admins

```bash
npm run seed:admin -w @chess-review/api -- --email coach@example.com --password 'CorrectHorseBatteryStaple' --name "Coach Smith"
```

## Production deploy

- Frontend: any static host (Vercel, Netlify) — set `VITE_API_BASE_URL` to the deployed API origin.
- API: Render / Fly.io / Railway. Required env vars: `MONGO_URI`, `JWT_SECRET`, `WEB_ORIGIN`, `COOKIE_SECURE=true`. Optional: `GEMINI_API_KEY` for richer per-move commentary.
- Database: MongoDB Atlas (free tier for dev, M10+ for prod).

## Licensing

Stockfish is GPLv3. The footer of the web app links to the Stockfish source.

## Status of this build

This repo implements the MVP defined in `Chess_Review_PRD_v1.0.md`. See `MVP_STATUS.md` for the current state of each acceptance criterion.
