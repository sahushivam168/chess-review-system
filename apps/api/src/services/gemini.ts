import { GoogleGenAI } from "@google/genai";
import crypto from "node:crypto";
import { config } from "../config.js";
import { logger } from "../logger.js";
import { Explanation } from "../models/Explanation.js";
import type { ExplainRequest, ExplainResponse } from "@chess-review/shared";

// Bumped from v1 (Anthropic-era) so any cached entries produced by the old
// Claude pipeline are not silently returned by the new pipeline. Bump again
// any time the prompt template or output schema meaningfully changes.
export const PROMPT_VERSION = "v2";

const SYSTEM_PROMPT = `You are a chess coach explaining a single move to a sub-2000-rated student.
Be specific and actionable. Reference squares and pieces by name. Avoid jargon when possible;
when you must use a term, define it briefly.

You will receive: the FEN before the move, the move played in SAN, evaluations before and after
in centipawns from White's POV, the engine's classification of the move, and the engine's top
candidate lines.

Respond with a JSON object only, matching this schema:
{
  "summary": string,    // one short sentence; the headline insight
  "why": string,        // 2-4 sentences explaining the move's effect
  "betterMove": {       // optional; only if the move was sub-optimal
    "san": string,
    "line": string,     // a short principal variation in SAN
    "reason": string    // why this would have been better
  }
}
No markdown, no preamble, no commentary outside the JSON.`;

function userPrompt(req: ExplainRequest): string {
  const lines = (req.topLines ?? [])
    .map((l, i) => `  ${i + 1}. ${l.san} (${(l.cp / 100).toFixed(2)})${l.line ? ` — ${l.line}` : ""}`)
    .join("\n");
  return `Position FEN: ${req.fen}
Side to move: ${req.context.sideToMove === "w" ? "White" : "Black"} (move ${req.context.moveNumber})
Move played: ${req.moveSan}
Eval before: ${(req.evalBefore / 100).toFixed(2)} (cp ${req.evalBefore})
Eval after:  ${(req.evalAfter / 100).toFixed(2)} (cp ${req.evalAfter})
Classification: ${req.classification}
Top engine lines:
${lines || "  (none provided)"}

Explain this move to the student.`;
}

export function cacheKey(req: ExplainRequest): string {
  const raw = `${req.fen}|${req.moveSan}|${req.depth}|${PROMPT_VERSION}`;
  return crypto.createHash("sha256").update(raw).digest("hex");
}

let client: GoogleGenAI | null = null;
function getClient(): GoogleGenAI | null {
  if (!config.geminiApiKey) return null;
  if (!client) client = new GoogleGenAI({ apiKey: config.geminiApiKey });
  return client;
}

function startOfUtcDay(): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

/**
 * Gemini's free tier is metered in requests per UTC day, not in dollars, so
 * the cap and the accounting both switch to a request count. Cached responses
 * (served without calling the API) do not count against the cap.
 */
export async function getDailyRequestCount(): Promise<number> {
  const since = startOfUtcDay();
  return Explanation.countDocuments({
    createdAt: { $gte: since },
    promptVersion: PROMPT_VERSION,
  });
}

function fallbackExplanation(
  req: ExplainRequest,
): Pick<ExplainResponse, "summary" | "why" | "betterMove"> {
  const delta = req.evalAfter - req.evalBefore;
  const direction = req.context.sideToMove === "w" ? delta : -delta;
  const dx = (Math.abs(direction) / 100).toFixed(2);
  let summary: string;
  if (direction > 50) summary = `${req.moveSan} improves the position by about ${dx} pawns.`;
  else if (direction < -50) summary = `${req.moveSan} worsens the position by about ${dx} pawns.`;
  else summary = `${req.moveSan} keeps the position roughly level.`;
  const why = `The engine classifies this move as ${req.classification}. Eval moved from ${(req.evalBefore / 100).toFixed(2)} to ${(req.evalAfter / 100).toFixed(2)} (centipawns from White's POV).`;
  return { summary, why };
}

export async function explain(req: ExplainRequest): Promise<ExplainResponse> {
  const key = cacheKey(req);
  const cached = await Explanation.findOne({ cacheKey: key }).lean();
  if (cached?.response?.summary && cached.response.why) {
    const bm = cached.response.betterMove;
    return {
      summary: cached.response.summary,
      why: cached.response.why,
      betterMove:
        bm && bm.san && bm.line && bm.reason
          ? { san: bm.san, line: bm.line, reason: bm.reason }
          : undefined,
      cached: true,
    };
  }

  const used = await getDailyRequestCount();
  const remainingRequests = Math.max(0, config.geminiDailyRequestCap - used);
  const c = getClient();
  if (!c || remainingRequests <= 0) {
    const fb = fallbackExplanation(req);
    return { ...fb, cached: false, remainingDailyRequests: remainingRequests };
  }

  try {
    const response = await c.models.generateContent({
      model: config.geminiModel,
      contents: userPrompt(req),
      config: {
        systemInstruction: SYSTEM_PROMPT,
        responseMimeType: "application/json",
        maxOutputTokens: 600,
        temperature: 0.4,
      },
    });

    const text = response.text ?? "";
    const parsed = parseJsonResponse(text);
    if (!parsed) {
      logger.warn({ text }, "gemini returned non-JSON; using fallback");
      const fb = fallbackExplanation(req);
      return { ...fb, cached: false, remainingDailyRequests: remainingRequests };
    }

    const usage = response.usageMetadata;

    await Explanation.create({
      cacheKey: key,
      fen: req.fen,
      moveSan: req.moveSan,
      depth: req.depth,
      promptVersion: PROMPT_VERSION,
      response: parsed,
      model: config.geminiModel,
      tokensIn: usage?.promptTokenCount ?? 0,
      tokensOut: usage?.candidatesTokenCount ?? 0,
      // Gemini Flash is free up to the per-day request cap; paid pricing only
      // matters above the free tier and is not modelled here.
      usdCost: 0,
    });

    return {
      summary: parsed.summary,
      why: parsed.why,
      betterMove: parsed.betterMove,
      cached: false,
      remainingDailyRequests: Math.max(0, remainingRequests - 1),
    };
  } catch (err) {
    logger.error({ err }, "gemini call failed; using fallback");
    const fb = fallbackExplanation(req);
    return { ...fb, cached: false };
  }
}

interface ParsedExplanation {
  summary: string;
  why: string;
  betterMove?: { san: string; line: string; reason: string };
}

function parseJsonResponse(text: string): ParsedExplanation | null {
  // Tolerate stray code-fences even though we ask for raw JSON.
  const cleaned = text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();
  try {
    const obj = JSON.parse(cleaned) as Partial<ParsedExplanation>;
    if (typeof obj.summary === "string" && typeof obj.why === "string") {
      return {
        summary: obj.summary,
        why: obj.why,
        betterMove:
          obj.betterMove && obj.betterMove.san && obj.betterMove.line && obj.betterMove.reason
            ? obj.betterMove
            : undefined,
      };
    }
  } catch {
    /* fall through */
  }
  return null;
}
