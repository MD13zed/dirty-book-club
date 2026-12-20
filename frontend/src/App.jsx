import { useState, useEffect, createContext, useContext } from "react";
import { Routes, Route, Navigate, Link } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { api }       from "./api";
import { getTheme, applyThemeVars } from "./theme";
import ErrorBoundary  from "./components/ErrorBoundary";
import Navbar        from "./components/Navbar";
import Login         from "./pages/Login";
import Library       from "./pages/Library";
import Profile       from "./pages/Profile";
import Admin         from "./pages/Admin";
import Stats         from "./pages/Stats";
import { Terms, Privacy } from "./pages/Legal";
import NotFound      from "./pages/NotFound";
import Wrapped       from "./pages/Wrapped";
import LoginSuccess  from "./pages/LoginSuccess";

// ── Auth Context ──────────────────────────────────────────────────────────────
export const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

// ── Theme Context ─────────────────────────────────────────────────────────────
export const ThemeCtx = createContext(null);
export const useTheme = () => useContext(ThemeCtx);

// Cached server data (books, reviews, …). Data counts as fresh for 30 s; a 4xx answer is never retried.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: true,
      retry: (failures, err) => failures < 2 && !/^HTTP 4|Not found|Forbidden|Invalid/.test(err?.message || ""),
    },
  },
});

// A /book/… link opened while logged out: remember it, show the login page, and LoginSuccess sends you there afterwards.
function LoginGate() {
  useEffect(() => { try { sessionStorage.setItem("dbc_return", window.location.pathname); } catch { /* private mode */ } }, []);
  return <Login />;
}

export default function App() {
  const [user,    setUser]    = useState(null);
  const [loading, setLoading] = useState(true);
  const [theme,   setThemeName] = useState("dark-purple");
  const C = getTheme(theme);

  useEffect(() => { applyThemeVars(C); }, [C]);

  useEffect(() => {
    const t = localStorage.getItem("dbc_token");
    if (!t) { setLoading(false); return; }
    api.getMe()
      .then(u => { setUser(u); setThemeName(u.theme || "dark-purple"); })
      .catch(() => localStorage.removeItem("dbc_token"))
      .finally(() => setLoading(false));
  }, []);

  const login = (token, userData) => {
    localStorage.setItem("dbc_token", token);
    setUser(userData);
    setThemeName(userData.theme || "dark-purple");
  };

  const logout = () => {
    localStorage.removeItem("dbc_token");
    queryClient.clear();              // never show the next person on this device the last person's data
    setUser(null);
  };

  const updateTheme = async (name) => {
    setThemeName(name);
    if (user) {
      try {
        await api.updateMe({ theme: name });
        setUser(u => ({ ...u, theme: name }));
      } catch (e) { console.error("Couldn't save theme:", e); }
    }
  };

  if (loading) return (
    <div role="status" style={{ minHeight:"100vh", background:C.bg, display:"flex", alignItems:"center", justifyContent:"center" }}>
      <span style={{ fontFamily:"var(--font-display)", fontSize:22, color:C.accent, fontStyle:"italic" }}>Dusting off the shelves…</span>
    </div>
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AuthCtx.Provider value={{ user, setUser, login, logout }}>
        <ThemeCtx.Provider value={{ C, theme, updateTheme }}>
          <div style={{ minHeight:"100vh", background:C.bg, color:C.text, fontFamily:"var(--font-body)" }}>
            {user && <Navbar />}
            <ErrorBoundary>
              <Routes>
                <Route path="/"              element={user ? <Library /> : <Login />} />
                <Route path="/login-success" element={<LoginSuccess />} />
                <Route path="/terms"         element={<Terms />} />
                <Route path="/privacy"       element={<Privacy />} />
                <Route path="/profile/:id"   element={user ? <Profile /> : <Navigate to="/" />} />
                <Route path="/stats"         element={user ? <Stats /> : <Navigate to="/" />} />
                <Route path="/book/:id"      element={user ? <Library /> : <LoginGate />} />
                <Route path="/wrapped"       element={user ? <Wrapped /> : <Navigate to="/" />} />
                <Route path="/wrapped/:id"   element={user ? <Wrapped /> : <Navigate to="/" />} />
                <Route path="/admin"         element={user?.is_admin ? <Admin /> : <Navigate to="/" />} />
                <Route path="*"              element={<NotFound />} />
              </Routes>
            </ErrorBoundary>
            <footer style={{ textAlign:"center", padding:"20px 16px calc(24px + env(safe-area-inset-bottom))", fontFamily:"var(--font-ui)", fontSize:12 }}>
              <Link to="/terms" style={{ color:C.dim, textDecoration:"none", margin:"0 10px" }}>Terms</Link>
              <Link to="/privacy" style={{ color:C.dim, textDecoration:"none", margin:"0 10px" }}>Privacy</Link>
            </footer>
          </div>
        </ThemeCtx.Provider>
      </AuthCtx.Provider>
    </QueryClientProvider>
  );
}
