import { Link } from "react-router-dom";
import { useTheme } from "../App";

// Shown for any address the app doesn't know (logged in or not).
export default function NotFound() {
  const { C } = useTheme();
  return (
    <main id="main" style={{ minHeight: "70vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center" }}>
      <div className="pop-in" style={{ maxWidth: 420 }}>
        <img src="/icon-512.png" alt="" width={120} height={120} style={{ display: "block", margin: "0 auto 18px", borderRadius: "50%", opacity: 0.9 }} />
        <div style={{ fontFamily: "var(--font-ui)", fontSize: 12, fontWeight: 600, letterSpacing: 2, color: C.dim }}>ERROR 404</div>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: 32, fontWeight: 900, fontStyle: "italic", color: C.text, lineHeight: 1.15, margin: "6px 0 10px" }}>This page isn’t on the shelf</h1>
        <p style={{ fontFamily: "var(--font-body)", fontSize: 18, color: C.muted, lineHeight: 1.5, marginBottom: 22 }}>
          Either the link is wrong, or someone borrowed it and never gave it back. Nothing steamy here, we promise.
        </p>
        <Link to="/" className="btn btn-primary" style={{ textDecoration: "none" }}>Back to the library</Link>
      </div>
    </main>
  );
}
