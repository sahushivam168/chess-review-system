/**
 * Move classification heuristic. Centipawn-loss + win-percentage delta.
 *
 * Win-percentage from centipawns: 50 + 50 * (2 / (1 + e^(-0.00368208 * cp)) - 1)
 * (Lichess accuracy formula.)
 */

export type Classification =
  | "Brilliant"
  | "Great"
  | "Best"
  | "Excellent"
  | "Good"
  | "Inaccuracy"
  | "Mistake"
  | "Blunder";

export const CLASSIFICATION_COLORS: Record<Classification, string> = {
  Brilliant: "#1abc9c",
  Great: "#3498db",
  Best: "#2ecc71",
  Excellent: "#27ae60",
  Good: "#95a5a6",
  Inaccuracy: "#f1c40f",
  Mistake: "#e67e22",
  Blunder: "#e74c3c",
};

export function cpToWinPct(cp: number): number {
  const clamped = Math.max(-1500, Math.min(1500, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

/**
 * Classify a move from the perspective of the side that just moved.
 * `evalBefore`/`evalAfter` are in centipawns from White's POV. `sideToMove` is
 * the side that PLAYED the move (so before the move, it was their turn).
 *
 * cpLoss is the swing against the moving side.
 */
export interface ClassifyInput {
  evalBefore: number;
  evalAfter: number;
  sideToMove: "w" | "b";
  /** Was the played move identical to the engine's #1 choice? */
  isTopEngineMove?: boolean;
  /** Was the played move the only non-losing move? Used for "Great". */
  isOnlyMove?: boolean;
  /** Was a piece sacrifice played that turns out to be best? Used for "Brilliant". */
  isSacrificeAndBest?: boolean;
}

export function classifyMove(input: ClassifyInput): { label: Classification; cpLoss: number } {
  const sign = input.sideToMove === "w" ? 1 : -1;
  const winBefore = cpToWinPct(input.evalBefore * sign);
  const winAfter = cpToWinPct(input.evalAfter * sign);
  const winLoss = Math.max(0, winBefore - winAfter);
  const cpLoss = Math.max(0, (input.evalBefore - input.evalAfter) * sign);

  if (input.isSacrificeAndBest && winLoss < 5) return { label: "Brilliant", cpLoss };
  if (input.isOnlyMove && winLoss < 5) return { label: "Great", cpLoss };
  if (input.isTopEngineMove && winLoss < 2) return { label: "Best", cpLoss };
  if (winLoss < 2) return { label: "Excellent", cpLoss };
  if (winLoss < 5) return { label: "Good", cpLoss };
  if (winLoss < 10) return { label: "Inaccuracy", cpLoss };
  if (winLoss < 20) return { label: "Mistake", cpLoss };
  return { label: "Blunder", cpLoss };
}

/**
 * Per-side accuracy 0–100 using Lichess-style formula:
 *   acc(move) = 103.1668 * exp(-0.04354 * winLoss) - 3.1669
 * Then average across moves played by that side, clamped to [0, 100].
 */
export function moveAccuracy(winLoss: number): number {
  const a = 103.1668 * Math.exp(-0.04354 * winLoss) - 3.1669;
  return Math.max(0, Math.min(100, a));
}

export function isCriticalDelta(evalBefore: number, evalAfter: number): boolean {
  const wb = cpToWinPct(evalBefore);
  const wa = cpToWinPct(evalAfter);
  return Math.abs(wb - wa) >= 10;
}

export function isMissedWin(evalBefore: number, evalAfter: number, sideToMove: "w" | "b"): boolean {
  const sign = sideToMove === "w" ? 1 : -1;
  return evalBefore * sign >= 200 && evalAfter * sign < 50;
}
