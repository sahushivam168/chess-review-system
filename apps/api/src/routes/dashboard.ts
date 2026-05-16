import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { ReviewSubject } from "../models/ReviewSubject.js";
import { Game } from "../models/Game.js";
import { HttpError } from "../middleware/errors.js";
import type { DashboardData } from "@chess-review/shared";

export const dashboardRouter: Router = Router();
dashboardRouter.use(requireAuth);

dashboardRouter.get("/:username", async (req, res, next) => {
  try {
    const username = String(req.params.username).toLowerCase();
    const subject = await ReviewSubject.findOne({ username }).lean();
    if (!subject) throw new HttpError(404, "Subject not synced yet");

    const games = await Game.find({ subjectUsername: username })
      .select("playedAt timeClass white black eco opening")
      .sort({ playedAt: -1 })
      .lean();

    let wins = 0, losses = 0, draws = 0;
    const byClass = new Map<string, { games: number; wins: number; losses: number; draws: number }>();
    const trends = new Map<string, Map<string, number[]>>();

    const thirtyDays = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    for (const g of games) {
      const isWhite = g.white?.username?.toLowerCase() === username;
      const me = isWhite ? g.white : g.black;
      const opp = isWhite ? g.black : g.white;
      // Same authoritative rule used everywhere else: exactly one side has
      // "win"; otherwise it's a draw. Avoids mis-bucketing on uncommon loss codes.
      const w: "win" | "loss" | "draw" =
        me?.result === "win" ? "win" : opp?.result === "win" ? "loss" : "draw";

      if (w === "win") wins++;
      else if (w === "loss") losses++;
      else draws++;

      const tc = g.timeClass ?? "unknown";
      const bc = byClass.get(tc) ?? { games: 0, wins: 0, losses: 0, draws: 0 };
      bc.games++;
      if (w === "win") bc.wins++;
      else if (w === "loss") bc.losses++;
      else bc.draws++;
      byClass.set(tc, bc);

      if (g.playedAt && g.playedAt >= thirtyDays && me?.rating) {
        const day = g.playedAt.toISOString().slice(0, 10);
        const tcMap = trends.get(tc) ?? new Map();
        const arr = tcMap.get(day) ?? [];
        arr.push(me.rating);
        tcMap.set(day, arr);
        trends.set(tc, tcMap);
      }
    }

    const ratingTrend = Array.from(trends.entries()).map(([timeClass, dayMap]) => ({
      timeClass,
      points: Array.from(dayMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, ratings]) => ({
          date,
          rating: Math.round(ratings.reduce((s, r) => s + r, 0) / ratings.length),
        })),
    }));

    const openingCounts = new Map<string, { eco: string; opening: string; count: number }>();
    for (const g of games) {
      if (!g.eco) continue;
      const key = g.eco;
      const existing = openingCounts.get(key);
      if (existing) existing.count++;
      else openingCounts.set(key, { eco: g.eco, opening: g.opening ?? g.eco, count: 1 });
    }
    const topOpenings = Array.from(openingCounts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const stats = subject.stats as Record<string, any> | undefined;
    const rating = (k: string): number | undefined => stats?.[k]?.last?.rating;

    const data: DashboardData = {
      username,
      profile: {
        username: subject.username,
        avatar: (subject.profile as any)?.avatar,
        country: (subject.profile as any)?.country,
        joined: (subject.profile as any)?.joined,
        followers: (subject.profile as any)?.followers,
        status: (subject.profile as any)?.status,
        url: (subject.profile as any)?.url,
      },
      ratings: {
        blitz: rating("chess_blitz"),
        bullet: rating("chess_bullet"),
        rapid: rating("chess_rapid"),
        daily: rating("chess_daily"),
      },
      totals: { games: games.length, wins, losses, draws },
      byTimeClass: Array.from(byClass.entries()).map(([timeClass, v]) => ({ timeClass, ...v })),
      ratingTrend,
      topOpenings,
    };
    res.json(data);
  } catch (err) {
    next(err);
  }
});
