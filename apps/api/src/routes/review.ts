import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { Review } from "../models/Review.js";
import { HttpError } from "../middleware/errors.js";

export const reviewRouter: Router = Router();
reviewRouter.use(requireAuth);

const SaveReviewSchema = z.object({
  gameId: z.string(),
  depth: z.number().int().min(8).max(30),
  engineVersion: z.string().default("stockfish-17-wasm"),
  accuracy: z.object({ white: z.number(), black: z.number() }),
  classifications: z.array(
    z.object({
      ply: z.number(),
      san: z.string(),
      fen: z.string(),
      evalBefore: z.number(),
      evalAfter: z.number(),
      cpLoss: z.number(),
      label: z.string(),
      isCritical: z.boolean(),
      missedWin: z
        .object({
          suggestedSan: z.string(),
          suggestedLine: z.string().optional(),
          suggestedEval: z.number(),
        })
        .optional(),
    }),
  ),
  criticalMoments: z.array(z.number()),
  durationMs: z.number().optional(),
});

reviewRouter.post("/save", async (req, res, next) => {
  try {
    const body = SaveReviewSchema.parse(req.body);
    const r = await Review.findOneAndUpdate(
      { gameId: body.gameId, depth: body.depth },
      { $set: body },
      { upsert: true, new: true },
    );
    res.json({ id: String(r._id) });
  } catch (err) {
    next(err);
  }
});

reviewRouter.get("/:gameId/:depth", async (req, res, next) => {
  try {
    const gameId = z.string().min(1).parse(req.params.gameId);
    const depth = z.coerce.number().int().min(8).max(30).parse(req.params.depth);
    const r = await Review.findOne({ gameId, depth }).lean();
    if (!r) throw new HttpError(404, "No cached review at that depth");
    res.json(r);
  } catch (err) {
    next(err);
  }
});
