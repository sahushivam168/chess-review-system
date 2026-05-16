# SETUP — Chess.com Game Review & Improvement Platform

Everything you need to install, configure, run, and operate this application.

This is the single source of truth for operating the system. The PRD lives in `Chess_Review_PRD_v1.0.md`; the implementation status of each MVP acceptance criterion lives in `MVP_STATUS.md`.

---

## 1. What you are running

A MERN-style monorepo:

```
chess-review-system/
├── apps/
│   ├── api/          Express + Mongoose + Zod (Node 20)
│   └── web/          React 18 + Vite + Tailwind + chessground
├── packages/
│   └── shared/       Zod schemas + types shared between web and api
├── package.json      npm workspaces root
└── .env.example      copy to .env before first run
```

| Component   | Port  | Purpose                                                                  |
|-------------|-------|--------------------------------------------------------------------------|
| `web`       | 5173  | React UI                                                                 |
| `api`       | 4000  | REST API; talks to Mongo, Chess.com, Lichess Tablebase, Google Gemini    |
| `mongo`     | 27017 | All persistent data (admins, games, reviews, explanations cache, etc.)   |

The Stockfish engine runs **in the browser** as a Web Worker. The API never spawns Stockfish itself.

---

## 2. Prerequisites

Install once:

| Tool      | Version | Notes                                                       |
|-----------|---------|-------------------------------------------------------------|
| Node.js   | ≥ 20    | https://nodejs.org — `node --version` to verify             |
| npm       | ≥ 10    | Bundled with Node 20                                        |
| MongoDB   | ≥ 6     | Local install OR Atlas cloud                                |
| Git       | any     | Only needed if you cloned from a remote                     |

Optional but recommended:

| Tool         | Why                                                            |
|--------------|----------------------------------------------------------------|
| MongoDB Compass | GUI to inspect collections during development               |

### Browser support

Latest 2 versions of Chrome, Edge, Firefox, Safari. Stockfish ships as a single-threaded WASM build that works in every modern browser without any cross-origin headers; if you want SIMD multi-threading, see §9.4.

---

## 3. First-time install (5 minutes)

From `D:\My Work\chess-review-system`:

```powershell
# 1. Install everything (api + web + shared) via npm workspaces
npm install

# 2. Configure environment
copy .env.example .env
# Open .env and fill in the values described in §4.

# 3. Build the shared package once so api/web can import its compiled output
npm run build -w @chess-review/shared

# 4. Create your first admin in MongoDB
npm run seed:admin
# (Reads SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD / SEED_ADMIN_NAME from .env)

# 5. Start API + Web together
npm run dev
```

Then open **http://localhost:5173** and sign in with the seeded admin's email + password.

> **PowerShell note** — if `npm run dev` fails on first execution with a script-execution policy error, run PowerShell as Administrator once and execute:
> `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`

---

## 4. Environment variables (`.env`)

Copy `.env.example` to `.env` and edit. Every variable, what it does, and its default:

### API server

| Variable        | Required | Default                                       | Notes                                                                         |
|-----------------|----------|-----------------------------------------------|-------------------------------------------------------------------------------|
| `PORT`          | no       | `4000`                                        | API listening port                                                            |
| `NODE_ENV`      | no       | `development`                                 | `production` enables stricter logging                                         |
| `MONGO_URI`     | yes\*    | `mongodb://localhost:27017/chess_review`      | \*Required in prod. The default works for local Mongo.                        |
| `JWT_SECRET`    | yes\*    | `dev-secret-change-me`                        | **MUST** be a long random string in production                                |
| `JWT_TTL`       | no       | `8h`                                          | Session length. Accepts `8h`, `24h`, `7d`, etc.                               |
| `COOKIE_SECURE` | no       | `false`                                       | Set to `true` in production (requires HTTPS)                                  |
| `WEB_ORIGIN`    | no       | `http://localhost:5173`                       | Used for CORS. In prod set to your frontend URL.                              |

### Google Gemini (per-move natural-language commentary)

| Variable                    | Required | Default              | Notes                                                                                                                  |
|-----------------------------|----------|----------------------|------------------------------------------------------------------------------------------------------------------------|
| `GEMINI_API_KEY`            | optional | empty                | Free-tier key from https://aistudio.google.com/apikey (no credit card). If empty, falls back to a templated explainer. |
| `GEMINI_MODEL`              | no       | `gemini-2.5-flash`   | Any current Gemini Flash model. Flash is recommended — Pro burns the free quota much faster.                           |
| `GEMINI_DAILY_REQUEST_CAP`  | no       | `200`                | Hard cap on requests per UTC day across all admins. Conservative default below the public free-tier RPD ceiling.       |

> The Gemini key is **server-side only**. The browser never sees it.

### Chess.com etiquette

| Variable               | Required | Default                                                      | Notes                                                            |
|------------------------|----------|--------------------------------------------------------------|------------------------------------------------------------------|
| `CHESSCOM_USER_AGENT`  | no       | `ChessReviewPlatform/1.0 (contact: admin@example.com)`       | Chess.com asks for a descriptive UA; replace the contact email   |

### Seed admin

| Variable               | Required | Default                       | Notes                                |
|------------------------|----------|-------------------------------|--------------------------------------|
| `SEED_ADMIN_EMAIL`     | yes\*    | `admin@example.com`           | \*Required by `npm run seed:admin`   |
| `SEED_ADMIN_PASSWORD`  | yes\*    | `ChangeMe!Password123`        | **Must be ≥ 12 chars**               |
| `SEED_ADMIN_NAME`      | no       | `Default Admin`               | Display name in the header           |

### Web (frontend)

| Variable             | Required | Default                  | Notes                                 |
|----------------------|----------|--------------------------|---------------------------------------|
| `VITE_API_BASE_URL`  | no       | `http://localhost:4000`  | The API origin the browser calls     |

---

## 5. Day-to-day operations

### Start dev servers (API + web together)

```powershell
npm run dev
```

### Start them independently (two terminals)

```powershell
npm run dev -w @chess-review/api
npm run dev -w @chess-review/web
```

### Add another admin

```powershell
npm run seed:admin -w @chess-review/api -- --email coach@example.com --password 'CorrectHorseBatteryStaple' --name "Coach Smith"
```

The script is idempotent: re-running with the same email updates `displayName` and `isActive` but does **not** rotate the password (use the script's `--password` and delete the existing record, or insert a CLI command yourself, if you need to rotate).

### Build for production

```powershell
npm run build           # builds shared, api, web
npm run start -w @chess-review/api      # runs the compiled API from dist/
```

For the web, `apps/web/dist` is a static bundle — host on Vercel / Netlify / Render Static, or any S3 + CloudFront.

### Type-check everything

```powershell
npm run typecheck
```

### Run unit tests

```powershell
npm test
```

(Currently a placeholder per workspace; wire up additional tests as needed.)

---

## 6. Using the application end-to-end

1. **Login** at `/login` with seeded admin credentials.
2. **Username intake** (`/portal`): enter a Chess.com username (e.g. `hikaru`). The progress bar shows months fetched out of the last 12.
3. **Dashboard** (`/portal/<username>/dashboard`): profile card, ratings, W/L/D, last-30-day trend, top 5 openings.
4. **Game History** (`/portal/<username>/games`): paginated table; filter by result, color, time class, opponent rating.
5. **Review** (`/portal/<username>/review/<gameId>`): board on the left, eval bar, move list with classification dots, explanation panel on the right. The first time you review a game, Stockfish runs in your browser and the result is persisted server-side. Subsequent loads of the same game at the same depth are instant.
   - **Step controls:** ← / → / Home / End / clickable move list
   - **Depth toggle:** 14 (fast) / 18 (default) / 22 (slow)
   - **Threat / engine arrows:** green = engine top line, yellow = missed-win recommendation
   - **Tablebase:** automatically appears when ≤ 7 pieces remain
   - **Gemini commentary:** per-move; cached by `SHA256(FEN + SAN + depth)` so repeated clicks are free

---

## 7. API surface (for ops and debugging)

All routes (except `/health` and `/metrics`) require the `cr_session` cookie obtained from `/api/auth/login`.

| Method | Path                                  | Purpose                                          |
|--------|---------------------------------------|--------------------------------------------------|
| POST   | `/api/auth/login`                     | `{ email, password }` → sets httpOnly cookie     |
| POST   | `/api/auth/logout`                    | Clears cookie                                    |
| GET    | `/api/auth/me`                        | Current admin                                    |
| POST   | `/api/sync/start`                     | `{ username }` → starts a sync job; returns `jobId` |
| GET    | `/api/sync/jobs/:id`                  | Sync job status (poll every 1 s)                 |
| GET    | `/api/dashboard/:username`            | Dashboard data                                   |
| GET    | `/api/games/:username?...`            | Games list with filters + pagination             |
| GET    | `/api/games/detail/:gameId`           | Full PGN for one game                            |
| POST   | `/api/review/save`                    | Persist analyzed plies                           |
| GET    | `/api/review/:gameId/:depth`          | Cached review (404 if absent)                    |
| POST   | `/api/explain`                        | Per-move NL commentary (Gemini or fallback)      |
| GET    | `/api/explain/quota`                  | Current daily Gemini request count / cap         |
| GET    | `/api/tablebase?fen=...`              | Lichess tablebase passthrough (cached)           |
| GET    | `/health`                             | `{ ok: true }` — for health probes               |
| GET    | `/metrics`                            | Plain-text minimal metrics                       |

---

## 8. Data model and how to inspect it

MongoDB collections (database `chess_review` by default):

| Collection         | What's in it                                                    |
|--------------------|-----------------------------------------------------------------|
| `admins`           | One per admin: `email`, `passwordHash`, `displayName`, `isActive` |
| `reviewsubjects`   | One per Chess.com username, with profile + stats snapshot       |
| `games`            | One per Chess.com game. Indexed by `chessComUuid`, `(subjectUsername, playedAt)` |
| `reviews`          | Engine pass output; one per `(gameId, depth)` pair              |
| `explanations`     | Gemini responses; key = sha256(fen + san + depth + promptVer)   |
| `tablebasecaches`  | Lichess tablebase responses keyed by FEN                        |
| `syncjobs`         | Background archive-pull progress                                |
| `auditlogs`        | Reserved (extend as needed)                                     |

Quick inspection:

```powershell
mongosh "$env:MONGO_URI"
> use chess_review
> db.admins.find()
> db.games.countDocuments()
> db.reviews.find({}, { gameId: 1, depth: 1, "accuracy.white": 1 }).limit(5)
```

To wipe a single subject and let a fresh sync re-pull:

```js
db.games.deleteMany({ subjectUsername: "hikaru" })
db.reviewsubjects.deleteOne({ username: "hikaru" })
```

---

## 9. Stockfish in the browser

### 9.1 What ships

`apps/web/public/stockfish/` contains the WASM Stockfish 16 build (single, simd, no-simd, no-Worker variants). They are committed to the repo and also re-copied from `node_modules/stockfish/src` by `apps/web/scripts/copy-stockfish.mjs` on `predev` / `prebuild` so the public dir always matches the installed npm version.

### 9.2 Which build the app uses (auto-detected)

`apps/web/src/engine/stockfish.ts` chooses the build at runtime:

- If the page is **cross-origin isolated** (i.e. `SharedArrayBuffer` is available — requires `COOP=same-origin` and `COEP=require-corp` on the served HTML), it loads the **SIMD multi-threaded build** `/stockfish/stockfish-nnue-16.js` and uses up to `min(4, cores-1)` CPU threads with a 64 MB transposition table.
- Otherwise it transparently falls back to **`/stockfish/stockfish-nnue-16-single.js`**, the single-threaded build that works without any cross-origin headers.

Vite's dev and preview servers already set the right headers (see `vite.config.ts`), so dev gets the threaded path automatically — typically **3–4× faster** than the single-threaded build, with identical move classifications and accuracy scores.

### 9.3 In production: keep the threaded build active

To preserve the threaded speed-up when deployed:

- Serve the web app with these response headers on the HTML (and on the worker scripts under `/stockfish/`):
  - `Cross-Origin-Opener-Policy: same-origin`
  - `Cross-Origin-Embedder-Policy: require-corp`
- On Vercel: add a `vercel.json` `headers` block. On Netlify: a `_headers` file. On Render Static / Cloudflare Pages: their respective headers config.
- If those headers are not set, the runtime detector silently falls back to the single-threaded build — the app still works, just slower.

### 9.4 Performance optimisations baked in

- **TT persistence across plies.** `ucinewgame` is sent once at engine init, not per position. Adjacent plies of the same game share many transpositions, so keeping the TT warm gives a noticeable speedup.
- **Threads = `min(4, cores-1)`.** Capped at 4 because Stockfish's parallel search has steeply diminishing returns past that, and one core is left free so the UI stays responsive while a 40-move game is analysed in the background.
- **Hash = 64 MB.** Up from the WASM default of 16 MB; gives more cache hits across ~80 positions.

### 9.5 GPLv3 attribution

Stockfish is GPLv3. The web footer links to https://stockfishchess.org. If you redistribute a modified Stockfish, you must publish your fork's source.

---

## 10. Google Gemini integration (per-move commentary)

The natural-language commentary panel on the Review page is the only LLM-backed feature in the system. Every other feature (Stockfish analysis, classifications, accuracy, missed wins, threat arrows, tablebase, chess.com sync, dashboard, history) works without any LLM key.

### What you get

When the admin clicks a move on the Review page, the API sends FEN + move + eval before/after + top engine lines + classification to Gemini and gets back a JSON object with:

- `summary` — one-sentence headline
- `why` — 2–4 sentence prose explanation
- `betterMove` (optional) — alternative SAN, short PV, and the reason it would have been better

Without an API key the panel still appears, but it shows a deterministic templated message based on the eval delta and classification, and never produces a `betterMove`.

### Why Gemini (and not Claude / OpenAI)

- **Free tier with no credit card.** Get a key at https://aistudio.google.com/apikey, paste it into `.env`, restart the API. Quality on this task is comparable to Claude Sonnet.
- **Strict JSON output.** The service uses `responseMimeType: "application/json"`, so the response is reliable and schema-validated.
- **Same security shape.** Server-only key; the browser never sees it.

### Operational details

- **Implementation file:** `apps/api/src/services/gemini.ts`.
- **SDK:** `@google/genai` (Google's official unified TypeScript SDK).
- **Cache key:** `sha256(FEN + " " + moveSAN + " " + depth + "|" + promptVersion)`. Cached responses do not consume the daily request quota.
- **Daily cap:** `GEMINI_DAILY_REQUEST_CAP` (request count, UTC day). Exceeding it transparently switches to the templated fallback. Cached responses are free and don't count.
- **Token cap:** 600 output tokens per call. Input is bounded by the prompt template.
- **Prompt version:** bumping `PROMPT_VERSION` in `apps/api/src/services/gemini.ts` invalidates the cache namespace — useful when you change the system prompt or want to discard old responses.
- **Free-tier limits change.** Google adjusts Gemini Flash RPM/TPM/RPD periodically. Check https://ai.google.dev/pricing for the current ceiling and raise `GEMINI_DAILY_REQUEST_CAP` if your quota allows.

### Monitoring usage

```http
GET /api/explain/quota
→ { "cap": 200, "used": 14, "remaining": 186 }
```

---

## 11. Troubleshooting

| Symptom                                                                              | Likely cause + fix                                                                                                       |
|--------------------------------------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------|
| `npm install` fails on Windows with native build errors (bcrypt, etc.)              | The repo uses pure-JS `bcryptjs` — no native build needed. If something else fails, ensure Node ≥ 20 and try again.       |
| `npm run dev` says `Missing required env var`                                       | Copy `.env.example` to `.env`. Required for prod: `JWT_SECRET`, `MONGO_URI`. Required for `seed:admin`: `SEED_ADMIN_*`.   |
| API logs `mongo connected` but the web shows "Login failed"                         | No admin in DB yet. Run `npm run seed:admin`.                                                                            |
| Sync starts then fails with `Chess.com user not found`                              | The username does not exist on chess.com (case-insensitive but spelling matters). Verify via `https://chess.com/member/<username>`. |
| Sync hangs at 0/12                                                                   | Chess.com 429 rate limit — the API auto-backs off and retries. Wait, or try again. Make sure `CHESSCOM_USER_AGENT` is descriptive. |
| Review page shows "Engine error: …"                                                 | Stockfish failed to load. Open DevTools → Network and confirm `/stockfish/stockfish-nnue-16.js` (threaded build) **or** `/stockfish/stockfish-nnue-16-single.js` (fallback) returns 200. If both 404, run `node apps/web/scripts/copy-stockfish.mjs` manually. |
| Stockfish loads but eval bar stays at 0                                              | Worker is quietly dead. Check the browser console for a `RuntimeError`. The WASM build needs a same-origin script source — make sure you are not opening the file via `file://`. |
| Gemini commentary always says "templated" / cpLoss-only text                         | Either `GEMINI_API_KEY` is empty, or the daily request cap is exhausted, or the API call failed. Hit `GET /api/explain/quota` to confirm.            |
| `Cookie not set` after login in production                                          | You forgot `COOKIE_SECURE=true` and HTTPS, **or** `WEB_ORIGIN` doesn't match the frontend's origin (CORS rejects credentialed cross-site without it). |
| Tablebase never appears                                                              | Only triggered when ≤ 7 pieces are on the board. Networking errors fail silently — check API logs.                       |
| `chessground` board renders blank                                                    | Check that `chessground/assets/*.css` is being imported — it is in `apps/web/src/styles.css`. If you customized vite, keep the imports.            |
| Tests fail with `--experimental-strip-types`                                         | Node ≥ 20.6 is required for that flag; the script is opt-in. Skip if you don't use it.                                   |

### Reset everything locally

```powershell
mongosh "$env:MONGO_URI" --eval "db.dropDatabase()"   # wipe Mongo
Remove-Item -Recurse node_modules
Remove-Item package-lock.json
npm install
npm run build -w @chess-review/shared
npm run seed:admin
npm run dev
```

---

## 12. Production checklist

Before exposing this to the public internet:

- [ ] Generate a real `JWT_SECRET` (e.g. `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`).
- [ ] Set `NODE_ENV=production`, `COOKIE_SECURE=true`.
- [ ] Set `WEB_ORIGIN` to your real frontend URL (e.g. `https://chess.example.com`).
- [ ] Set `MONGO_URI` to a managed cluster (Atlas M10+ or self-managed with auth).
- [ ] Provide `GEMINI_API_KEY` from https://aistudio.google.com/apikey; set `GEMINI_DAILY_REQUEST_CAP` to a value safely below your free-tier quota.
- [ ] Replace `CHESSCOM_USER_AGENT`'s placeholder email with a real contact.
- [ ] Replace the seeded `admin@example.com` with a real admin email and rotate the password.
- [ ] Put the API behind HTTPS (Render / Fly / Railway / your reverse proxy).
- [ ] Confirm the web bundle is served with COOP/COEP **only** if you switched to the SIMD Stockfish build (§9.4); otherwise the default headers are fine.
- [ ] Set up uptime monitoring on `GET /health`.
- [ ] Schedule daily `mongodump` of `admins`, `reviewsubjects`, `games`, `reviews`, `explanations`.

---

## 13. File map (where to look when something needs changing)

| Goal                                          | File                                                          |
|-----------------------------------------------|---------------------------------------------------------------|
| Change move-classification thresholds         | `packages/shared/src/classification.ts`                       |
| Edit Gemini system prompt                     | `apps/api/src/services/gemini.ts` (`SYSTEM_PROMPT`)           |
| Bump prompt version (invalidates cache)       | `PROMPT_VERSION` in same file                                 |
| Change rate limits                            | `apps/api/src/middleware/rateLimit.ts`                        |
| Adjust Chess.com archive depth                | `TWELVE` constant in `apps/api/src/services/sync.ts`          |
| Force a specific Stockfish build              | `pickStockfishPath()` in `apps/web/src/engine/stockfish.ts`   |
| Tune thread count / hash size                 | `pickThreadCount()` and `init()` in same file                 |
| Change accent color / theme                   | `apps/web/tailwind.config.js`                                 |
| Add a new API route                           | Add a router under `apps/api/src/routes/`, mount in `server.ts` |
| Add a new page                                | Add under `apps/web/src/pages/`, register in `App.tsx`        |

---

## 14. Quick reference card

```powershell
# Install
npm install

# Configure
copy .env.example .env       # then edit

# Build shared types
npm run build -w @chess-review/shared

# First admin
npm run seed:admin

# Run everything (dev)
npm run dev

# Production build
npm run build

# Add another admin
npm run seed:admin -w @chess-review/api -- --email new@x.com --password 'TwelveOrMoreChars' --name "Name"

# Inspect Mongo
mongosh "$env:MONGO_URI"
```

Open `http://localhost:5173` and go.
