import { useNavigate, Link } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { BookCheck, Star, Users, Library, BookOpen, FileText, Trophy, MessageCircle } from "lucide-react";
import { useTheme } from "../App";
import { useClubStats } from "../hooks/queries";
import useIsMobile from "../hooks/useIsMobile";
import { clickable } from "../lib/a11y";
import { Avatar } from "../components/ui";
import SpiceRating from "../components/Spice";
import { ErrorState, EmptyState } from "../components/StateMessage";
import { ListSkeleton } from "../components/Skeleton";

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

export default function Stats() {
  const { C } = useTheme();
  const isMobile = useIsMobile();
  const nav = useNavigate();
  const q = useClubStats();
  const s = q.data;

  const card = { background:C.card, border:`1px solid ${C.border}`, borderRadius:10, padding:"18px 20px" };
  const h2 = { fontFamily:"var(--font-ui)", fontSize:12, fontWeight:600, letterSpacing:1, color:C.dim, marginBottom:14, textTransform:"uppercase" };

  const Tile = ({ icon: Icon, label, value, sub }) => (
    <div style={{ ...card, padding:"16px 18px" }}>
      <div style={{ display:"flex", alignItems:"center", gap:6, color:C.dim, fontFamily:"var(--font-ui)", fontSize:12 }}><Icon size={14} aria-hidden="true" /> {label}</div>
      <div style={{ fontFamily:"var(--font-display)", fontSize:32, fontWeight:900, color:C.accent, marginTop:4, lineHeight:1.1 }}>{value}</div>
      {sub && <div style={{ fontFamily:"var(--font-ui)", fontSize:12, color:C.muted, marginTop:3 }}>{sub}</div>}
    </div>
  );

  // A labelled horizontal bar
  const Bar = ({ label, value, max, color, right }) => (
    <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:7 }}>
      <div style={{ width:isMobile ? 70 : 86, fontFamily:"var(--font-ui)", fontSize:12, color:C.muted, flexShrink:0, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{label}</div>
      <div style={{ flex:1, height:8, background:C.vdark, borderRadius:4, overflow:"hidden" }}>
        <div style={{ height:"100%", width:`${max ? Math.max(value ? 3 : 0, (value / max) * 100) : 0}%`, background:color || C.accent2, borderRadius:4, transition:"width .4s" }} />
      </div>
      <div style={{ width:34, textAlign:"right", fontFamily:"var(--font-ui)", fontSize:12, color:C.text }}>{right ?? value}</div>
    </div>
  );

  return (
    <main id="main" style={{ maxWidth:900, margin:"0 auto", padding: isMobile ? "16px 12px 40px" : "32px 24px 56px" }}>
      <h1 style={{ fontFamily:"var(--font-display)", fontSize: isMobile ? 24 : 30, fontWeight:900, fontStyle:"italic", color:C.accent, marginBottom:4 }}>Club stats</h1>
      <p style={{ fontFamily:"var(--font-body)", fontSize:16, color:C.muted, fontStyle:"italic", marginBottom:22 }}>How the club is reading{s ? ` in ${s.year}` : ""}.</p>
      <Link to="/wrapped" className="btn btn-ghost" style={{ textDecoration:"none", marginTop:-6, marginBottom:20 }}><Sparkles size={14} aria-hidden="true" /> See your own year in books</Link>

      {q.isLoading && <ListSkeleton rows={5} height={110} />}
      {q.isError && <ErrorState message={q.error?.message} onRetry={() => q.refetch()} retrying={q.isFetching} />}

      {s && (
        <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
          <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(4,1fr)", gap:12 }}>
            <Tile icon={Library}  label="Books in library" value={s.books} />
            <Tile icon={BookCheck} label={`Finished in ${s.year}`} value={s.finished_this_year} sub={`${s.finished_all_time} all time`} />
            <Tile icon={FileText} label={`Pages read in ${s.year}`} value={Number(s.pages_this_year).toLocaleString()} />
            <Tile icon={Star}     label="Average rating" value={s.avg_rating ? `${s.avg_rating.toFixed(1)}★` : "—"} sub={`${s.reviews} ratings`} />
            <Tile icon={Users}    label="Members" value={s.members} />
            <Tile icon={BookOpen} label="Reading right now" value={s.reading_now} />
          </div>

          <section style={card} aria-label={`Books finished per month in ${s.year}`}>
            <h2 style={h2}>Books finished per month · {s.year}</h2>
            {s.finished_this_year === 0 ? (
              <EmptyState title="Nothing finished yet this year" hint="Finish a book (and date it) and it lands here" />
            ) : (
              <div style={{ display:"flex", alignItems:"flex-end", gap: isMobile ? 4 : 8, height:130 }} role="img" aria-label={s.finished_by_month.map(m => `${MONTHS[m.month-1]}: ${m.finished}`).join(", ")}>
                {(() => { const max = Math.max(1, ...s.finished_by_month.map(m => m.finished)); return s.finished_by_month.map(m => (
                  <div key={m.month} style={{ flex:1, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"flex-end", height:"100%", gap:4 }}>
                    <span style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.muted }}>{m.finished || ""}</span>
                    <div style={{ width:"100%", height:`${(m.finished / max) * 80}%`, minHeight: m.finished ? 4 : 2, background: m.finished ? `linear-gradient(180deg,${C.accent},${C.accent2})` : C.border, borderRadius:"3px 3px 0 0" }} />
                    <span style={{ fontFamily:"var(--font-ui)", fontSize: isMobile ? 9 : 11, color:C.dim }}>{isMobile ? MONTHS[m.month-1][0] : MONTHS[m.month-1]}</span>
                  </div>
                )); })()}
              </div>
            )}
          </section>

          <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap:16 }}>
            <section style={card} aria-label="Top readers this year">
              <h2 style={h2}>Top readers · {s.year}</h2>
              {s.top_readers.length === 0 && <div style={{ color:C.dim, fontStyle:"italic" }}>No finished books yet this year</div>}
              {s.top_readers.map((r, i) => (
                <div key={r.id} {...clickable(() => nav(`/profile/${r.id}`), `View ${r.name}'s profile`)} style={{ display:"flex", alignItems:"center", gap:10, padding:"6px 0", cursor:"pointer", borderRadius:6 }}>
                  <span style={{ width:20, fontFamily:"var(--font-display)", fontSize:16, color: i === 0 ? "#ffd700" : C.dim, fontWeight:700 }}>{i + 1}</span>
                  <Avatar name={r.name} src={r.avatar_url} size={28} />
                  <span style={{ flex:1, fontFamily:"var(--font-ui)", fontSize:14, color:C.text, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{r.name}</span>
                  <span style={{ fontFamily:"var(--font-ui)", fontSize:13, color:C.accent, fontWeight:600 }}>{r.finished}</span>
                </div>
              ))}
            </section>

            <section style={card} aria-label="Rating breakdown">
              <h2 style={h2}>How the club rates</h2>
              {(() => { const max = Math.max(1, ...s.rating_distribution.map(d => d.count)); return [...s.rating_distribution].reverse().map(d => (
                <Bar key={d.stars} label={`${d.stars} ${d.stars === 1 ? "star" : "stars"}`} value={d.count} max={max} color="#e6c34d" />
              )); })()}
            </section>

            <section style={card} aria-label="Top rated books">
              <h2 style={{ ...h2, display:"flex", alignItems:"center", gap:6 }}><Trophy size={13} aria-hidden="true" /> Highest rated <span style={{ textTransform:"none", letterSpacing:0, fontWeight:400 }}>(2+ ratings)</span></h2>
              {s.top_rated.length === 0 && <div style={{ color:C.dim, fontStyle:"italic" }}>Needs a book with at least two ratings</div>}
              {s.top_rated.map(b => (
                <div key={b.id} style={{ display:"flex", justifyContent:"space-between", gap:10, padding:"6px 0" }}>
                  <div style={{ minWidth:0 }}>
                    <div style={{ fontFamily:"var(--font-display)", fontSize:14, color:C.text, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{b.title}</div>
                    {b.author && <div style={{ fontFamily:"var(--font-body)", fontSize:13, color:C.muted, fontStyle:"italic" }}>{b.author}</div>}
                  </div>
                  <div style={{ fontFamily:"var(--font-ui)", fontSize:13, color:C.accent, textAlign:"right", flexShrink:0 }}>{b.avg.toFixed(1)}★<br /><span style={{ fontSize:11, color:C.dim }}>{b.reviews} ratings</span></div>
                </div>
              ))}
            </section>

            <section style={card} aria-label="Most reviewed books">
              <h2 style={{ ...h2, display:"flex", alignItems:"center", gap:6 }}><MessageCircle size={13} aria-hidden="true" /> Most reviewed</h2>
              {s.most_reviewed.length === 0 && <div style={{ color:C.dim, fontStyle:"italic" }}>No reviews yet</div>}
              {s.most_reviewed.map(b => (
                <div key={b.id} style={{ display:"flex", justifyContent:"space-between", gap:10, padding:"6px 0" }}>
                  <div style={{ fontFamily:"var(--font-display)", fontSize:14, color:C.text, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{b.title}</div>
                  <div style={{ fontFamily:"var(--font-ui)", fontSize:13, color:C.accent, flexShrink:0 }}>{b.reviews}</div>
                </div>
              ))}
            </section>

            <section style={card} aria-label="Spiciest books">
              <h2 style={h2}>Spiciest books</h2>
              {(s.spiciest || []).length === 0 && <div style={{ color:C.dim, fontStyle:"italic" }}>No heat ratings yet. Be the first to blush</div>}
              {(s.spiciest || []).map(b => (
                <div key={b.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:10, padding:"6px 0" }}>
                  <div style={{ minWidth:0 }}>
                    <div style={{ fontFamily:"var(--font-display)", fontSize:14, color:C.text, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{b.title}</div>
                    {b.author && <div style={{ fontFamily:"var(--font-body)", fontSize:13, color:C.muted, fontStyle:"italic" }}>{b.author}</div>}
                  </div>
                  <div style={{ textAlign:"right", flexShrink:0 }}>
                    <SpiceRating value={b.avg} size={14} />
                    <div style={{ fontFamily:"var(--font-ui)", fontSize:11.5, color:C.dim, marginTop:2 }}>{b.avg.toFixed(1)} · {b.ratings} {b.ratings === 1 ? "rating" : "ratings"}</div>
                  </div>
                </div>
              ))}
            </section>

            {s.top_genres.length > 0 && (
              <section style={card} aria-label="Most common genres">
                <h2 style={h2}>Most common genres</h2>
                {(() => { const max = s.top_genres[0].count; return s.top_genres.map(g => <Bar key={g.genre} label={g.genre} value={g.count} max={max} />); })()}
              </section>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
