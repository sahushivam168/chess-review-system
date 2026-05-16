import { FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";

export default function IntakePage(): JSX.Element {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [jobId, setJobId] = useState<string | null>(null);
  const [job, setJob] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setJob(null);
    try {
      const r = await api.startSync(username);
      setJobId(r.jobId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start sync");
    }
  }

  useEffect(() => {
    if (!jobId) return;
    let cancelled = false;
    const tick = async (): Promise<void> => {
      try {
        const j = await api.syncJob(jobId);
        if (cancelled) return;
        setJob(j);
        if (j.status === "completed") {
          navigate(`/portal/${j.username}/dashboard`);
          return;
        }
        if (j.status === "failed") {
          setError(j.error ?? "Sync failed");
          return;
        }
        setTimeout(() => void tick(), 1000);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Sync poll failed");
      }
    };
    void tick();
    return () => {
      cancelled = true;
    };
  }, [jobId, navigate]);

  const pct = job ? Math.round((100 * job.monthsDone) / Math.max(1, job.monthsTotal)) : 0;

  return (
    <div className="max-w-xl mx-auto px-6 py-12">
      <h2 className="text-2xl font-semibold mb-2">Pull a player's last 12 months</h2>
      <p className="text-slate-400 text-sm mb-6">
        Enter a Chess.com username. We'll fetch their public archives and stats.
      </p>
      <form onSubmit={onSubmit} className="flex gap-2 mb-4">
        <input
          required
          value={username}
          onChange={(e) => setUsername(e.target.value.trim())}
          placeholder="hikaru"
          className="flex-1 rounded bg-slate-800 border border-slate-700 px-3 py-2 text-slate-100"
        />
        <button
          type="submit"
          disabled={!!jobId && job?.status !== "completed" && job?.status !== "failed"}
          className="rounded bg-accent text-slate-900 font-semibold px-4 py-2 disabled:opacity-50"
        >
          Sync
        </button>
      </form>
      {error && <div className="text-sm text-red-400 mb-4">{error}</div>}
      {job && (
        <div className="space-y-2 bg-slate-900 border border-slate-800 rounded p-4">
          <div className="text-sm text-slate-300">
            Status: <span className="text-accent">{job.status}</span>
          </div>
          <div className="h-2 bg-slate-800 rounded overflow-hidden">
            <div className="h-full bg-accent transition-all" style={{ width: `${pct}%` }} />
          </div>
          <div className="text-xs text-slate-400">
            {job.monthsDone} / {job.monthsTotal} months · {job.gamesIngested} games
          </div>
        </div>
      )}
    </div>
  );
}
