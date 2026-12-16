import { useState } from "react";
import { Trophy, CalendarClock, MessageCircle, ChevronDown, ChevronUp } from "lucide-react";
import { useTheme } from "../App";
import { coverSrc } from "../api";
import { clickable } from "../lib/a11y";
import { botmBooksNewestFirst, daysUntil } from "../lib/botm";
import { ProgressBar, StatusLabel } from "./ui";

// Top-of-library banner for the current Book of the Month: countdown to the finish-by date,
// your own progress, and the discussion questions.
export default function BotmBanner({ books, myProgressMap, onOpen }) {
  const { C } = useTheme();
  const [showQ, setShowQ] = useState(false);
  const book = botmBooksNewestFirst(books)[0];
  if (!book) return null;

  const left = daysUntil(book.botm_due);
  // With a finish-by date: show until a week after it. Without one: only while it's the current month.
  const now = new Date();
  const thisMonth = now.toLocaleString("en-US", { month: "long", year: "numeric" });
  const relevant = book.botm_due ? left !== null && left >= -7 : book.botm_month === thisMonth;
  if (!relevant) return null;

  const mine = myProgressMap[book.id];
  const questions = String(book.botm_questions || "").split("\n").map(q => q.trim()).filter(Boolean);
  const countdown =
    left === null ? null :
    left > 1  ? `${left} days left to finish` :
    left === 1 ? "1 day left to finish" :
    left === 0 ? "Finish line is today" :
    "Finish-by date passed — discussion is open";

  return (
    <section aria-label="Book of the Month" className="pop-in" style={{ margin:"12px 12px 0", maxWidth:1100, marginInline:"auto", background:`linear-gradient(135deg,${C.card},${C.card2})`, border:"1px solid #d4af3766", borderRadius:10, padding:"14px 16px", boxShadow:"0 2px 20px #d4af3722" }}>
      <div style={{ display:"flex", gap:14, alignItems:"center" }}>
        <div {...clickable(() => onOpen(book), `Open ${book.title}`)} style={{ display:"flex", gap:14, alignItems:"center", flex:1, minWidth:0, cursor:"pointer", borderRadius:6 }}>
          {book.cover_url
            ? <img src={coverSrc(book.cover_url)} alt="" style={{ width:48, height:70, objectFit:"cover", borderRadius:4, flexShrink:0 }} />
            : <div aria-hidden="true" style={{ width:48, height:70, background:C.border, borderRadius:4, flexShrink:0 }} />}
          <div style={{ minWidth:0 }}>
            <div style={{ fontFamily:"var(--font-ui)", fontSize:11, fontWeight:600, letterSpacing:1, color:"#e6c34d", display:"flex", alignItems:"center", gap:5 }}>
              <Trophy size={13} aria-hidden="true" /> BOOK OF THE MONTH · {book.botm_month.toUpperCase()}
            </div>
            <div style={{ fontFamily:"var(--font-display)", fontSize:18, fontWeight:700, color:C.text, marginTop:3, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{book.title}</div>
            {book.author && <div style={{ fontFamily:"var(--font-body)", fontStyle:"italic", fontSize:14, color:C.muted }}>by {book.author}</div>}
            {countdown && (
              <div style={{ fontFamily:"var(--font-ui)", fontSize:12.5, color: left !== null && left <= 3 && left >= 0 ? "#ffb14d" : C.muted, marginTop:5, display:"flex", alignItems:"center", gap:5 }}>
                <CalendarClock size={13} aria-hidden="true" /> {countdown}
              </div>
            )}
          </div>
        </div>
      </div>

      {mine && mine.status !== "want_to_read" && (
        <div style={{ marginTop:10, fontFamily:"var(--font-ui)", fontSize:12, color:C.muted }}>
          You: <StatusLabel status={mine.status} size={12} />
          {mine.status === "reading" && (mine.total_pages || book.total_pages) && mine.current_page ? ` · p.${mine.current_page} of ${mine.total_pages || book.total_pages}` : ""}
          {mine.status === "reading" && (mine.total_pages || book.total_pages) && <ProgressBar current={mine.current_page || 0} total={mine.total_pages || book.total_pages} color={C.accent} />}
        </div>
      )}

      {questions.length > 0 && (
        <div style={{ marginTop:10 }}>
          <button type="button" className="btn btn-ghost" aria-expanded={showQ} onClick={() => setShowQ(s => !s)} style={{ padding:"5px 10px", fontSize:12 }}>
            <MessageCircle size={13} aria-hidden="true" /> Discussion questions ({questions.length}) {showQ ? <ChevronUp size={13} aria-hidden="true" /> : <ChevronDown size={13} aria-hidden="true" />}
          </button>
          {showQ && (
            <ol style={{ margin:"10px 0 0 20px", fontFamily:"var(--font-body)", fontSize:16, color:C.text, lineHeight:1.5, display:"flex", flexDirection:"column", gap:6 }}>
              {questions.map((q, i) => <li key={i}>{q}</li>)}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
