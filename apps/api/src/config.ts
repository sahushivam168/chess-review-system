import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

// `.env` lives at the repo root, but workspace scripts run with cwd = apps/api,
// so the default `dotenv/config` lookup misses it. Resolve relative to this file
// instead — works the same whether the file is loaded from src/ (tsx) or dist/ (tsc).
const here = path.dirname(fileURLToPath(import.meta.url));
const repoRootEnv = path.resolve(here, "../../../.env");
dotenv.config({ path: repoRootEnv });
// Also honour a local apps/api/.env if one exists, without overriding repo root values.
dotenv.config({ path: path.resolve(here, "../.env") });

function required(key: string): string {
  const v = process.env[key];
  if (!v || v.trim() === "") {
    throw new Error(`Missing required env var: ${key}`);
  }
  return v;
}

function optional(key: string, fallback: string): string {
  const v = process.env[key];
  return v && v.trim() !== "" ? v : fallback;
}

export const config = {
  port: Number(optional("PORT", "4000")),
  nodeEnv: optional("NODE_ENV", "development"),
  mongoUri: optional("MONGO_URI", "mongodb://localhost:27017/chess_review"),
  jwtSecret: optional("JWT_SECRET", "dev-secret-change-me"),
  jwtTtl: optional("JWT_TTL", "8h"),
  cookieSecure: optional("COOKIE_SECURE", "false") === "true",
  webOrigin: optional("WEB_ORIGIN", "http://localhost:5173"),
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  geminiModel: optional("GEMINI_MODEL", "gemini-2.5-flash"),
  // Conservative default below the public free-tier RPD ceiling. Override via
  // env if you have a paid quota or Google has lifted the limits.
  geminiDailyRequestCap: Number(optional("GEMINI_DAILY_REQUEST_CAP", "200")),
  chessComUserAgent: optional(
    "CHESSCOM_USER_AGENT",
    "ChessReviewPlatform/1.0 (contact: admin@example.com)",
  ),
};

export type Config = typeof config;
