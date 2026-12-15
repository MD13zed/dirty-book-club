import { useId } from "react";
import { useTheme } from "../App";
import useModalA11y from "../hooks/useModalA11y";

// Styled replacement for window.confirm(). Rendered while `open`; resolves via onConfirm / onCancel.
export default function ConfirmDialog({ title, message, confirmLabel = "Confirm", danger = false, busy = false, onConfirm, onCancel }) {
  const { C } = useTheme();
  const ref = useModalA11y(onCancel);
  const id = useId();
  return (
    <div onClick={onCancel} style={{ position: "fixed", inset: 0, background: "#000000b3", zIndex: 400, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div ref={ref} role="alertdialog" aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`} onClick={e => e.stopPropagation()}
        className="pop-in" style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "24px 22px", maxWidth: 400, width: "100%", boxShadow: "0 24px 80px #000c" }}>
        <h2 id={`${id}-t`} style={{ fontFamily: "var(--font-display)", fontSize: 19, color: C.text, marginBottom: 8 }}>{title}</h2>
        <p id={`${id}-d`} style={{ fontFamily: "var(--font-body)", fontSize: 16, color: C.muted, lineHeight: 1.5, marginBottom: 20 }}>{message}</p>
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>Cancel</button>
          <button type="button" className={`btn ${danger ? "btn-danger" : "btn-primary"}`} onClick={onConfirm} disabled={busy}>{busy ? "Working…" : confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
