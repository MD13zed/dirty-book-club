import { useId, useState } from "react";
import { useTheme } from "../App";
import useModalA11y from "../hooks/useModalA11y";

// "Delete my account" — spells out what goes, and makes you type DELETE so it can't happen by accident.
export default function DeleteAccountDialog({ onCancel, onConfirm, busy, error }) {
  const { C } = useTheme();
  const ref = useModalA11y(onCancel);
  const id = useId();
  const [text, setText] = useState("");
  const ok = text.trim() === "DELETE";
  return (
    <div onClick={onCancel} style={{ position: "fixed", inset: 0, background: "#000000b3", zIndex: 400, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div ref={ref} role="alertdialog" aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`} onClick={e => e.stopPropagation()}
        className="pop-in" style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "24px 22px", maxWidth: 440, width: "100%", boxShadow: "0 24px 80px #000c" }}>
        <h2 id={`${id}-t`} style={{ fontFamily: "var(--font-display)", fontSize: 20, color: C.text, marginBottom: 8 }}>Delete your account?</h2>
        <div id={`${id}-d`} style={{ fontFamily: "var(--font-body)", fontSize: 16, color: C.muted, lineHeight: 1.5, marginBottom: 14 }}>
          This permanently deletes your profile, reviews, spice ratings, reading progress, nominations, votes and game scores. Books you added stay in the library but are no longer linked to you. Anything already posted in Discord stays there until it’s deleted in Discord. You can download your data first.
        </div>
        <label htmlFor={`${id}-in`} style={{ display: "block", fontFamily: "var(--font-ui)", fontSize: 12, fontWeight: 600, color: C.dim, marginBottom: 6 }}>TYPE DELETE TO CONFIRM</label>
        <input id={`${id}-in`} value={text} onChange={e => setText(e.target.value)} autoComplete="off" autoCapitalize="characters"
          style={{ width: "100%", background: C.bg, border: `1px solid ${C.border}`, borderRadius: 6, color: C.text, fontFamily: "var(--font-ui)", fontSize: 15, padding: "9px 12px", boxSizing: "border-box" }} />
        {error && <div role="alert" style={{ color: "#ff7a7a", fontFamily: "var(--font-ui)", fontSize: 13, marginTop: 10 }}>{error}</div>}
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 18 }}>
          <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>Cancel</button>
          <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={!ok || busy}>{busy ? "Deleting…" : "Delete my account"}</button>
        </div>
      </div>
    </div>
  );
}
