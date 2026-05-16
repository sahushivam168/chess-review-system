import { Router } from "express";
import { z } from "zod";
import { SyncStartRequest } from "@chess-review/shared";
import { requireAuth } from "../middleware/auth.js";
import { startSyncJob } from "../services/sync.js";
import { SyncJob } from "../models/SyncJob.js";
import { HttpError } from "../middleware/errors.js";
import { fetchProfile, ChessComNotFoundError } from "../services/chesscom.js";

export const syncRouter: Router = Router();

syncRouter.use(requireAuth);

syncRouter.post("/start", async (req, res, next) => {
  try {
    const { username } = SyncStartRequest.parse(req.body);
    // Validate up-front so the UI can show "user not found" without polling.
    try {
      await fetchProfile(username);
    } catch (err) {
      if (err instanceof ChessComNotFoundError) {
        throw new HttpError(404, "Chess.com user not found");
      }
      throw err;
    }
    const adminId = req.admin!.id;
    const jobId = await startSyncJob(adminId, username);
    res.json({ jobId });
  } catch (err) {
    next(err);
  }
});

syncRouter.get("/jobs/:id", async (req, res, next) => {
  try {
    const id = z.string().min(1).parse(req.params.id);
    const job = await SyncJob.findById(id).lean();
    if (!job) throw new HttpError(404, "Sync job not found");
    res.json({
      id: String(job._id),
      username: job.username,
      status: job.status,
      monthsTotal: job.monthsTotal,
      monthsDone: job.monthsDone,
      gamesIngested: job.gamesIngested,
      error: job.error,
      startedAt: job.startedAt?.toISOString(),
      finishedAt: job.finishedAt?.toISOString(),
    });
  } catch (err) {
    next(err);
  }
});
