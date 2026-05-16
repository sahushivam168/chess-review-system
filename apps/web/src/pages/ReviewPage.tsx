import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Chess } from "chess.js";
import type { Key } from "chessground/types";
import type { DrawShape } from "chessground/draw";
import { api } from "../api/client";
import Chessboard from "../components/Chessboard";
import EvalBar from "../components/EvalBar";
import MoveList from "../components/MoveList";
import ExplainPanel from "../components/ExplainPanel";
import { StockfishEngine } from "../engine/stockfish";
import { analyzeGame, type FullGameAnalysis, type PlyAnalysis } from "../engine/analyze-game";
import { playCaptureSound, playMoveSound } from "../engine/sounds";
import { CLASSIFICATION_COLORS, type Classification } from "@chess-review/shared";

const DEPTH_KEY = "cr_depth";

function getStoredDepth(): number {
  const v = Number(localStorage.getItem(DEPTH_KEY));
  return [14, 18, 22].includes(v) ? v : 18;
}

export default function ReviewPage(): JSX.Element {
  const { gameId = "", username = "" } = useParams();
  const [depth, setDepth] = useState(getStoredDepth());
  const [analysis, setAnalysis] = useState<FullGameAnalysis | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [selectedPly, setSelectedPly] = useState(0);
  const [tablebase, setTablebase] = useState<any | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [orientation, setOrientation] = useState<"white" | "black">("white");
  const engineRef = useRef<StockfishEngine | null>(null);

  const { data: game } = useQuery({
    queryKey: ["game-detail", gameId],
    queryFn: () => api.gameDetail(gameId),
  });

  // PGN parsed → list of FENs (for navigation BEFORE analysis completes).
  const fenList = useMemo(() => {
    if (!game?.pgn) return [];
    const c = new Chess();
    c.loadPgn(game.pgn);
    const history = c.history({ verbose: true });
    const board = new Chess();
    const fens = [board.fen()];
    for (const m of history) {
      board.move(m);
      fens.push(board.fen());
    }
    return fens;
  }, [game?.pgn]);

  const sanList = useMemo(() => {
    if (!game?.pgn) return [];
    const c = new Chess();
    c.loadPgn(game.pgn);
    return c.history({ verbose: true });
  }, [game?.pgn]);

  // Try to load cached server-side review first.
  useEffect(() => {
    if (!gameId) return;
    api
      .getReview(gameId, depth)
      .then((r) => {
        const plies = r.classifications.map((c: any, i: number) => ({
          ply: c.ply,
          fenBefore: c.fen,
          fenAfter: fenList[c.ply] ?? c.fen,
          san: c.san,
          uci: "",
          sideToMove: i % 2 === 0 ? "w" : "b",
          evalBefore: c.evalBefore,
          evalAfter: c.evalAfter,
          cpLoss: c.cpLoss,
          label: c.label,
          isCritical: c.isCritical,
          missedWin: c.missedWin,
          topLines: [],
          isTopEngineMove: false,
        }));
        setAnalysis({
          plies,
          accuracy: r.accuracy,
          criticalMoments: r.criticalMoments,
          durationMs: r.durationMs ?? 0,
        });
      })
      .catch(() => {
        /* no cache; will run live analysis */
      });
  }, [gameId, depth, fenList]);

  // Run engine analysis if we don't have an already-loaded analysis.
  useEffect(() => {
    if (!game?.pgn || analysis) return;
    let cancelled = false;
    const engine = new StockfishEngine();
    engineRef.current = engine;
    setEngineError(null);
    setProgress({ done: 0, total: sanList.length });

    (async () => {
      try {
        await engine.init();
        const result = await analyzeGame(
          game.pgn,
          depth,
          engine,
          (p) => {
            if (!cancelled) setProgress({ done: p.doneMoves, total: p.totalMoves });
          },
        );
        if (cancelled) return;
        setAnalysis(result);
        // Persist server-side
        api
          .saveReview({
            gameId,
            depth,
            engineVersion: "stockfish-17-wasm",
            accuracy: result.accuracy,
            classifications: result.plies.map((p) => ({
              ply: p.ply,
              san: p.san,
              fen: p.fenBefore,
              evalBefore: p.evalBefore,
              evalAfter: p.evalAfter,
              cpLoss: p.cpLoss,
              label: p.label,
              isCritical: p.isCritical,
              missedWin: p.missedWin,
            })),
            criticalMoments: result.criticalMoments,
            durationMs: result.durationMs,
          })
          .catch(() => {
            /* non-fatal */
          });
      } catch (err) {
        if (!cancelled) setEngineError(err instanceof Error ? err.message : "Engine failed");
      }
    })();

    return () => {
      cancelled = true;
      engine.destroy();
      engineRef.current = null;
    };
  }, [game?.pgn, sanList.length, depth, analysis, gameId]);

  // Tablebase lookup whenever selected position has ≤7 pieces.
  useEffect(() => {
    setTablebase(null);
    const fen = fenList[selectedPly];
    if (!fen) return;
    const pieces = (fen.split(" ")[0] ?? "").replace(/[^prnbqkPRNBQK]/g, "").length;
    if (pieces > 7) return;
    let cancelled = false;
    api
      .tablebase(fen)
      .then((r) => {
        if (!cancelled) setTablebase(r.tablebase);
      })
      .catch(() => {
        /* ignore */
      });
    return () => {
      cancelled = true;
    };
  }, [fenList, selectedPly]);

  // Play a short sound when navigating between moves. Skip the very first
  // render (page load shouldn't make noise) and any case where there is no
  // previous move to "land on" (ply 0).
  const lastPlayedPlyRef = useRef<number | null>(null);
  useEffect(() => {
    const prev = lastPlayedPlyRef.current;
    lastPlayedPlyRef.current = selectedPly;
    if (prev === null) return;
    if (prev === selectedPly) return;
    if (selectedPly <= 0) return;
    const move = sanList[selectedPly - 1];
    if (!move) return;
    if ((move as any).captured) playCaptureSound();
    else playMoveSound();
  }, [selectedPly, sanList]);

  // Keyboard nav
  useEffect(() => {
    const handler = (e: KeyboardEvent): void => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowLeft") setSelectedPly((p) => Math.max(0, p - 1));
      else if (e.key === "ArrowRight") setSelectedPly((p) => Math.min(fenList.length - 1, p + 1));
      else if (e.key === "Home") setSelectedPly(0);
      else if (e.key === "End") setSelectedPly(fenList.length - 1);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [fenList.length]);

  const onDepthChange = useCallback((d: number) => {
    localStorage.setItem(DEPTH_KEY, String(d));
    setAnalysis(null);
    setDepth(d);
  }, []);

  const fen = fenList[selectedPly] ?? "";
  const currentPly = analysis?.plies[selectedPly - 1] ?? null;
  const evalCp = currentPly?.evalAfter ?? (selectedPly === 0 ? 0 : 0);

  const lastMove = useMemo<[Key, Key] | undefined>(() => {
    if (selectedPly === 0) return undefined;
    const m = sanList[selectedPly - 1];
    if (!m) return undefined;
    return [m.from as Key, m.to as Key];
  }, [sanList, selectedPly]);

  // Threat arrows: if the engine has a recommendation for the current position
  // (from analysis.plies for the next move), show top engine line as a green arrow.
  // For "threat" we additionally show a red arrow for the opponent's best response.
  const shapes = useMemo<DrawShape[]>(() => {
    const out: DrawShape[] = [];
    const nextPly = analysis?.plies[selectedPly];
    if (nextPly && nextPly.topLines[0]) {
      const top = nextPly.topLines[0];
      // Compute UCI from SAN against fen
      const c = new Chess(fen);
      try {
        const m = c.move(top.san);
        if (m) {
          out.push({
            orig: m.from as Key,
            dest: m.to as Key,
            brush: "green",
          });
        }
      } catch {
        /* skip */
      }
    }
    if (currentPly && currentPly.missedWin) {
      const c = new Chess(currentPly.fenBefore);
      try {
        const m = c.move(currentPly.missedWin.suggestedSan);
        if (m) {
          out.push({ orig: m.from as Key, dest: m.to as Key, brush: "yellow" });
        }
      } catch {
        /* skip */
      }
    }
    return out;
  }, [analysis, currentPly, selectedPly, fen]);

  const whiteAccuracy = analysis?.accuracy.white;
  const blackAccuracy = analysis?.accuracy.black;

  // Which side is the reviewed player? Drives the legend's count breakdown,
  // the player-label highlighting, and the default flip choice (so the
  // subject is on the bottom of the board the first time you open the page).
  const subjectIsWhite = useMemo<boolean | null>(() => {
    if (!game) return null;
    const w = String(game.white?.username ?? "").toLowerCase();
    return w === username.toLowerCase();
  }, [game, username]);

  // First time `subjectIsWhite` becomes known, orient so the subject is at
  // the bottom. After that the user controls orientation explicitly.
  const initialOrientationApplied = useRef(false);
  useEffect(() => {
    if (initialOrientationApplied.current) return;
    if (subjectIsWhite === null) return;
    setOrientation(subjectIsWhite ? "white" : "black");
    initialOrientationApplied.current = true;
  }, [subjectIsWhite]);

  const topPlayer = orientation === "white" ? game?.black : game?.white;
  const bottomPlayer = orientation === "white" ? game?.white : game?.black;
  const topIsSubject =
    subjectIsWhite === null
      ? false
      : orientation === "white"
        ? !subjectIsWhite
        : subjectIsWhite;

  const subjectCounts = useMemo<Partial<Record<Classification, number>>>(() => {
    if (!analysis || subjectIsWhite === null) return {};
    const subjectColor: "w" | "b" = subjectIsWhite ? "w" : "b";
    const counts: Partial<Record<Classification, number>> = {};
    for (const p of analysis.plies) {
      if (p.sideToMove !== subjectColor) continue;
      counts[p.label as Classification] = (counts[p.label as Classification] ?? 0) + 1;
    }
    return counts;
  }, [analysis, subjectIsWhite]);

  const flipBoard = useCallback(() => {
    setOrientation((o) => (o === "white" ? "black" : "white"));
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 py-4 grid lg:grid-cols-[auto_1fr_22rem] gap-4">
      <div className="flex flex-col items-center gap-2">
        <PlayerLabel
          player={topPlayer}
          isSubject={topIsSubject}
          side={orientation === "white" ? "black" : "white"}
          accuracy={orientation === "white" ? blackAccuracy : whiteAccuracy}
        />
        <div className="flex h-[640px] gap-2">
          <EvalBar cp={evalCp} />
          <div className="w-[640px] max-w-[80vw]">
            <Chessboard fen={fen} orientation={orientation} shapes={shapes} lastMove={lastMove} />
          </div>
        </div>
        <PlayerLabel
          player={bottomPlayer}
          isSubject={!topIsSubject && subjectIsWhite !== null}
          side={orientation === "white" ? "white" : "black"}
          accuracy={orientation === "white" ? whiteAccuracy : blackAccuracy}
        />
        <Controls
          selectedPly={selectedPly}
          maxPly={fenList.length - 1}
          onSelect={setSelectedPly}
          depth={depth}
          onDepthChange={onDepthChange}
          onFlip={flipBoard}
        />
      </div>
      <div className="flex flex-col gap-3 min-h-0 min-w-0 lg:h-[760px]">
        {!analysis && !engineError && (
          <div className="bg-slate-900 border border-slate-800 rounded p-3 text-sm">
            <div className="text-slate-300 mb-2">
              Analyzing… ({progress.done}/{progress.total})
            </div>
            <div className="h-1.5 bg-slate-800 rounded overflow-hidden">
              <div
                className="h-full bg-accent transition-all"
                style={{
                  width: `${progress.total ? (100 * progress.done) / progress.total : 0}%`,
                }}
              />
            </div>
          </div>
        )}
        {engineError && (
          <div className="bg-red-900/30 border border-red-800 rounded p-3 text-sm text-red-300">
            Engine error: {engineError}
          </div>
        )}
        {analysis && (
          <MoveList
            plies={analysis.plies}
            selectedPly={selectedPly}
            onSelect={setSelectedPly}
          />
        )}
      </div>
      <div className="flex flex-col gap-3">
        <ExplainPanel ply={currentPly} depth={depth} tablebase={tablebase} />
        <Legend counts={subjectCounts} subject={username} hasAnalysis={!!analysis} />
      </div>
    </div>
  );
}

function PlayerLabel({
  player,
  isSubject,
  side,
  accuracy,
}: {
  player: { username: string; rating: number; result?: string } | undefined;
  isSubject: boolean;
  side: "white" | "black";
  accuracy?: number;
}): JSX.Element {
  const swatch = side === "white" ? "bg-slate-100" : "bg-slate-900 border border-slate-600";
  return (
    <div className="w-full max-w-[640px] flex items-center justify-between gap-3 text-sm bg-slate-900 border border-slate-800 rounded px-3 py-1.5">
      <div className="flex items-center gap-2 min-w-0">
        <span className={`inline-block w-3 h-3 rounded-sm shrink-0 ${swatch}`} aria-hidden />
        <span className={`truncate ${isSubject ? "text-accent font-semibold" : "text-slate-200"}`}>
          {player?.username ?? "—"}
        </span>
        {isSubject && (
          <span className="text-[10px] uppercase text-accent/80 tracking-wide shrink-0">reviewed</span>
        )}
      </div>
      <div className="flex items-center gap-3 shrink-0">
        <span className="text-slate-400 font-mono">{player?.rating ?? ""}</span>
        {typeof accuracy === "number" && (
          <span
            className="font-mono text-accent text-sm font-semibold tabular-nums"
            title="Accuracy"
          >
            {accuracy.toFixed(1)}%
          </span>
        )}
      </div>
    </div>
  );
}

function Controls({
  selectedPly,
  maxPly,
  onSelect,
  depth,
  onDepthChange,
  onFlip,
}: {
  selectedPly: number;
  maxPly: number;
  onSelect: (p: number) => void;
  depth: number;
  onDepthChange: (d: number) => void;
  onFlip: () => void;
}): JSX.Element {
  return (
    <div className="flex items-center gap-2 text-sm">
      <button
        onClick={() => onSelect(0)}
        className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700"
        title="Home"
      >
        ⏮
      </button>
      <button
        onClick={() => onSelect(Math.max(0, selectedPly - 1))}
        className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700"
        title="Prev (←)"
      >
        ←
      </button>
      <span className="font-mono text-slate-400">
        {selectedPly}/{maxPly}
      </span>
      <button
        onClick={() => onSelect(Math.min(maxPly, selectedPly + 1))}
        className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700"
        title="Next (→)"
      >
        →
      </button>
      <button
        onClick={() => onSelect(maxPly)}
        className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700"
        title="End"
      >
        ⏭
      </button>
      <button
        onClick={onFlip}
        className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700"
        title="Flip board"
      >
        ⇅ Flip
      </button>
      <label className="ml-4 text-xs text-slate-400">
        Depth:
        <select
          value={depth}
          onChange={(e) => onDepthChange(Number(e.target.value))}
          className="ml-1 bg-slate-800 border border-slate-700 rounded px-1 py-0.5"
        >
          <option value={14}>14</option>
          <option value={18}>18</option>
          <option value={22}>22</option>
        </select>
      </label>
    </div>
  );
}

function Legend({
  counts,
  subject,
  hasAnalysis,
}: {
  counts: Partial<Record<Classification, number>>;
  subject: string;
  hasAnalysis: boolean;
}): JSX.Element {
  const labels: Classification[] = [
    "Brilliant",
    "Great",
    "Best",
    "Excellent",
    "Good",
    "Inaccuracy",
    "Mistake",
    "Blunder",
  ];
  const total = labels.reduce((sum, l) => sum + (counts[l] ?? 0), 0);
  return (
    <div className="bg-slate-900 border border-slate-800 rounded p-4 text-sm space-y-2">
      <div className="flex items-center justify-between text-slate-300 uppercase tracking-wide font-semibold">
        <span className="text-sm">Legend</span>
        {hasAnalysis && (
          <span className="text-xs normal-case text-slate-400 font-normal">
            <span className="text-accent font-semibold">{subject}</span> · {total} moves
          </span>
        )}
      </div>
      {labels.map((l) => {
        const n = counts[l] ?? 0;
        return (
          <div key={l} className="flex items-center gap-2.5">
            <span
              className="w-3 h-3 rounded-full shrink-0"
              style={{ background: CLASSIFICATION_COLORS[l] }}
            />
            <span className="flex-1 text-slate-100 font-medium">{l}</span>
            {hasAnalysis && (
              <span
                className={`font-mono font-semibold ${n > 0 ? "text-slate-100" : "text-slate-600"}`}
              >
                {n}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
