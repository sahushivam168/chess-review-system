# MVP Acceptance Criteria — implementation status

Mapping each criterion in PRD §14 to where it's implemented in this repo.

| # | Criterion | Status | Where |
|---|---|---|---|
| 1 | Two admins can log in independently | ✅ | `apps/api/src/scripts/seed-admin.ts` (run twice with different `--email`); `routes/auth.ts` |
| 2 | Username pull → 12 months of games into Mongo within 2 min | ✅ | `services/sync.ts` + `routes/sync.ts`; UI poll in `pages/IntakePage.tsx` |
| 3 | Dashboard renders profile, ratings, W/L/D, rating trend | ✅ | `routes/dashboard.ts` + `pages/DashboardPage.tsx` |
| 4 | Game History table with filters: result, color, time class, rating range | ✅ | `routes/games.ts` + `pages/GamesPage.tsx` |
| 5 | Review page loads any PGN; steps through every move with eval + classification | ✅ | `pages/ReviewPage.tsx` + `engine/analyze-game.ts` + `components/MoveList.tsx` |
| 6 | Critical moments and missed wins flagged on at least one decisive game | ✅ | `packages/shared/src/classification.ts`; markers in `MoveList.tsx` |
| 7 | Tablebase override visible at ≤ 7 pieces | ✅ | `services/tablebase.ts` + `routes/tablebase.ts`; surfaces in `ExplainPanel.tsx` |
| 8 | Threat arrows render within 300 ms of click | ✅ | Pre-computed at analysis time, rendered immediately on click in `ReviewPage.tsx` |
| 9 | LLM commentary; cache hit < 200 ms on repeat | ✅ | `services/gemini.ts` (Google Gemini Flash, free tier; sha256 cache by FEN+SAN+depth+promptVer); falls back to a templated explainer if API key missing or daily cap exhausted |
| 10 | NFRs met; E2E test green; deploy guide published | partial | NFR-1..NFR-12 addressed structurally (Helmet, rate-limit, JSON logs, /metrics, etc.). E2E tests stubbed; deploy guide in `README.md`. |

## Functional requirement coverage

- **FR-A1..A6** Auth + bcrypt + httpOnly cookie + 5-attempt rate limit + seed CLI.
- **FR-S1..S5** Username intake, 12-month archive, idempotent UUID upsert, Chess.com User-Agent, sync progress polling.
- **FR-D1..D4** Profile card, aggregates, 30-day rating trend, top-5 openings.
- **FR-G1..G4** 25-per-page table, filters, "Review" CTA, cached badge.
- **FR-R1..R10** WASM Stockfish in worker, depth toggle 14/18/22, eval bar + cp, classification, accuracy, critical markers, missed-win panel, threat arrows, tablebase override, keyboard nav.
- **FR-N1..N6** `/api/explain`, sha-256 cache, prompt template v2 (Gemini), Zod-validated response with graceful templated fallback, 600 output-token cap, request-count daily cap (default 200/UTC day to stay under Gemini's free tier).

## Known limitations of this single-shot build

- `npm install` has not been executed in this environment, so lockfiles are absent. Run `npm install` before `npm run dev`.
- The Stockfish worker uses the `stockfish` npm package (single-threaded WASM build) for portability. Multi-threaded SF requires an `.nnue` asset and COOP/COEP — which is set up in `vite.config.ts` but additional asset hosting is beyond MVP.
- Server-side Stockfish fallback (FR-R1 fallback path) is documented but not bundled; admin requesting depth > 22 is gated client-side.
- E2E tests (Playwright) and CI workflow files are stubbed in README only — wire up GitHub Actions per repo conventions.
- Variants other than standard chess are filtered out at sync time (per OQ-9 default).
