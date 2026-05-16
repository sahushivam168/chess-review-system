import clsx from "clsx";
import { CLASSIFICATION_COLORS, type Classification } from "@chess-review/shared";
import type { PlyAnalysis } from "../engine/analyze-game";

interface Props {
  plies: PlyAnalysis[];
  selectedPly: number;
  onSelect: (ply: number) => void;
}

export default function MoveList({ plies, selectedPly, onSelect }: Props): JSX.Element {
  // group plies by move number (white + black)
  const rows: Array<{ moveNum: number; white?: PlyAnalysis; black?: PlyAnalysis }> = [];
  for (const p of plies) {
    const moveNum = Math.floor((p.ply - 1) / 2) + 1;
    let row = rows[rows.length - 1];
    if (!row || row.moveNum !== moveNum) {
      row = { moveNum };
      rows.push(row);
    }
    if (p.sideToMove === "w") row.white = p;
    else row.black = p;
  }

  return (
    <div className="bg-slate-900 border border-slate-800 rounded flex flex-col flex-1 min-h-0 min-w-0 overflow-hidden">
      <div className="p-2 text-xs uppercase text-slate-500 border-b border-slate-800 flex items-center justify-between shrink-0">
        <span>Moves</span>
        <button
          onClick={() => onSelect(0)}
          className={clsx(
            "text-xs px-1.5 py-0.5 rounded",
            selectedPly === 0 ? "bg-accent text-slate-900" : "text-slate-400 hover:text-slate-200",
          )}
        >
          start
        </button>
      </div>
      <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden text-sm font-mono">
        {rows.map((row) => (
          <div
            key={row.moveNum}
            className="grid grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)] gap-1 items-center border-b border-slate-800/50 px-2 py-1"
          >
            <span className="text-slate-500 text-xs">{row.moveNum}.</span>
            <PlyCell p={row.white} selectedPly={selectedPly} onSelect={onSelect} />
            <PlyCell p={row.black} selectedPly={selectedPly} onSelect={onSelect} />
          </div>
        ))}
      </div>
    </div>
  );
}

function PlyCell({
  p,
  selectedPly,
  onSelect,
}: {
  p: PlyAnalysis | undefined;
  selectedPly: number;
  onSelect: (ply: number) => void;
}): JSX.Element {
  if (!p) return <span />;
  const color = CLASSIFICATION_COLORS[p.label as Classification];
  const tooltipParts = [p.label as string];
  if (p.isCritical) tooltipParts.push("critical moment");
  if (p.missedWin) tooltipParts.push("missed win");
  const tooltip = tooltipParts.join(" · ");
  return (
    <button
      onClick={() => onSelect(p.ply)}
      title={tooltip}
      aria-label={`${p.san}: ${tooltip}`}
      className={clsx(
        "px-1.5 py-0.5 rounded text-left flex items-center gap-1 min-w-0 w-full",
        selectedPly === p.ply ? "bg-slate-800" : "hover:bg-slate-800/60",
      )}
    >
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ background: color }}
      />
      <span className="flex-1 min-w-0 text-slate-200 truncate">{p.san}</span>
      {p.isCritical && <span className="text-red-400 text-xs shrink-0">!</span>}
      {p.missedWin && <span className="text-yellow-400 text-xs shrink-0">★</span>}
    </button>
  );
}
