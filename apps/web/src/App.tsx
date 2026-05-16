import { useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./store/auth";
import LoginPage from "./pages/LoginPage";
import IntakePage from "./pages/IntakePage";
import DashboardPage from "./pages/DashboardPage";
import GamesPage from "./pages/GamesPage";
import ReviewPage from "./pages/ReviewPage";
import Layout from "./components/Layout";

export default function App(): JSX.Element {
  const bootstrap = useAuth((s) => s.bootstrap);
  const bootstrapped = useAuth((s) => s.bootstrapped);
  const admin = useAuth((s) => s.admin);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  if (!bootstrapped) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-400">
        Loading…
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={admin ? <Navigate to="/portal" replace /> : <LoginPage />} />
      <Route element={admin ? <Layout /> : <Navigate to="/login" replace />}>
        <Route path="/portal" element={<IntakePage />} />
        <Route path="/portal/:username/dashboard" element={<DashboardPage />} />
        <Route path="/portal/:username/games" element={<GamesPage />} />
        <Route path="/portal/:username/review/:gameId" element={<ReviewPage />} />
      </Route>
      <Route path="*" element={<Navigate to={admin ? "/portal" : "/login"} replace />} />
    </Routes>
  );
}
