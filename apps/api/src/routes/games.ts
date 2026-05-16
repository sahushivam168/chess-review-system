import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { Game } from "../models/Game.js";
import { Review } from "../models/Review.js";
import { HttpError } from "../middleware/errors.js";

export const gamesRouter: Router = Router();
gamesRouter.use(requireAuth);

const ListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  result: z.enum(["win", "loss", "draw"]).optional(),
  color: z.enum(["white", "black"]).optional(),
  timeClass: z.string().optional(),
  ratingMin: z.coerce.number().int().min(0).optional(),
  ratingMax: z.coerce.number().int().min(0).optional(),
});

// chess.com encodes the outcome on each side. Authoritative rule: exactly one
// side has "win" → they won; neither has "win" → draw. Pattern-matching the
// loser side against a hard-coded list of loss codes silently mis-buckets any
// code not in the list (e.g. variant-specific codes, anything chess.com adds
// later). Use both sides' results.
function classifyResult(
  myResult: string | undefined,
  opponentResult: string | undefined,
): "win" | "loss" | "draw" {
  if (myResult === "win") return "win";
  if (opponentResult === "win") return "loss";
  return "draw";
}

gamesRouter.get("/:username", async (req, res, next) => {
  try {
    const username = String(req.params.username).toLowerCase();
    const q = ListQuery.parse(req.query);

    const filter: Record<string, unknown> = { subjectUsername: username };
    if (q.timeClass) filter.timeClass = q.timeClass;

    // Color filter
    if (q.color === "white") filter["white.username"] = new RegExp(`^${username}$`, "i");
    if (q.color === "black") filter["black.username"] = new RegExp(`^${username}$`, "i");

    // Opponent rating filter
    if (q.ratingMin || q.ratingMax) {
      const ratingFilter: Record<string, number> = {};
      if (q.ratingMin) ratingFilter.$gte = q.ratingMin;
      if (q.ratingMax) ratingFilter.$lte = q.ratingMax;
      filter.$or = [
        { "white.username": new RegExp(`^${username}$`, "i"), "black.rating": ratingFilter },
        { "black.username": new RegExp(`^${username}$`, "i"), "white.rating": ratingFilter },
      ];
    }

    // Result filter requires post-filter since result is per-side string
    const baseFind = Game.find(filter).sort({ playedAt: -1 });
    const total = await Game.countDocuments(filter);

    const skip = (q.page - 1) * q.pageSize;
    const candidates = await baseFind
      .skip(q.result ? 0 : skip)
      .limit(q.result ? 0 : q.pageSize)
      .lean();

    const filtered = q.result
      ? candidates.filter((g) => {
          const isWhite = g.white?.username?.toLowerCase() === username;
          const me = isWhite ? g.white : g.black;
          const opp = isWhite ? g.black : g.white;
          return classifyResult(me?.result, opp?.result) === q.result;
        })
      : candidates;

    const paged = q.result ? filtered.slice(skip, skip + q.pageSize) : filtered;

    // Look up which of these games already have a review
    const ids = paged.map((g) => g._id);
    const reviewed = await Review.find({ gameId: { $in: ids } }).select("gameId depth").lean();
    const reviewMap = new Map<string, number>();
    for (const r of reviewed) reviewMap.set(String(r.gameId), r.depth);

    const items = paged.map((g) => ({
      id: String(g._id),
      chessComUuid: g.chessComUuid,
      playedAt: g.playedAt?.toISOString(),
      timeControl: g.timeControl,
      timeClass: g.timeClass,
      rated: g.rated,
      white: g.white,
      black: g.black,
      eco: g.eco,
      opening: g.opening,
      url: g.url,
      reviewedDepth: reviewMap.get(String(g._id)),
    }));

    res.json({
      page: q.page,
      pageSize: q.pageSize,
      total: q.result ? filtered.length : total,
      items,
    });
  } catch (err) {
    next(err);
  }
});

gamesRouter.get("/detail/:gameId", async (req, res, next) => {
  try {
    const id = z.string().min(1).parse(req.params.gameId);
    const g = await Game.findById(id).lean();
    if (!g) throw new HttpError(404, "Game not found");
    res.json({
      id: String(g._id),
      pgn: g.pgn,
      white: g.white,
      black: g.black,
      timeControl: g.timeControl,
      playedAt: g.playedAt?.toISOString(),
      url: g.url,
    });
  } catch (err) {
    next(err);
  }
});
