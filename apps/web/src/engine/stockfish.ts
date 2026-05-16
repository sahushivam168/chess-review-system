/**
 * Stockfish engine wrapper. Loads stockfish.js (single-threaded WASM) as a Web Worker
 * from /public/stockfish/ and speaks UCI over postMessage.
 *
 * Setup: a postinstall script copies stockfish from node_modules to apps/web/public/stockfish/
 * before `vite dev` / `vite build`. See apps/web/scripts/copy-stockfish.mjs.
 */

export interface EvalSnapshot {
  fen: string;
  depth: number;
  scoreCp: number; // white POV
  scoreMate: number | null;
  pv: string[]; // UCI moves
  multipvIndex: number; // 1 = primary line
}

export interface AnalyzeResult {
  fen: string;
  best: EvalSnapshot;
  lines: EvalSnapshot[];
  bestmove: string | null;
}

type Handler = (snap: EvalSnapshot) => void;

// Pick the SIMD multi-threaded build when the page is cross-origin isolated
// (i.e. `SharedArrayBuffer` is available, which requires COOP=same-origin and
// COEP=require-corp on the served HTML). Vite's dev/preview server already
// sets those headers, so dev gets the fast path automatically. When the
// headers aren't present (or the browser doesn't support threads at all),
// we transparently fall back to the single-threaded WASM build — same
// classifications, same depth, just slower.
function pickStockfishPath(): { path: string; threaded: boolean } {
  const threaded =
    typeof SharedArrayBuffer !== "undefined" && typeof WebAssembly !== "undefined";
  return {
    path: threaded
      ? "/stockfish/stockfish-nnue-16.js"
      : "/stockfish/stockfish-nnue-16-single.js",
    threaded,
  };
}

// Stockfish's parallel search has steeply diminishing returns past ~4 threads
// for the depths we use. Leave one core free so the rest of the browser
// (React, the chessboard, etc.) stays responsive while analysis runs.
function pickThreadCount(): number {
  const cores =
    (typeof navigator !== "undefined" && navigator.hardwareConcurrency) || 2;
  return Math.max(1, Math.min(4, cores - 1));
}

export class StockfishEngine {
  private worker: Worker | null = null;
  private ready = false;
  private queue: Array<() => void> = [];
  private currentFen: string | null = null;
  private currentSideToMove: "w" | "b" = "w";
  private snapshots: EvalSnapshot[] = [];
  private resolver: ((r: AnalyzeResult) => void) | null = null;
  private rejecter: ((e: Error) => void) | null = null;
  private snapshotHandler: Handler | null = null;
  private waiters: Array<(msg: string) => void> = [];

  async init(): Promise<void> {
    if (this.worker) return;
    const { path, threaded } = pickStockfishPath();
    this.worker = new Worker(path);
    this.worker.onmessage = (ev) => {
      const data = ev.data;
      const line = typeof data === "string" ? data : (data as { data?: string }).data ?? "";
      if (line) this.onMessage(line);
    };
    this.worker.onerror = (ev) => {
      this.rejecter?.(new Error(`Stockfish worker error: ${ev.message}`));
    };

    this.send("uci");
    await this.waitFor("uciok");

    // Multi-threaded build only: tell Stockfish how many CPU threads to use
    // and bump the transposition table from the 16 MB default to 64 MB. Both
    // options are silently ignored by the single-threaded build.
    if (threaded) {
      this.send(`setoption name Threads value ${pickThreadCount()}`);
      this.send("setoption name Hash value 64");
    }
    this.send("setoption name MultiPV value 3");

    // Send `ucinewgame` once at init instead of per-position. Adjacent plies
    // of the same game share many transpositions, so keeping the TT warm
    // across positions is a meaningful speedup. Each `analyze()` then just
    // sets the position and searches.
    this.send("ucinewgame");
    this.send("isready");
    await this.waitFor("readyok");
    this.ready = true;
  }

  /** Reset the transposition table. Call when reusing the engine for a different game. */
  newGame(): void {
    this.send("ucinewgame");
  }

  destroy(): void {
    this.worker?.terminate();
    this.worker = null;
    this.ready = false;
  }

  private send(cmd: string): void {
    this.worker?.postMessage(cmd);
  }

  private waitFor(token: string): Promise<void> {
    return new Promise((resolve) => {
      const listener = (msg: string): void => {
        if (msg.includes(token)) {
          this.removeWaiter(listener);
          resolve();
        }
      };
      this.waiters.push(listener);
    });
  }

  private removeWaiter(fn: (msg: string) => void): void {
    this.waiters = this.waiters.filter((w) => w !== fn);
  }

  private onMessage(line: string): void {
    for (const w of [...this.waiters]) w(line);
    if (line.startsWith("info ")) this.parseInfo(line);
    else if (line.startsWith("bestmove")) this.finishCurrent(line);
  }

  private parseInfo(line: string): void {
    if (!this.currentFen) return;
    const tokens = line.split(/\s+/);
    let depth = 0;
    let multipv = 1;
    let scoreCp = 0;
    let scoreMate: number | null = null;
    const pv: string[] = [];

    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t === "depth") depth = Number(tokens[++i]);
      else if (t === "multipv") multipv = Number(tokens[++i]);
      else if (t === "score") {
        const kind = tokens[++i];
        const v = Number(tokens[++i]);
        if (kind === "cp") {
          scoreCp = v;
        } else if (kind === "mate") {
          scoreMate = v;
          scoreCp = v > 0 ? 100000 - v : -100000 - v;
        }
      } else if (t === "pv") {
        for (let j = i + 1; j < tokens.length; j++) pv.push(tokens[j]!);
        break;
      }
    }

    if (pv.length === 0 || depth === 0) return;
    const sign = this.currentSideToMove === "w" ? 1 : -1;
    const snap: EvalSnapshot = {
      fen: this.currentFen,
      depth,
      scoreCp: scoreCp * sign,
      scoreMate: scoreMate === null ? null : scoreMate * sign,
      pv,
      multipvIndex: multipv,
    };
    this.snapshots.push(snap);
    if (this.snapshotHandler) this.snapshotHandler(snap);
  }

  private finishCurrent(line: string): void {
    if (!this.resolver || !this.currentFen) return;
    const bestmove = line.split(/\s+/)[1] ?? null;
    const byPv = new Map<number, EvalSnapshot>();
    for (const s of this.snapshots) {
      const cur = byPv.get(s.multipvIndex);
      if (!cur || s.depth > cur.depth) byPv.set(s.multipvIndex, s);
    }
    let lines = Array.from(byPv.values()).sort((a, b) => a.multipvIndex - b.multipvIndex);

    // Fallback for the rare case the engine emits `bestmove` without any
    // `info` line (terminal positions are handled at the analyze-game layer,
    // but other oddities — depth=0 starts, malformed FENs the engine accepts
    // but cannot search — should not abort a 40-move analysis). Synthesize a
    // zero-eval snapshot so the caller can continue.
    if (lines.length === 0) {
      const synthetic: EvalSnapshot = {
        fen: this.currentFen,
        depth: 0,
        scoreCp: 0,
        scoreMate: null,
        pv: [],
        multipvIndex: 1,
      };
      lines = [synthetic];
    }

    const best = lines[0]!;
    this.resolver({
      fen: this.currentFen,
      best,
      lines,
      bestmove: bestmove === "(none)" ? null : bestmove,
    });
    this.snapshots = [];
    this.currentFen = null;
    this.resolver = null;
    this.rejecter = null;
    this.snapshotHandler = null;
    this.runNext();
  }

  private runNext(): void {
    const next = this.queue.shift();
    if (next) next();
  }

  analyze(fen: string, depth: number, onSnapshot?: Handler): Promise<AnalyzeResult> {
    return new Promise((resolve, reject) => {
      const run = (): void => {
        if (!this.ready || !this.worker) {
          reject(new Error("Engine not ready"));
          return;
        }
        this.currentFen = fen;
        this.currentSideToMove = (fen.split(" ")[1] as "w" | "b") ?? "w";
        this.snapshots = [];
        this.resolver = resolve;
        this.rejecter = reject;
        this.snapshotHandler = onSnapshot ?? null;
        // No `ucinewgame` here — keep the TT warm across positions in the
        // same game. Adjacent plies share many transpositions, so this saves
        // significant compute. `newGame()` is exposed for callers that need
        // to reset between unrelated games.
        this.send(`position fen ${fen}`);
        this.send(`go depth ${depth}`);
      };
      if (this.currentFen) this.queue.push(run);
      else run();
    });
  }

  stop(): void {
    this.send("stop");
  }
}
