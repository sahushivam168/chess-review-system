import { useEffect, useMemo, useState } from "react";
import { CLASSIFICATION_COLORS, type Classification } from "@chess-review/shared";
import { api } from "../api/client";
import type { PlyAnalysis } from "../engine/analyze-game";

interface Props {
  ply: PlyAnalysis | null;
  depth: number;
  tablebase: any | null;
}

const ttsSupported =
  typeof window !== "undefined" && typeof window.speechSynthesis !== "undefined";

function speakText(text: string, onDone?: () => void): void {
  if (!ttsSupported || !text.trim()) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 1;
  u.pitch = 1;
  u.lang = "en-US";
  if (onDone) {
    u.onend = onDone;
    u.onerror = onDone;
  }
  window.speechSynthesis.speak(u);
}

function stopSpeaking(): void {
  if (!ttsSupported) return;
  window.speechSynthesis.cancel();
}

export default function ExplainPanel({ ply, depth, tablebase }: Props): JSX.Element {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<any | null>(null);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    if (!ply) {
      setData(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setData(null);
    api
      .explain({
        fen: ply.fenBefore,
        moveSan: ply.san,
        depth,
        evalBefore: ply.evalBefore,
        evalAfter: ply.evalAfter,
        classification: ply.label,
        topLines: ply.topLines.slice(0, 3),
        context: { sideToMove: ply.sideToMove, moveNumber: Math.floor((ply.ply - 1) / 2) + 1 },
      })
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [ply, depth]);

  // Stop any in-flight narration when the move/ply changes or component unmounts.
  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, [ply]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const narrationText = useMemo<string>(() => {
    if (!data) return "";
    const parts: string[] = [];
    if (data.summary) parts.push(String(data.summary));
    if (data.why) parts.push(String(data.why));
    if (data.betterMove?.reason) {
      parts.push(`Better move: ${data.betterMove.san}. ${data.betterMove.reason}`);
    }
    return parts.join(". ");
  }, [data]);

  function onToggleSpeak(): void {
    if (!ttsSupported || !narrationText) return;
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
    } else {
      setSpeaking(true);
      speakText(narrationText, () => setSpeaking(false));
    }
  }

  if (!ply) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded p-4 text-sm text-slate-400">
        Select a move to see commentary.
      </div>
    );
  }

  const labelColor = CLASSIFICATION_COLORS[ply.label as Classification];

  return (
    <div className="bg-slate-900 border border-slate-800 rounded p-4 space-y-3 text-sm">
      <div className="flex items-center justify-between">
        <div className="font-mono text-base">
          <span className="text-slate-500">
            {Math.floor((ply.ply - 1) / 2) + 1}
            {ply.sideToMove === "w" ? "." : "..."}
          </span>{" "}
          {ply.san}
        </div>
        <span
          className="text-xs px-2 py-0.5 rounded font-semibold"
          style={{ background: labelColor + "33", color: labelColor }}
        >
          {ply.label}
        </span>
      </div>
      <div className="text-xs text-slate-400 font-mono">
        {(ply.evalBefore / 100).toFixed(2)} → {(ply.evalAfter / 100).toFixed(2)} (cpLoss{" "}
        {ply.cpLoss.toFixed(0)})
      </div>

      {loading && <div className="text-slate-400">Asking the coach…</div>}
      {error && <div className="text-red-400">{error}</div>}

      {data && (
        <>
          {ttsSupported && narrationText && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onToggleSpeak}
                className="text-xs px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 inline-flex items-center gap-1.5"
                title={speaking ? "Stop narration" : "Read commentary aloud"}
              >
                {speaking ? "■ Stop" : "▶ Listen"}
              </button>
            </div>
          )}
          <div className="text-slate-100 font-medium">{data.summary}</div>
          <div className="text-slate-300">{data.why}</div>
          {data.betterMove && (
            <div className="bg-slate-800/60 rounded p-2 space-y-1">
              <div className="text-xs uppercase text-slate-500">Better move</div>
              <div className="font-mono text-accent">
                {data.betterMove.san} <span className="text-slate-400">— {data.betterMove.line}</span>
              </div>
              <div className="text-slate-300">{data.betterMove.reason}</div>
            </div>
          )}
          {data.cached && (
            <div className="text-[10px] text-slate-500 uppercase">cached</div>
          )}
        </>
      )}

      {ply.missedWin && (
        <div className="bg-yellow-900/20 border border-yellow-800/40 rounded p-2 space-y-1">
          <div className="text-xs uppercase text-yellow-400">Missed win</div>
          <div className="font-mono">
            {ply.missedWin.suggestedSan}{" "}
            <span className="text-slate-400">{ply.missedWin.suggestedLine}</span>
          </div>
          <div className="text-slate-400 text-xs">
            engine eval after: {(ply.missedWin.suggestedEval / 100).toFixed(2)}
          </div>
        </div>
      )}

      {tablebase && (
        <div className="bg-emerald-900/20 border border-emerald-800/40 rounded p-2 space-y-1">
          <div className="text-xs uppercase text-emerald-400">Tablebase ({tablebase.category})</div>
          {tablebase.moves?.slice(0, 3).map((m: any) => (
            <div key={m.uci} className="font-mono text-xs">
              {m.san}{" "}
              <span className="text-slate-400">
                {m.category}
                {typeof m.dtz === "number" ? ` · DTZ ${m.dtz}` : ""}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
