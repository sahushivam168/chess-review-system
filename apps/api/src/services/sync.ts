import { Game } from "../models/Game.js";
import { ReviewSubject } from "../models/ReviewSubject.js";
import { SyncJob } from "../models/SyncJob.js";
import { logger } from "../logger.js";
import {
  fetchArchives,
  fetchMonthGames,
  fetchProfile,
  fetchStats,
  politeDelay,
  recentArchives,
  ChessComNotFoundError,
} from "./chesscom.js";

const TWELVE = 12;

export async function startSyncJob(adminId: string, username: string): Promise<string> {
  const job = await SyncJob.create({
    adminId,
    username: username.toLowerCase(),
    status: "pending",
    monthsTotal: 0,
    monthsDone: 0,
    gamesIngested: 0,
  });
  // fire and forget
  runSyncJob(String(job._id)).catch((err) => {
    logger.error({ err, jobId: String(job._id) }, "sync job failed");
  });
  return String(job._id);
}

async function runSyncJob(jobId: string): Promise<void> {
  const job = await SyncJob.findById(jobId);
  if (!job) return;
  job.status = "running";
  await job.save();

  try {
    const username = job.username;
    const [profile, stats, archives] = await Promise.all([
      fetchProfile(username),
      fetchStats(username),
      fetchArchives(username),
    ]);

    await ReviewSubject.findOneAndUpdate(
      { username },
      { username, profile, stats, lastSyncedAt: new Date() },
      { upsert: true, new: true },
    );

    const months = recentArchives(archives.archives, TWELVE);
    job.monthsTotal = months.length;
    await job.save();

    let ingested = 0;
    const fetchedKeys: string[] = [];
    for (const url of months) {
      try {
        const data = await fetchMonthGames(url);
        const monthKey = url.split("/").slice(-2).join("/"); // YYYY/MM
        for (const g of data.games) {
          if (g.rules && g.rules !== "chess") continue; // skip variants per OQ-9 default
          const playedAt = new Date(g.end_time * 1000);
          const update = {
            chessComUuid: g.uuid,
            subjectUsername: username,
            playedAt,
            timeControl: g.time_control,
            timeClass: g.time_class,
            rated: g.rated,
            rules: g.rules,
            white: g.white,
            black: g.black,
            eco: g.eco,
            opening: g.opening,
            pgn: g.pgn,
            fen: g.fen,
            url: g.url,
          };
          await Game.updateOne(
            { chessComUuid: g.uuid },
            { $set: update },
            { upsert: true },
          );
          ingested++;
        }
        fetchedKeys.push(monthKey);
        job.monthsDone = (job.monthsDone ?? 0) + 1;
        job.gamesIngested = ingested;
        await job.save();
        await politeDelay();
      } catch (err) {
        if (err instanceof ChessComNotFoundError) {
          job.monthsDone = (job.monthsDone ?? 0) + 1;
          await job.save();
          continue;
        }
        throw err;
      }
    }

    await ReviewSubject.findOneAndUpdate(
      { username },
      { $addToSet: { archivesFetched: { $each: fetchedKeys } }, lastSyncedAt: new Date() },
    );

    job.status = "completed";
    job.finishedAt = new Date();
    await job.save();
  } catch (err) {
    job.status = "failed";
    job.error = err instanceof Error ? err.message : String(err);
    job.finishedAt = new Date();
    await job.save();
  }
}
