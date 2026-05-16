import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../api/client";

export default function DashboardPage(): JSX.Element {
  const { username = "" } = useParams();
  const { data, isLoading, error } = useQuery({
    queryKey: ["dashboard", username],
    queryFn: () => api.dashboard(username),
  });

  if (isLoading) return <div className="p-6 text-slate-400">Loading dashboard…</div>;
  if (error || !data) return <div className="p-6 text-red-400">Failed to load dashboard</div>;

  return (
    <div className="max-w-7xl mx-auto px-6 py-6 space-y-8">
      <section className="flex items-center gap-4 bg-slate-900 border border-slate-800 rounded p-4">
        {data.profile.avatar && (
          <img src={data.profile.avatar} className="w-16 h-16 rounded" alt="" />
        )}
        <div>
          <div className="text-xl font-semibold">{data.profile.username}</div>
          <div className="text-sm text-slate-400">
            {data.profile.country?.split("/").pop() ?? "—"} · joined{" "}
            {data.profile.joined ? new Date(data.profile.joined * 1000).getFullYear() : "?"}
          </div>
        </div>
        <div className="ml-auto grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
          {(["bullet", "blitz", "rapid", "daily"] as const).map((k) => (
            <div key={k}>
              <div className="text-xs uppercase text-slate-500">{k}</div>
              <div className="text-lg font-mono">{data.ratings[k] ?? "—"}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="grid sm:grid-cols-3 gap-4">
        <Stat label="Total games" value={data.totals.games} />
        <Stat label="Wins" value={data.totals.wins} accent />
        <Stat
          label="W/L/D"
          value={`${data.totals.wins} / ${data.totals.losses} / ${data.totals.draws}`}
        />
      </section>

      <section className="bg-slate-900 border border-slate-800 rounded p-4">
        <h3 className="text-sm uppercase text-slate-500 mb-3">Last-30-day rating trend</h3>
        <div className="h-64">
          <ResponsiveContainer>
            <LineChart>
              <CartesianGrid stroke="#1e293b" />
              <XAxis dataKey="date" stroke="#94a3b8" />
              <YAxis stroke="#94a3b8" domain={["dataMin - 25", "dataMax + 25"]} />
              <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155" }} />
              {data.ratingTrend.map((tc: any, i: number) => (
                <Line
                  key={tc.timeClass}
                  data={tc.points}
                  type="monotone"
                  dataKey="rating"
                  name={tc.timeClass}
                  stroke={["#fbbf24", "#3b82f6", "#22c55e", "#a855f7"][i % 4]}
                  dot={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="bg-slate-900 border border-slate-800 rounded p-4">
        <h3 className="text-sm uppercase text-slate-500 mb-3">By time control</h3>
        <table className="w-full text-sm">
          <thead className="text-slate-400">
            <tr>
              <th className="text-left py-1">Class</th>
              <th>Games</th>
              <th>W</th>
              <th>L</th>
              <th>D</th>
            </tr>
          </thead>
          <tbody>
            {data.byTimeClass.map((b: any) => (
              <tr key={b.timeClass} className="border-t border-slate-800">
                <td className="py-1">{b.timeClass}</td>
                <td className="text-center">{b.games}</td>
                <td className="text-center text-emerald-400">{b.wins}</td>
                <td className="text-center text-red-400">{b.losses}</td>
                <td className="text-center text-slate-400">{b.draws}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="bg-slate-900 border border-slate-800 rounded p-4">
        <h3 className="text-sm uppercase text-slate-500 mb-3">Most played openings</h3>
        <ul className="space-y-1 text-sm">
          {data.topOpenings.map((o: any) => (
            <li key={o.eco} className="flex justify-between">
              <span>
                <span className="text-accent font-mono mr-2">{o.eco}</span>
                {o.opening}
              </span>
              <span className="text-slate-400">{o.count}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string | number;
  accent?: boolean;
}): JSX.Element {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded p-4">
      <div className="text-xs uppercase text-slate-500">{label}</div>
      <div className={`text-2xl font-semibold ${accent ? "text-accent" : ""}`}>{value}</div>
    </div>
  );
}
