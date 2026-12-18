import { useNavigate } from "react-router-dom";
import { BookOpen } from "lucide-react";
import { coverSrc } from "../api";
import { clickable } from "../lib/a11y";
import { EmptyState, ErrorState } from "./StateMessage";
import { ListSkeleton } from "./Skeleton";

export default function ReadingNowView({ C, isMobile, query, books, onOpenBook }) {
  const nav = useNavigate();
  const rows = query.data || [];
  return (
    <div style={{ padding: isMobile ? "16px 12px" : "24px", maxWidth:720, margin:"0 auto" }}>
      <p style={{ fontFamily:"var(--font-body)", fontSize:15, color:C.dim, fontStyle:"italic", marginBottom:20 }}>What club members are reading right now.</p>
      {query.isLoading && <ListSkeleton />}
      {query.isError && <ErrorState message={query.error?.message} onRetry={() => query.refetch()} retrying={query.isFetching} />}
      {query.isSuccess && rows.length === 0 && <EmptyState icon={<BookOpen size={36} />} title="Nobody’s mid-book right now" hint="Suspiciously quiet. Someone start something." />}
      <ul style={{ listStyle:"none", display:"flex", flexDirection:"column", gap:10 }}>
        {rows.map(r => {
          const pct = r.total_pages && r.current_page ? Math.min(100, Math.round((r.current_page / r.total_pages) * 100)) : null;
          const book = books.find(b => b.id === r.book_id);
          const who = r.display_name || r.username;
          return (
            <li key={`${r.book_id}-${r.member_id}`} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:8, padding:"14px 16px", display:"flex", gap:12, alignItems:"center" }}>
              <div {...clickable(() => book && onOpenBook(book), `Open ${r.title}`)} style={{ display:"flex", gap:12, alignItems:"center", flex:1, minWidth:0, cursor:"pointer", borderRadius:6 }}>
                {r.cover_url
                  ? <img src={coverSrc(r.cover_url)} alt="" style={{ width:44, height:62, objectFit:"cover", borderRadius:3, flexShrink:0 }} />
                  : <div aria-hidden="true" style={{ width:44, height:62, background:C.border, borderRadius:3, flexShrink:0, display:"flex", alignItems:"center", justifyContent:"center" }}><BookOpen size={18} color={C.dim} /></div>}
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontFamily:"var(--font-display)", fontSize:15, color:C.text, fontWeight:700, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{r.title}</div>
                  {r.author && <div style={{ fontFamily:"var(--font-body)", fontSize:14, color:C.muted, fontStyle:"italic" }}>by {r.author}</div>}
                  {pct !== null && (
                    <>
                      <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${who}'s progress`} style={{ background:C.bg, borderRadius:10, height:4, overflow:"hidden", margin:"8px 0 3px" }}>
                        <div style={{ height:"100%", width:`${pct}%`, background:`linear-gradient(90deg,${C.accent},${C.accent2})`, borderRadius:10 }} />
                      </div>
                      <div style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dim }}>{pct}% · p.{r.current_page} of {r.total_pages}</div>
                    </>
                  )}
                </div>
              </div>
              <div {...clickable(() => nav(`/profile/${r.member_id}`), `View ${who}'s profile`)} style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:4, flexShrink:0, cursor:"pointer", borderRadius:6, padding:2 }}>
                {r.avatar_url
                  ? <img src={r.avatar_url} alt="" style={{ width:30, height:30, borderRadius:"50%", border:`2px solid ${C.accent}` }} />
                  : <div aria-hidden="true" style={{ width:30, height:30, borderRadius:"50%", background:C.accent2, display:"flex", alignItems:"center", justifyContent:"center", fontSize:13, color:C.bg, fontWeight:700 }}>{who[0].toUpperCase()}</div>}
                <div style={{ fontFamily:"var(--font-ui)", fontSize:10, color:C.accent, textAlign:"center", maxWidth:56, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{who}</div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
