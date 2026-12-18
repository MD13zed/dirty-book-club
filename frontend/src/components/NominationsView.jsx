import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Vote, ChevronUp } from "lucide-react";
import { coverSrc } from "../api";
import { clickable } from "../lib/a11y";
import { EmptyState, ErrorState } from "./StateMessage";
import { ListSkeleton } from "./Skeleton";
import ConfirmDialog from "./ConfirmDialog";

export default function NominationsView({ C, isMobile, user, query, onVote, onRemove }) {
  const nav = useNavigate();
  const [confirmId, setConfirmId] = useState(null);
  const noms = query.data || [];

  return (
    <div style={{ padding: isMobile ? "16px 12px" : "24px", maxWidth:720, margin:"0 auto" }}>
      <p style={{ fontFamily:"var(--font-body)", fontSize:15, color:C.dim, fontStyle:"italic", marginBottom:20 }}>
        Members nominate books for the next Book of the Month. Upvote your favourites — the admin picks from the shortlist.
      </p>

      {query.isLoading && <ListSkeleton />}
      {query.isError && <ErrorState message={query.error?.message} onRetry={() => query.refetch()} retrying={query.isFetching} />}
      {query.isSuccess && noms.length === 0 && (
        <EmptyState icon={<Vote size={36} />} title="No nominations yet" hint="Got a book you’re dying to talk about? Nominate it." />
      )}

      <ul style={{ listStyle:"none", display:"flex", flexDirection:"column", gap: isMobile ? 8 : 12 }}>
        {[...noms].sort((a,b) => (b.vote_count||0) - (a.vote_count||0)).map(n => (
          <li key={n.id} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:8, padding: isMobile ? "12px" : "16px 18px", display:"flex", gap: isMobile ? 10 : 14, alignItems:"center" }}>
            {n.cover_url && <img src={coverSrc(n.cover_url)} alt="" style={{ width: isMobile ? 36 : 44, height: isMobile ? 50 : 62, objectFit:"cover", borderRadius:3, flexShrink:0 }} />}
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ fontFamily:"var(--font-display)", fontSize: isMobile ? 15 : 16, color:C.text, fontWeight:700, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{n.title}</div>
              {n.author && <div style={{ fontFamily:"var(--font-body)", fontSize:14, color:C.muted, fontStyle:"italic" }}>by {n.author}</div>}
              <div style={{ fontFamily:"var(--font-ui)", fontSize:12, color:C.dim, marginTop:4 }}>
                Nominated by{" "}
                {n.nominated_by_id
                  ? <span {...clickable(() => nav(`/profile/${n.nominated_by_id}`), `View ${n.nominated_by_name}'s profile`)} style={{ color:C.accent, cursor:"pointer", textDecoration:"underline" }}>{n.nominated_by_name}</span>
                  : n.nominated_by_name}
              </div>
            </div>
            <div style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:6 }}>
              <button type="button" onClick={() => onVote(n.id, n.i_voted)} aria-pressed={!!n.i_voted} aria-label={`${n.i_voted ? "Remove your vote for" : "Vote for"} ${n.title} (${n.vote_count} votes)`}
                style={{ background:n.i_voted?C.accent2+"33":"transparent", border:`1px solid ${n.i_voted?C.accent2:C.border}`, borderRadius:8, color:n.i_voted?C.accent:C.muted, fontFamily:"var(--font-ui)", fontSize:13, padding: isMobile ? "8px 14px" : "6px 14px", transition:"all .15s", minWidth:48, minHeight:48, display:"flex", flexDirection:"column", alignItems:"center", gap:1 }}>
                <ChevronUp size={16} aria-hidden="true" />
                <span style={{ fontWeight:700 }}>{n.vote_count}</span>
              </button>
              {(n.i_nominated || user?.is_admin) && (
                <button type="button" onClick={() => setConfirmId(n.id)} style={{ background:"transparent", border:"none", color:C.dim, fontFamily:"var(--font-ui)", fontSize:12, padding:4, textDecoration:"underline" }}>remove</button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {confirmId && (
        <ConfirmDialog title="Remove this nomination?" message="Its votes go with it." confirmLabel="Remove" danger
          onCancel={() => setConfirmId(null)} onConfirm={() => { onRemove(confirmId); setConfirmId(null); }} />
      )}
    </div>
  );
}
