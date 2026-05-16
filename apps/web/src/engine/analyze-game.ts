import { Chess } from "chess.js";
import {
  cpToWinPct,
  classifyMove,
  isCriticalDelta,
  isMissedWin,
  moveAccuracy,
  type Classification,
} from "@chess-review/shared";
import { StockfishEngine } from "./stockfish";

export interface PlyAnalysis {
  ply: number; // 1-indexed
  fenBefore: string;
  fenAfter: string;
  san: string;
  uci: string;
  sideToMove: "w" | "b";
  evalBefore: number; // cp from white POV
  evalAfter: number;
  cpLoss: number;
  label: Classification;
  isCritical: boolean;
  missedWin?: { suggestedSan: string; suggestedLine: string; suggestedEval: number };
  topLines: Array<{ san: string; cp: number; line: string }>;
  isTopEngineMove: boolean;
}

export interface FullGameAnalysis {
  plies: PlyAnalysis[];
  accuracy: { white: number; black: number };
  criticalMoments: number[];
  durationMs: number;
}

interface ProgressInfo {
  doneMoves: number;
  totalMoves: number;
}

interface EvalEntry {
  cp: number;
  bestMoveUci: string | null;
  lines: Array<{ san: string; cp: number; line: string }>;
}

/**
 * Terminal positions (checkmate, stalemate, insufficient material, threefold,
 * 50-move) have no legal moves or are drawn by rule. Stockfish, when asked to
 * search such a position, returns `bestmove (none)` with no `info` line — which
 * the engine wrapper has nothing to convert into an EvalSnapshot. Compute the
 * eval deterministically here instead. Score is white-POV centipawns; mate
 * sentinel is ±100000 to match the engine wrapper's encoding.
 */
function terminalEval(fen: string): EvalEntry | null {
  const c = new Chess(fen);
  if (!c.isGameOver()) return null;
  if (c.isCheckmate()) {
    // turn() returns the side to move — i.e. the side that has just been mated.
    const mated = c.turn();
    return { cp: mated === "w" ? -100000 : 100000, bestMoveUci: null, lines: [] };
  }
  // stalemate / insufficient material / threefold / 50-move ⇒ draw
  return { cp: 0, bestMoveUci: null, lines: [] };
}

function uciToSan(fen: string, uci: string | undefined): string | null {
  if (!uci) return null;
  const c = new Chess(fen);
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const promo = uci.length > 4 ? uci.slice(4) : undefined;
  try {
    const m = c.move({ from, to, promotion: promo as any });
    return m?.san ?? null;
  } catch {
    return null;
  }
}

function lineToSan(fen: string, uciLine: string[]): string {
  const c = new Chess(fen);
  const sans: string[] = [];
  for (const uci of uciLine.slice(0, 6)) {
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promo = uci.length > 4 ? uci.slice(4) : undefined;
    try {
      const m = c.move({ from, to, promotion: promo as any });
      if (!m) break;
      sans.push(m.san);
    } catch {
      break;
    }
  }
  return sans.join(" ");
}

export async function analyzeGame(
  pgn: string,
  depth: number,
  engine: StockfishEngine,
  onProgress?: (p: ProgressInfo) => void,
  onPly?: (ply: PlyAnalysis) => void,
): Promise<FullGameAnalysis> {
  const start = performance.now();
  const c = new Chess();
  c.loadPgn(pgn);
  const history = c.history({ verbose: true });

  // Step through moves to collect FENs before/after each.
  const board = new Chess();
  const fenSequence: string[] = [board.fen()];
  for (const m of history) {
    board.move(m);
    fenSequence.push(board.fen());
  }

  // Analyze every position (incl. final) once. We need eval at i and i+1.
  const evals: EvalEntry[] = [];

  for (let i = 0; i < fenSequence.length; i++) {
    const fen = fenSequence[i]!;
    const terminal = terminalEval(fen);
    if (terminal) {
      evals.push(terminal);
    } else {
      const result = await engine.analyze(fen, depth);
      const lines = result.lines.map((l) => ({
        san: uciToSan(fen, l.pv[0]) ?? "",
        cp: l.scoreCp,
        line: lineToSan(fen, l.pv),
      }));
      evals.push({
        cp: result.best.scoreCp,
        bestMoveUci: result.bestmove,
        lines,
      });
    }
    onProgress?.({ doneMoves: i, totalMoves: fenSequence.length - 1 });
  }

  const plies: PlyAnalysis[] = [];
  const winLossWhite: number[] = [];
  const winLossBlack: number[] = [];
  const criticalMoments: number[] = [];

  for (let i = 0; i < history.length; i++) {
    const m = history[i]!;
    const fenBefore = fenSequence[i]!;
    const fenAfter = fenSequence[i + 1]!;
    const sideToMove = m.color as "w" | "b";
    const evalBefore = evals[i]!.cp;
    const evalAfter = evals[i + 1]!.cp;
    const bestUci = evals[i]!.bestMoveUci;
    const playedUci = `${m.from}${m.to}${m.promotion ?? ""}`;
    const isTopEngineMove = bestUci === playedUci;

    const { label, cpLoss } = classifyMove({
      evalBefore,
      evalAfter,
      sideToMove,
      isTopEngineMove,
    });

    const sign = sideToMove === "w" ? 1 : -1;
    const winLoss = Math.max(
      0,
      cpToWinPct(evalBefore * sign) - cpToWinPct(evalAfter * sign),
    );
    if (sideToMove === "w") winLossWhite.push(winLoss);
    else winLossBlack.push(winLoss);

    const critical = isCriticalDelta(evalBefore, evalAfter);
    if (critical) criticalMoments.push(i + 1);

    let missedWin: PlyAnalysis["missedWin"];
    if (isMissedWin(evalBefore, evalAfter, sideToMove)) {
      const top = evals[i]!.lines[0];
      if (top) {
        missedWin = {
          suggestedSan: top.san,
          suggestedLine: top.line,
          suggestedEval: top.cp,
        };
      }
    }

    const ply: PlyAnalysis = {
      ply: i + 1,
      fenBefore,
      fenAfter,
      san: m.san,
      uci: playedUci,
      sideToMove,
      evalBefore,
      evalAfter,
      cpLoss,
      label,
      isCritical: critical,
      missedWin,
      topLines: evals[i]!.lines,
      isTopEngineMove,
    };
    plies.push(ply);
    onPly?.(ply);
  }

  const accuracy = {
    white: avg(winLossWhite.map(moveAccuracy)),
    black: avg(winLossBlack.map(moveAccuracy)),
  };

  return {
    plies,
    accuracy,
    criticalMoments,
    durationMs: performance.now() - start,
  };
}

function avg(xs: number[]): number {
  if (xs.length === 0) return 0;
  return xs.reduce((s, x) => s + x, 0) / xs.length;
}
