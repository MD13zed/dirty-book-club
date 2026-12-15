import { Trophy, Star, MessageCircle, BookOpen, CalendarClock } from "lucide-react";
import { coverSrc } from "../api";
import { clickable } from "../lib/a11y";
import { botmBooksNewestFirst } from "../lib/botm";
import { EmptyState } from "./StateMessage";

export default function BotmHistoryView({ C, isMobile, books, reviews, onOpenBook }) {
  const botmBooks = botmBooksNewestFirst(books);
  return (
    <div style={{ padding: isMobile ? "16px 12px" : "24px", maxWidth:720, margin:"0 auto" }}>
      <p style={{ fontFamily:"var(--font-body)", fontSize:15, color:C.dim, fontStyle:"italic", marginBottom:20 }}>Every book the club has read together, newest first.</p>
      {botmBooks.length === 0 ? (
        <EmptyState icon={<Trophy size={36} />} title="No BOTMs yet" hint="Admins can set the Book of the Month from the admin dashboard" />
      ) : (
        <ul style={{ listStyle:"none", display:"flex", flexDirection:"column", gap:10 }}>
          {botmBooks.map(book => {
            const bookReviews = reviews[book.id] || [];
            const rated = bookReviews.filter(r => r.rating > 0);
            const avg = rated.reduce((s, r) => s + r.rating, 0) / (rated.length || 1);
            const meta = { fontFamily:"var(--font-ui)", fontSize:12, color:C.dim, display:"inline-flex", alignItems:"center", gap:4 };
            return (
              <li key={book.id}>
                <div {...clickable(() => onOpenBook(book), `Open ${book.title}`)}
                  style={{ background:C.card, border:`1px solid ${C.border}`, borderLeft:"4px solid #ffd700", borderRadius:8, padding:"14px 16px", display:"flex", gap:12, alignItems:"center", cursor:"pointer" }}>
                  {book.cover_url
                    ? <img src={coverSrc(book.cover_url)} alt="" style={{ width:44, height:62, objectFit:"cover", borderRadius:3, flexShrink:0 }} />
                    : <div aria-hidden="true" style={{ width:44, height:62, background:C.border, borderRadius:3, flexShrink:0, display:"flex", alignItems:"center", justifyContent:"center" }}><BookOpen size={18} color={C.dim} /></div>}
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontFamily:"var(--font-ui)", fontSize:11, fontWeight:600, color:"#e6c34d", marginBottom:3, display:"flex", alignItems:"center", gap:5 }}><Trophy size={12} aria-hidden="true" /> {book.botm_month}</div>
                    <div style={{ fontFamily:"var(--font-display)", fontSize:15, color:C.text, fontWeight:700, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{book.title}</div>
                    {book.author && <div style={{ fontFamily:"var(--font-body)", fontSize:14, color:C.muted, fontStyle:"italic", marginBottom:6 }}>by {book.author}</div>}
                    <div style={{ display:"flex", gap:12, flexWrap:"wrap" }}>
                      {rated.length > 0 && <span style={meta}><Star size={12} aria-hidden="true" /> {avg.toFixed(1)} avg</span>}
                      {bookReviews.length > 0 && <span style={meta}><MessageCircle size={12} aria-hidden="true" /> {bookReviews.length} review{bookReviews.length !== 1 ? "s" : ""}</span>}
                      {book.total_pages && <span style={meta}><BookOpen size={12} aria-hidden="true" /> {book.total_pages}pp</span>}
                      {book.botm_due && <span style={meta}><CalendarClock size={12} aria-hidden="true" /> finish by {book.botm_due.slice(0, 10)}</span>}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
