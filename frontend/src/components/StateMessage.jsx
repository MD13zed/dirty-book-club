import { useTheme } from "../App";

// Friendly empty / error screens. `icon` is a lucide-react element.
export function EmptyState({ icon, title, hint, action }) {
  const { C } = useTheme();
  return (
    <div style={{ textAlign: "center", padding: "56px 16px", color: C.dimmer }}>
      {icon && <div style={{ marginBottom: 12, display: "flex", justifyContent: "center", color: C.dim }} aria-hidden="true">{icon}</div>}
      <div style={{ fontFamily: "var(--font-display)", fontSize: 19, color: C.muted }}>{title}</div>
      {hint && <div style={{ fontFamily: "var(--font-body)", fontSize: 15, marginTop: 6, fontStyle: "italic", color: C.dim }}>{hint}</div>}
      {action && <div style={{ marginTop: 16 }}>{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry, retrying = false }) {
  const { C } = useTheme();
  return (
    <div role="alert" style={{ textAlign: "center", padding: "48px 16px" }}>
      <div style={{ fontFamily: "var(--font-display)", fontSize: 19, color: C.text }}>That didn’t load</div>
      <div style={{ fontFamily: "var(--font-body)", fontSize: 15, marginTop: 6, color: C.muted }}>{message || "Something tripped on the way to the shelf. Give it another go."}</div>
      {onRetry && <button type="button" className="btn btn-primary" style={{ marginTop: 16 }} onClick={onRetry} disabled={retrying}>{retrying ? "Retrying…" : "Try again"}</button>}
    </div>
  );
}
