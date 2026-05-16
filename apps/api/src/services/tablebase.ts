import { TablebaseCache } from "../models/TablebaseCache.js";
import { logger } from "../logger.js";

const ENDPOINT = "https://tablebase.lichess.ovh/standard";

export interface TablebaseResponse {
  category: string; // win | draw | loss | unknown ...
  wdl?: number;
  dtz?: number | null;
  moves?: Array<{
    uci: string;
    san: string;
    category: string;
    wdl?: number;
    dtz?: number | null;
  }>;
  [k: string]: unknown;
}

function pieceCount(fen: string): number {
  const pieces = fen.split(" ")[0] ?? "";
  return pieces.replace(/[^prnbqkPRNBQK]/g, "").length;
}

export async function lookup(fen: string): Promise<TablebaseResponse | null> {
  if (pieceCount(fen) > 7) return null;

  const cached = await TablebaseCache.findOne({ fen }).lean();
  if (cached) return cached.response as TablebaseResponse;

  try {
    const res = await fetch(`${ENDPOINT}?fen=${encodeURIComponent(fen)}`);
    if (!res.ok) {
      logger.warn({ status: res.status, fen }, "tablebase request failed");
      return null;
    }
    const data = (await res.json()) as TablebaseResponse;
    await TablebaseCache.updateOne({ fen }, { $set: { fen, response: data } }, { upsert: true });
    return data;
  } catch (err) {
    logger.warn({ err, fen }, "tablebase network error");
    return null;
  }
}
