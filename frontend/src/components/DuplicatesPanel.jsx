import { useEffect, useState } from "react";
import { useTheme } from "../App";
import { api, coverSrc } from "../api";
import ConfirmDialog from "./ConfirmDialog";
import { ErrorState } from "./StateMessage";

// Admin: books that look like the same book entered twice. Pick the one to keep; the rest are merged into it.
export default function DuplicatesPanel({ onMerged }) {
  const { C } = useTheme();
  const [groups, setGroups] = useState(null);
  const [error, setError] = useState("");
  const [keep, setKeep] = useState({});          // group index → id of the book to keep
  const [confirm, setConfirm] = useState(null);  // { gi }
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const load = async () => {
    setError("");
    try {
      const g = await api.adminDuplicates();
      setGroups(g);
      // Suggest keeping the one people have already used most; on a tie, the oldest entry
      setKeep(Object.fromEntries(g.map((grp, i) => [i, [...grp].sort((a, b) => (b.reviews + b.readers) - (a.reviews + a.readers) || new Date(a.added_at) - new Date(b.added_at))[0].id])));
    } catch (e) { setError(e.message || "Couldn't load duplicates"); }
  };
  useEffect(() => { load(); }, []);

  const merge = async () => {
    const grp = groups[confirm.gi]; const keepId = keep[confirm.gi];
    setBusy(true);
    try {
      const r = await api.adminMergeBooks(keepId, grp.filter(b => b.id !== keepId).map(b => b.id));
      setMsg(`Merged ${r.merged} duplicate${r.merged !== 1 ? "s" : ""} into “${r.kept}”.`);
      setConfirm(null);
      await load();
      onMerged?.();
    } catch (e) { setError(e.message || "Merge failed"); setConfirm(null); }
    setBusy(false);
  };

  const meta = { fontFamily: "var(--font-ui)", fontSize: 12, color: C.muted };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <p style={{ fontFamily: "var(--font-body)", fontSize: 15, color: C.dim, fontStyle: "italic" }}>
        Books with the same title (ignoring a trailing “(Series Book 2)”) and the same author. Merging moves reviews, reading progress, nominations and tags onto the book you keep, fills in anything it’s missing, then removes the others.
      </p>
      {msg && <div role="status" style={{ ...meta, color: "#60a080", fontSize: 13 }}>{msg}</div>}
      {error && <ErrorState message={error} onRetry={load} />}
      {groups && groups.length === 0 && <div style={{ color: C.dim, fontStyle: "italic" }}>No duplicates found.</div>}
      {(groups || []).map((grp, gi) => (
        <fieldset key={gi} style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, padding: "14px 16px" }}>
          <legend style={{ ...meta, padding: "0 6px" }}>{grp.length} copies — choose the one to keep</legend>
          {grp.map(b => (
            <label key={b.id} style={{ display: "flex", gap: 12, alignItems: "center", padding: "8px 0", cursor: "pointer" }}>
              <input type="radio" name={`keep-${gi}`} checked={keep[gi] === b.id} onChange={() => setKeep(k => ({ ...k, [gi]: b.id }))} style={{ accentColor: C.accent }} />
              {b.cover_url ? <img src={coverSrc(b.cover_url)} alt="" style={{ width: 34, height: 50, objectFit: "cover", borderRadius: 2 }} /> : <div aria-hidden="true" style={{ width: 34, height: 50, background: C.border, borderRadius: 2 }} />}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontFamily: "var(--font-display)", fontSize: 15, color: C.text }}>{b.title}</div>
                <div style={meta}>{b.author || "no author"}{b.series ? ` · ${b.series}` : ""}</div>
                <div style={meta}>{b.reviews} review{b.reviews !== 1 ? "s" : ""} · {b.readers} reader{b.readers !== 1 ? "s" : ""}{b.nominated ? " · nominated" : ""}{b.botm_month ? ` · BOTM ${b.botm_month}` : ""}</div>
              </div>
            </label>
          ))}
          <button type="button" className="btn btn-primary" style={{ marginTop: 8 }} onClick={() => setConfirm({ gi })}>Merge into the selected one</button>
        </fieldset>
      ))}
      {confirm && (
        <ConfirmDialog title="Merge these books?" danger confirmLabel="Merge" busy={busy}
          message="The other copies are deleted after their reviews, progress, nominations and tags move across. If two members both reviewed it, the kept book’s review wins. This can’t be undone."
          onCancel={() => setConfirm(null)} onConfirm={merge} />
      )}
    </div>
  );
}
