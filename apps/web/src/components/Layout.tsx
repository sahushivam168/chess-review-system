import { Link, NavLink, Outlet, useLocation, useParams } from "react-router-dom";
import { useAuth } from "../store/auth";

export default function Layout(): JSX.Element {
  const admin = useAuth((s) => s.admin);
  const logout = useAuth((s) => s.logout);
  const params = useParams();
  const location = useLocation();
  const username = params.username;

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-slate-800 bg-slate-900">
        <div className="max-w-7xl mx-auto px-6 py-3 flex items-center gap-6">
          <Link to="/portal" className="text-accent font-bold text-lg">
            ♞ Chess Review
          </Link>
          {username && (
            <nav className="flex gap-4 text-sm">
              <NavTab to={`/portal/${username}/dashboard`} label="Dashboard" />
              <NavTab to={`/portal/${username}/games`} label="Games" />
              <span className="text-slate-500">subject: <span className="text-slate-200">{username}</span></span>
            </nav>
          )}
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="text-slate-400">{admin?.displayName}</span>
            <button
              onClick={() => void logout()}
              className="text-slate-400 hover:text-slate-200"
            >
              Logout
            </button>
          </div>
        </div>
      </header>
      <main key={location.pathname} className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-slate-800 px-6 py-3 text-xs text-slate-500 flex justify-between">
        <span>
          Stockfish 17 (
          <a className="underline" href="https://stockfishchess.org" target="_blank" rel="noreferrer">
            GPLv3
          </a>
          ) · Lichess Tablebase · Google Gemini
        </span>
        <span>v1.0</span>
      </footer>
    </div>
  );
}

function NavTab({ to, label }: { to: string; label: string }): JSX.Element {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `px-2 py-1 rounded ${
          isActive ? "bg-slate-800 text-accent" : "text-slate-300 hover:text-slate-100"
        }`
      }
    >
      {label}
    </NavLink>
  );
}
