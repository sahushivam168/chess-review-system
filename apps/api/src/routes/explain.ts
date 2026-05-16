import { Router } from "express";
import { ExplainRequest } from "@chess-review/shared";
import { requireAuth } from "../middleware/auth.js";
import { explainLimiter } from "../middleware/rateLimit.js";
import { explain, getDailyRequestCount } from "../services/gemini.js";
import { config } from "../config.js";

export const explainRouter: Router = Router();
explainRouter.use(requireAuth);

explainRouter.post("/", explainLimiter, async (req, res, next) => {
  try {
    const body = ExplainRequest.parse(req.body);
    const out = await explain(body);
    res.json(out);
  } catch (err) {
    next(err);
  }
});

explainRouter.get("/quota", async (_req, res, next) => {
  try {
    const used = await getDailyRequestCount();
    res.json({
      cap: config.geminiDailyRequestCap,
      used,
      remaining: Math.max(0, config.geminiDailyRequestCap - used),
    });
  } catch (err) {
    next(err);
  }
});
