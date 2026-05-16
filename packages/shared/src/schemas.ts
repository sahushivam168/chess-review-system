import { z } from "zod";

export const LoginRequest = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
export type LoginRequest = z.infer<typeof LoginRequest>;

export const AdminPublic = z.object({
  id: z.string(),
  email: z.string().email(),
  displayName: z.string(),
});
export type AdminPublic = z.infer<typeof AdminPublic>;

export const SyncStartRequest = z.object({
  username: z.string().min(2).max(50),
});

export const SyncJobStatus = z.enum(["pending", "running", "completed", "failed"]);
export type SyncJobStatus = z.infer<typeof SyncJobStatus>;

export const SyncJobPublic = z.object({
  id: z.string(),
  username: z.string(),
  status: SyncJobStatus,
  monthsTotal: z.number(),
  monthsDone: z.number(),
  gamesIngested: z.number(),
  error: z.string().optional(),
  startedAt: z.string(),
  finishedAt: z.string().optional(),
});
export type SyncJobPublic = z.infer<typeof SyncJobPublic>;

export const ChessComProfile = z.object({
  username: z.string(),
  avatar: z.string().optional(),
  country: z.string().optional(),
  joined: z.number().optional(),
  followers: z.number().optional(),
  status: z.string().optional(),
  url: z.string().optional(),
}).passthrough();

export const DashboardData = z.object({
  username: z.string(),
  profile: ChessComProfile,
  ratings: z.object({
    blitz: z.number().optional(),
    bullet: z.number().optional(),
    rapid: z.number().optional(),
    daily: z.number().optional(),
  }),
  totals: z.object({
    games: z.number(),
    wins: z.number(),
    losses: z.number(),
    draws: z.number(),
  }),
  byTimeClass: z.array(z.object({
    timeClass: z.string(),
    games: z.number(),
    wins: z.number(),
    losses: z.number(),
    draws: z.number(),
  })),
  ratingTrend: z.array(z.object({
    timeClass: z.string(),
    points: z.array(z.object({ date: z.string(), rating: z.number() })),
  })),
  topOpenings: z.array(z.object({ eco: z.string(), opening: z.string(), count: z.number() })),
});
export type DashboardData = z.infer<typeof DashboardData>;

export const GameSummary = z.object({
  id: z.string(),
  chessComUuid: z.string(),
  playedAt: z.string(),
  timeControl: z.string(),
  timeClass: z.string(),
  rated: z.boolean(),
  white: z.object({ username: z.string(), rating: z.number(), result: z.string() }),
  black: z.object({ username: z.string(), rating: z.number(), result: z.string() }),
  eco: z.string().optional(),
  opening: z.string().optional(),
  url: z.string().optional(),
  reviewedDepth: z.number().optional(),
});
export type GameSummary = z.infer<typeof GameSummary>;

export const GameListResponse = z.object({
  page: z.number(),
  pageSize: z.number(),
  total: z.number(),
  items: z.array(GameSummary),
});
export type GameListResponse = z.infer<typeof GameListResponse>;

export const ExplainRequest = z.object({
  fen: z.string().min(8),
  moveSan: z.string().min(1).max(10),
  depth: z.number().int().min(8).max(30),
  evalBefore: z.number(),
  evalAfter: z.number(),
  classification: z.string(),
  topLines: z.array(z.object({
    san: z.string(),
    cp: z.number(),
    line: z.string().optional(),
  })).max(3).optional(),
  context: z.object({
    sideToMove: z.enum(["w", "b"]),
    moveNumber: z.number().int().nonnegative(),
  }),
});
export type ExplainRequest = z.infer<typeof ExplainRequest>;

export const ExplainResponse = z.object({
  summary: z.string(),
  why: z.string(),
  betterMove: z.object({
    san: z.string(),
    line: z.string(),
    reason: z.string(),
  }).optional(),
  cached: z.boolean(),
  // Number of LLM requests remaining today (UTC) under the free-tier cap.
  // Gemini's free tier is metered in requests-per-day, not USD.
  remainingDailyRequests: z.number().optional(),
});
export type ExplainResponse = z.infer<typeof ExplainResponse>;

export const GameDetail = z.object({
  id: z.string(),
  pgn: z.string(),
  white: GameSummary.shape.white,
  black: GameSummary.shape.black,
  timeControl: z.string(),
  playedAt: z.string(),
  url: z.string().optional(),
});
export type GameDetail = z.infer<typeof GameDetail>;
