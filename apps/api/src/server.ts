import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import cors from "cors";
import pinoHttp from "pino-http";

import { config } from "./config.js";
import { logger } from "./logger.js";
import { connectDb } from "./db.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { generalLimiter } from "./middleware/rateLimit.js";

import { authRouter } from "./routes/auth.js";
import { syncRouter } from "./routes/sync.js";
import { dashboardRouter } from "./routes/dashboard.js";
import { gamesRouter } from "./routes/games.js";
import { reviewRouter } from "./routes/review.js";
import { explainRouter } from "./routes/explain.js";
import { tablebaseRouter } from "./routes/tablebase.js";

export async function buildApp(): Promise<express.Express> {
  const app = express();
  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(
    cors({
      origin: config.webOrigin,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  app.use(pinoHttp({ logger }));
  app.use(generalLimiter);

  app.get("/health", (_req, res) => res.json({ ok: true }));
  app.get("/metrics", (_req, res) =>
    res.type("text/plain").send(`# minimal metrics\nup 1\n`),
  );

  app.use("/api/auth", authRouter);
  app.use("/api/sync", syncRouter);
  app.use("/api/dashboard", dashboardRouter);
  app.use("/api/games", gamesRouter);
  app.use("/api/review", reviewRouter);
  app.use("/api/explain", explainRouter);
  app.use("/api/tablebase", tablebaseRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

async function main(): Promise<void> {
  await connectDb();
  const app = await buildApp();
  app.listen(config.port, () => {
    logger.info({ port: config.port, env: config.nodeEnv }, "api listening");
  });
}

main().catch((err) => {
  logger.error({ err }, "fatal");
  process.exit(1);
});
