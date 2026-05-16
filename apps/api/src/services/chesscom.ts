import { config } from "../config.js";
import { logger } from "../logger.js";

const BASE = "https://api.chess.com/pub";

interface FetchOpts {
  retries?: number;
}

async function getJson<T>(url: string, opts: FetchOpts = {}): Promise<T> {
  const retries = opts.retries ?? 3;
  let lastErr: unknown;
  for (let i = 0; i < retries; i++) {
    const res = await fetch(url, {
      headers: { "User-Agent": config.chessComUserAgent, Accept: "application/json" },
    });
    if (res.status === 404) throw new ChessComNotFoundError(url);
    if (res.status === 429) {
      const wait = 500 * Math.pow(2, i);
      logger.warn({ url, wait }, "chess.com 429, backing off");
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    if (!res.ok) {
      lastErr = new Error(`chess.com ${url} -> ${res.status}`);
      await new Promise((r) => setTimeout(r, 250));
      continue;
    }
    return (await res.json()) as T;
  }
  throw lastErr ?? new Error(`chess.com ${url} failed after retries`);
}

export class ChessComNotFoundError extends Error {
  constructor(public url: string) {
    super(`Not found: ${url}`);
  }
}

export interface ChessComProfile {
  username: string;
  avatar?: string;
  country?: string;
  joined?: number;
  followers?: number;
  status?: string;
  url?: string;
  [k: string]: unknown;
}

export interface ChessComStats {
  chess_blitz?: { last?: { rating: number } };
  chess_bullet?: { last?: { rating: number } };
  chess_rapid?: { last?: { rating: number } };
  chess_daily?: { last?: { rating: number } };
  [k: string]: unknown;
}

export interface ChessComArchive {
  archives: string[];
}

export interface ChessComGame {
  uuid: string;
  url: string;
  pgn: string;
  fen?: string;
  time_control: string;
  time_class: string;
  rated: boolean;
  rules: string;
  end_time: number;
  white: { username: string; rating: number; result: string };
  black: { username: string; rating: number; result: string };
  eco?: string;
  opening?: string;
}

export interface ChessComMonthGames {
  games: ChessComGame[];
}

export async function fetchProfile(username: string): Promise<ChessComProfile> {
  return getJson<ChessComProfile>(`${BASE}/player/${encodeURIComponent(username)}`);
}

export async function fetchStats(username: string): Promise<ChessComStats> {
  return getJson<ChessComStats>(`${BASE}/player/${encodeURIComponent(username)}/stats`);
}

export async function fetchArchives(username: string): Promise<ChessComArchive> {
  return getJson<ChessComArchive>(`${BASE}/player/${encodeURIComponent(username)}/games/archives`);
}

export async function fetchMonthGames(archiveUrl: string): Promise<ChessComMonthGames> {
  return getJson<ChessComMonthGames>(archiveUrl);
}

/**
 * Filter the archive list to the most recent N months.
 */
export function recentArchives(archives: string[], months: number): string[] {
  return archives.slice(-months);
}

export async function politeDelay(): Promise<void> {
  await new Promise((r) => setTimeout(r, 120));
}
