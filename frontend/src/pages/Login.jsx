import { Flame, ShieldCheck } from "lucide-react";
import { getTheme } from "../theme";
const C = getTheme("dark-purple");

// Same backend address the rest of the app uses (VITE_API_URL); falls back to production if it isn't set
const API_URL = import.meta.env.VITE_API_URL || "https://dirty-book-club-5mry.vercel.app";

const ERROR_MESSAGES = {
  not_in_server: "This library is only for members of the club's Discord server. Join the server, then try logging in again.",
  oauth_failed:  "Login didn't work — please try again in a moment.",
  no_code:       "Login was cancelled — please try again.",
};

export default function Login() {
  const errorKey = new URLSearchParams(window.location.search).get("error");
  const errorMsg = errorKey ? (ERROR_MESSAGES[errorKey] || ERROR_MESSAGES.oauth_failed) : null;
  return (
    <main id="main" style={{ minHeight:"100vh", background:`radial-gradient(ellipse at top, ${C.bg2}, ${C.bg} 70%)`, display:"flex", alignItems:"center", justifyContent:"center", padding:24 }}>
      <div className="pop-in" style={{ background:`linear-gradient(160deg,${C.card},${C.card2})`, border:`1px solid ${C.border}`, borderRadius:12, padding:"44px 36px 32px", maxWidth:400, width:"100%", boxShadow:"0 24px 80px #00000099", textAlign:"center" }}>

        <div style={{ width:64, height:64, borderRadius:"50%", margin:"0 auto 16px", background:`linear-gradient(135deg,${C.accent},${C.accent2})`, display:"flex", alignItems:"center", justifyContent:"center" }} aria-hidden="true">
          <Flame size={32} color={C.bg} strokeWidth={2.2} />
        </div>
        <h1 style={{ fontFamily:"var(--font-display)", fontSize:34, fontWeight:900, color:C.text, fontStyle:"italic", lineHeight:1.1 }}>The Spicy Shelf</h1>
        <p style={{ fontFamily:"var(--font-body)", fontSize:17, color:C.muted, fontStyle:"italic", margin:"10px 0 30px" }}>
          The club’s private library of spicy reads
        </p>

        {errorMsg && (
          <div role="alert" style={{ background:"#e0507022", border:"1px solid #e0507066", borderRadius:6, color:"#ff8aa3", fontFamily:"var(--font-ui)", fontSize:13, lineHeight:1.5, padding:"10px 12px", marginBottom:16 }}>
            {errorMsg}
          </div>
        )}

        <a href={`${API_URL}/auth/discord`} className="btn"
          style={{ width:"100%", gap:12, background:"#5865F2", color:"#fff", fontSize:16, fontWeight:600, padding:"14px 0", borderRadius:8, textDecoration:"none", boxShadow:"0 4px 20px #5865F244" }}>
          <svg width="22" height="22" viewBox="0 0 71 55" fill="none" aria-hidden="true">
            <path d="M60.1 4.9A58.5 58.5 0 0 0 45.5.6a40.3 40.3 0 0 0-1.8 3.7 54 54 0 0 0-16.3 0A40 40 0 0 0 25.6.6 58.4 58.4 0 0 0 10.9 5C1.6 18.8-1 32.3.3 45.6a58.9 58.9 0 0 0 18 9.1 44.3 44.3 0 0 0 3.8-6.2 38.3 38.3 0 0 1-6-2.9l1.5-1.1a42 42 0 0 0 35.9 0l1.5 1.1a38.3 38.3 0 0 1-6 2.9 44 44 0 0 0 3.8 6.2 58.7 58.7 0 0 0 18-9.1C72 30.2 68.4 16.8 60.1 4.9ZM23.7 37.6c-3.5 0-6.4-3.2-6.4-7.1s2.8-7.1 6.4-7.1 6.4 3.2 6.4 7.1-2.9 7.1-6.4 7.1Zm23.6 0c-3.5 0-6.4-3.2-6.4-7.1s2.8-7.1 6.4-7.1 6.4 3.2 6.4 7.1-2.9 7.1-6.4 7.1Z" fill="currentColor"/>
          </svg>
          Log in with Discord
        </a>

        <p style={{ marginTop:20, fontFamily:"var(--font-ui)", fontSize:12, lineHeight:1.5, color:C.dimmer, display:"flex", gap:6, justifyContent:"center", alignItems:"flex-start" }}>
          <ShieldCheck size={14} style={{ flexShrink:0, marginTop:1 }} aria-hidden="true" />
          <span>Only your Discord username &amp; avatar are used — no messages, no servers.</span>
        </p>
        <p style={{ marginTop:14, paddingTop:14, borderTop:`1px solid ${C.border}`, fontFamily:"var(--font-ui)", fontSize:11.5, color:C.dimmer }}>
          <strong style={{ color:C.dim }}>18+ only.</strong> Contains adult content and book discussions.
        </p>
      </div>
    </main>
  );
}
