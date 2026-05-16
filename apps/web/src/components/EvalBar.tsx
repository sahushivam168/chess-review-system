import { cpToWinPct } from "@chess-review/shared";

export default function EvalBar({ cp }: { cp: number }): JSX.Element {
  const pct = cpToWinPct(cp);
  const display =
    Math.abs(cp) > 9000
      ? cp > 0
        ? `M${100000 - Math.abs(cp)}`
        : `-M${100000 - Math.abs(cp)}`
      : (cp / 100).toFixed(2);

  return (
    <div className="relative h-full w-6 rounded overflow-hidden bg-slate-800 border border-slate-700">
      <div
        className="absolute bottom-0 left-0 right-0 bg-slate-100 transition-all"
        style={{ height: `${pct}%` }}
      />
      <div className="absolute top-1 left-0 right-0 text-center text-[10px] text-slate-700 font-mono">
        {cp >= 0 ? display : ""}
      </div>
      <div className="absolute bottom-1 left-0 right-0 text-center text-[10px] text-slate-300 font-mono">
        {cp < 0 ? display : ""}
      </div>
    </div>
  );
}
