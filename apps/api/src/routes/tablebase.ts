import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { lookup } from "../services/tablebase.js";

export const tablebaseRouter: Router = Router();
tablebaseRouter.use(requireAuth);

tablebaseRouter.get("/", async (req, res, next) => {
  try {
    const fen = z.string().min(8).parse(req.query.fen);
    const data = await lookup(fen);
    res.json({ tablebase: data });
  } catch (err) {
    next(err);
  }
});
