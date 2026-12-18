import { Link, NavLink, useNavigate } from "react-router-dom";
import { BarChart3, Settings, LogOut, Palette, Check, X, Download } from "lucide-react";
import { useAuth, useTheme } from "../App";
import { THEMES } from "../theme";
import { useState, useEffect } from "react";
import useIsMobile from "../hooks/useIsMobile";

export default function Navbar() {
  const { user, logout } = useAuth();
  const { C, theme, updateTheme } = useTheme();
  const [themeOpen, setThemeOpen] = useState(false);
  const nav = useNavigate();
  const isMobile = useIsMobile();
  const [installPrompt, setInstallPrompt] = useState(null);
  const [showInstall, setShowInstall] = useState(false);

  useEffect(() => {
    const handler = e => {
      e.preventDefault();
      setInstallPrompt(e);
      setShowInstall(true);
    };
    const installed = () => setShowInstall(false);
    window.addEventListener("beforeinstallprompt", handler);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === "accepted") setShowInstall(false);
    setInstallPrompt(null);
  };

  const pill = { fontFamily:"var(--font-ui)", fontSize:13, textDecoration:"none", padding:"6px 11px", borderRadius:6, display:"inline-flex", alignItems:"center", gap:6, border:`1px solid transparent` };
  const navLinkStyle = ({ isActive }) => ({ ...pill, color: isActive ? C.accent : C.muted, background: isActive ? C.accent + "18" : "transparent" });
  const avatar = (size) => user?.avatar_url
    ? <img src={user.avatar_url} alt="" style={{ width:size, height:size, borderRadius:"50%", border:`2px solid ${C.accent}`, display:"block" }} />
    : <div aria-hidden="true" style={{ width:size, height:size, borderRadius:"50%", background:C.accent2, display:"flex", alignItems:"center", justifyContent:"center", fontSize:size*0.43, color:C.bg, fontWeight:700 }}>{(user?.display_name||"?")[0].toUpperCase()}</div>;

  return (
    <>
    <a href="#main" className="skip-link">Skip to content</a>
    <nav aria-label="Main" style={{ background:`linear-gradient(180deg,${C.bg2},${C.bg})`, borderBottom:`1px solid ${C.border}`, padding: isMobile ? "10px 14px" : "10px 24px", display:"flex", alignItems:"center", justifyContent:"space-between", gap:10, position:"sticky", top:0, zIndex:50, backdropFilter:"blur(8px)" }}>

      <Link to="/" aria-label="The Spicy Shelf — home" style={{ textDecoration:"none", display:"flex", alignItems:"center", gap:8 }}>
        <img src="/icon-192.png" alt="" width={isMobile ? 34 : 40} height={isMobile ? 34 : 40} style={{ display:"block", borderRadius:"50%" }} />
        <span style={{ fontFamily:"var(--font-display)", fontSize: isMobile ? 19 : 23, fontWeight:900, color:C.accent, fontStyle:"italic", whiteSpace:"nowrap" }}>The Spicy Shelf</span>
      </Link>

      {!isMobile && (
        <div style={{ display:"flex", alignItems:"center", gap:6 }}>
          <NavLink to="/stats" style={navLinkStyle}><BarChart3 size={15} aria-hidden="true" /> Stats</NavLink>
          {user?.is_admin && <NavLink to="/admin" style={navLinkStyle}><Settings size={15} aria-hidden="true" /> Admin</NavLink>}
          <label className="sr-only" htmlFor="theme-select">Colour theme</label>
          <select id="theme-select" value={theme} onChange={e => updateTheme(e.target.value)}
            style={{ background:C.vdark, border:`1px solid ${C.border}`, borderRadius:6, color:C.muted, fontFamily:"var(--font-ui)", fontSize:12, padding:"6px 8px", cursor:"pointer", margin:"0 4px" }}>
            {Object.entries(THEMES).map(([k,v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
          <Link to={`/profile/${user?.id}`} style={{ ...pill, color:C.muted, gap:8 }}>
            {avatar(28)}
            <span>{user?.display_name}</span>
          </Link>
          <button type="button" className="btn btn-ghost" onClick={() => { logout(); nav("/"); }} style={{ padding:"6px 10px", fontSize:12 }}>
            <LogOut size={14} aria-hidden="true" /> Sign out
          </button>
        </div>
      )}

      {isMobile && (
        <div style={{ display:"flex", alignItems:"center", gap:8 }}>
          <Link to="/stats" aria-label="Club stats" style={{ ...pill, padding:"7px", color:C.muted }}><BarChart3 size={18} aria-hidden="true" /></Link>
          <div style={{ position:"relative" }}>
            <button type="button" aria-label="Change colour theme" aria-expanded={themeOpen} onClick={() => setThemeOpen(o => !o)}
              className="btn btn-ghost" style={{ padding:"6px 9px", borderRadius:20 }}>
              <Palette size={15} aria-hidden="true" />
            </button>
            {themeOpen && (
              <div role="menu" style={{ position:"absolute", top:"calc(100% + 6px)", right:0, background:C.card, border:`1px solid ${C.border}`, borderRadius:8, zIndex:200, minWidth:160, boxShadow:"0 8px 24px #0007", overflow:"hidden" }}>
                {Object.entries(THEMES).map(([k,v]) => (
                  <button key={k} role="menuitemradio" aria-checked={theme===k} onClick={() => { updateTheme(k); setThemeOpen(false); }}
                    style={{ display:"flex", alignItems:"center", gap:8, width:"100%", background:theme===k?C.accent+"22":"transparent", border:"none", borderBottom:`1px solid ${C.border2}`, color:theme===k?C.accent:C.muted, fontFamily:"var(--font-ui)", fontSize:13, padding:"11px 14px", textAlign:"left" }}>
                    {theme===k ? <Check size={14} aria-hidden="true" /> : <span style={{ width:14 }} />}{v.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          {user?.is_admin && (
            <Link to="/admin" aria-label="Admin" style={{ ...pill, padding:"7px", color:C.accent }}><Settings size={18} aria-hidden="true" /></Link>
          )}
          <Link to={`/profile/${user?.id}`} aria-label="Your profile" style={{ textDecoration:"none" }}>{avatar(34)}</Link>
        </div>
      )}
    </nav>

    {/* PWA install banner — Android Chrome only, shown once browser fires beforeinstallprompt */}
    {showInstall && isMobile && (
      <div style={{ background:`linear-gradient(135deg,${C.accent},${C.accent2})`, padding:"10px 16px", display:"flex", alignItems:"center", justifyContent:"space-between", gap:12 }}>
        <div style={{ display:"flex", alignItems:"center", gap:10 }}>
          <img src="/icon-192.png" alt="" style={{ width:32, height:32, borderRadius:6 }} />
          <div>
            <div style={{ fontFamily:"var(--font-display)", fontSize:14, fontWeight:700, color:C.bg }}>Add to Home Screen</div>
            <div style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.bg, opacity:0.8 }}>Install the app for quick access</div>
          </div>
        </div>
        <div style={{ display:"flex", gap:8, flexShrink:0 }}>
          <button type="button" onClick={handleInstall} className="btn" style={{ background:C.bg, color:C.accent, padding:"6px 12px" }}><Download size={14} aria-hidden="true" /> Install</button>
          <button type="button" aria-label="Dismiss" onClick={() => setShowInstall(false)} className="btn" style={{ background:"transparent", border:`1px solid ${C.bg}66`, color:C.bg, padding:"6px 9px" }}><X size={14} aria-hidden="true" /></button>
        </div>
      </div>
    )}
    </>
  );
}
