import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { api } from "../api/client";

export default function GamesPage(): JSX.Element {
  const { username = "" } = useParams();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<{
    result?: "win" | "loss" | "draw";
    color?: "white" | "black";
    timeClass?: string;
    ratingMin?: number;
    ratingMax?: number;
  }>({});

  const [syncJob, setSyncJob] = useState<any>(null);
  const [syncJobId, setSyncJobId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["games", username, page, filters],
    queryFn: () =>
      api.games(username, {
        page,
        pageSize: 25,
        ...filters,
      } as any),
  });

  async function onSync(): Promise<void> {
    if (!username || syncing) return;
    setSyncError(null);
    setSyncJob(null);
    setSyncJobId(null);
    setSyncing(true);
    try {
      const r = await api.startSync(username);
      setSyncJobId(r.jobId);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : "Failed to start sync");
      setSyncing(false);
    }
  }

  useEffect(() => {
    if (!syncJobId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const tick = async (): Promise<void> => {
      try {
        const j = await api.syncJob(syncJobId);
        if (cancelled) return;
        setSyncJob(j);
        if (j.status === "completed") {
          setSyncing(false);
          setSyncJobId(null);
          await queryClient.invalidateQueries({ queryKey: ["games", username] });
          return;
        }
        if (j.status === "failed") {
          setSyncing(false);
          setSyncJobId(null);
          setSyncError(j.error ?? "Sync failed");
          return;
        }
        timer = setTimeout(() => void tick(), 1000);
      } catch (err) {
        if (!cancelled) {
          setSyncing(false);
          setSyncJobId(null);
          setSyncError(err instanceof Error ? err.message : "Sync poll failed");
        }
      }
    };
    void tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [syncJobId, username, queryClient]);

  const syncPct = syncJob
    ? Math.round((100 * syncJob.monthsDone) / Math.max(1, syncJob.monthsTotal))
    : 0;

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="max-w-7xl mx-auto px-6 py-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-slate-100">Game History</h2>
        <div className="flex items-center gap-3">
          {syncing && (
            <div className="flex items-center gap-2 text-sm text-slate-300">
              <Spinner />
              <span>
                Syncing
                {syncJob
                  ? ` · ${syncJob.monthsDone}/${syncJob.monthsTotal} mo · ${syncJob.gamesIngested} games (${syncPct}%)`
                  : "…"}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => void onSync()}
            disabled={syncing || !username}
            className="rounded bg-accent text-slate-900 font-semibold px-3 py-1.5 text-sm disabled:opacity-50 inline-flex items-center gap-2"
            title="Fetch the latest games from Chess.com"
          >
            {syncing ? (
              <>
                <Spinner dark />
                <span>Syncing…</span>
              </>
            ) : (
              <span>↻ Sync</span>
            )}
          </button>
        </div>
      </div>
      {syncError && <div className="text-sm text-red-400">{syncError}</div>}
      <div className="flex flex-wrap gap-2 items-end">
        <Filter
          label="Result"
          value={filters.result ?? ""}
          onChange={(v) => setFilters({ ...filters, result: (v || undefined) as any })}
          options={[
            { v: "", l: "All" },
            { v: "win", l: "Wins" },
            { v: "loss", l: "Losses" },
            { v: "draw", l: "Draws" },
          ]}
        />
        <Filter
          label="Color"
          value={filters.color ?? ""}
          onChange={(v) => setFilters({ ...filters, color: (v || undefined) as any })}
          options={[
            { v: "", l: "Either" },
            { v: "white", l: "White" },
            { v: "black", l: "Black" },
          ]}
        />
        <Filter
          label="Time class"
          value={filters.timeClass ?? ""}
          onChange={(v) => setFilters({ ...filters, timeClass: v || undefined })}
          options={[
            { v: "", l: "Any" },
            { v: "bullet", l: "Bullet" },
            { v: "blitz", l: "Blitz" },
            { v: "rapid", l: "Rapid" },
            { v: "daily", l: "Daily" },
          ]}
        />
        <NumField
          label="Opp ≥"
          value={filters.ratingMin}
          onChange={(v) => setFilters({ ...filters, ratingMin: v })}
        />
        <NumField
          label="Opp ≤"
          value={filters.ratingMax}
          onChange={(v) => setFilters({ ...filters, ratingMax: v })}
        />
      </div>

      {isLoading && <div className="text-slate-400">Loading…</div>}
      {error && <div className="text-red-400">Failed to load games</div>}

      {data && (
        <>
          <table className="w-full text-sm bg-slate-900 border border-slate-800 rounded">
            <thead className="text-slate-400 text-xs uppercase">
              <tr>
                <th className="text-left p-2">Date</th>
                <th className="text-left p-2">White</th>
                <th className="text-left p-2">Black</th>
                <th className="text-left p-2">TC</th>
                <th className="text-left p-2">ECO</th>
                <th className="text-left p-2">Result</th>
                <th className="text-right p-2"></th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((g: any) => (
                <tr key={g.id} className="border-t border-slate-800 hover:bg-slate-800/40">
                  <td className="p-2 text-slate-400">
                    {new Date(g.playedAt).toLocaleDateString()}
                  </td>
                  <td className="p-2">
                    {g.white.username} <span className="text-slate-500">({g.white.rating})</span>
                  </td>
                  <td className="p-2">
                    {g.black.username} <span className="text-slate-500">({g.black.rating})</span>
                  </td>
                  <td className="p-2 text-slate-400">{g.timeClass}</td>
                  <td className="p-2 font-mono text-accent">{g.eco ?? ""}</td>
                  <td className="p-2">
                    <ResultBadge
                      whiteResult={g.white.result}
                      blackResult={g.black.result}
                      whiteUsername={g.white.username}
                      subject={username}
                    />
                  </td>
                  <td className="p-2 text-right">
                    {g.reviewedDepth && (
                      <span className="mr-2 text-xs px-1.5 py-0.5 rounded bg-emerald-900/40 text-emerald-300">
                        cached
                      </span>
                    )}
                    <Link
                      to={`/portal/${username}/review/${g.id}`}
                      className="text-accent hover:underline"
                    >
                      Review →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="flex items-center justify-between text-sm text-slate-400">
            <div>
              {data.total} games · page {page} of {totalPages}
            </div>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded bg-slate-800 disabled:opacity-50"
              >
                Prev
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded bg-slate-800 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Spinner({ dark = false }: { dark?: boolean }): JSX.Element {
  return (
    <span
      className={`inline-block w-3.5 h-3.5 rounded-full border-2 border-t-transparent animate-spin ${
        dark ? "border-slate-900" : "border-accent"
      }`}
      aria-hidden
    />
  );
}

function Filter({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { v: string; l: string }[];
}): JSX.Element {
  return (
    <label className="text-xs">
      <div className="text-slate-400 mb-1">{label}</div>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-100"
      >
        {options.map((o) => (
          <option key={o.v} value={o.v}>
            {o.l}
          </option>
        ))}
      </select>
    </label>
  );
}

function NumField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | undefined;
  onChange: (v: number | undefined) => void;
}): JSX.Element {
  return (
    <label className="text-xs">
      <div className="text-slate-400 mb-1">{label}</div>
      <input
        type="number"
        min={0}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : undefined)}
        className="w-20 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-100"
      />
    </label>
  );
}

// Chess.com encodes the outcome on each side. The only authoritative signals are:
//   - exactly one side has result "win"  → that side won
//   - neither side has "win"             → draw (agreed, repetition, stalemate,
//                                          insufficient, 50move, timevsinsufficient, …)
// Any other heuristic (e.g. matching the loser side against a hard-coded list
// of loss codes) breaks for codes not in the list. The color is from the
// subject player's POV so the column visually matches the result-filter chip.
function ResultBadge({
  whiteResult,
  blackResult,
  whiteUsername,
  subject,
}: {
  whiteResult: string;
  blackResult: string;
  whiteUsername: string;
  subject: string;
}): JSX.Element {
  const whiteWon = whiteResult === "win";
  const blackWon = blackResult === "win";
  const subjectIsWhite = whiteUsername.toLowerCase() === subject.toLowerCase();

  let label: string;
  let outcomeForSubject: "win" | "loss" | "draw";
  if (whiteWon && !blackWon) {
    label = "1–0";
    outcomeForSubject = subjectIsWhite ? "win" : "loss";
  } else if (blackWon && !whiteWon) {
    label = "0–1";
    outcomeForSubject = subjectIsWhite ? "loss" : "win";
  } else {
    label = "½–½";
    outcomeForSubject = "draw";
  }

  const cls =
    outcomeForSubject === "win"
      ? "text-emerald-400"
      : outcomeForSubject === "loss"
        ? "text-red-400"
        : "text-slate-400";
  const title =
    outcomeForSubject === "win"
      ? `${subject} won`
      : outcomeForSubject === "loss"
        ? `${subject} lost`
        : "Draw";
  return (
    <span className={cls} title={`${title} (white: ${whiteResult}, black: ${blackResult})`}>
      {label}
    </span>
  );
}
