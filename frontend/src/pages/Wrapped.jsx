import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, BookCheck, FileText } from "lucide-react";
import { useTheme, useAuth } from "../App";
import { coverSrc } from "../api";
import { useWrapped } from "../hooks/queries";
import useIsMobile from "../hooks/useIsMobile";
import { clickable } from "../lib/a11y";
import { Avatar, StarRating } from "../components/ui";
import SpiceRating from "../components/Spice";
import { EmptyState, ErrorState } from "../components/StateMessage";
import { ListSkeleton } from "../components/Skeleton";
import WrappedShare from "../components/WrappedShare";

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const dayText = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" });

// "Your year in books" — one member's finished books for a year, told as a few big cards.
export default function Wrapped() {
  const { C } = useTheme();
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const nav = useNavigate();
  const { id: routeId } = useParams();
  const [sp, setSp] = useSearchParams();
  const id = routeId || user.id;
  const year = sp.get("year") ? Number(sp.get("year")) : undefined;
  const q = useWrapped(id, year);
  const w = q.data;

  const card = { background: C.card, border: `1px solid ${C.border}`, borderRadius: 14, padding: isMobile ? "22px 18px" : "28px 30px" };
  const eyebrow = { fontFamily: "var(--font-ui)", fontSize: 12, fontWeight: 600, letterSpacing: 1.5, color: C.dim, textTransform: "uppercase", marginBottom: 10 };
  const big = { fontFamily: "var(--font-display)", fontWeight: 900, color: C.accent, lineHeight: 1 };
  const bookLine = (b) => ({ ...clickable(() => nav(`/book/${b.id}`), `Open ${b.title}`), style: { display: "flex", gap: 14, alignItems: "center", cursor: "pointer", borderRadius: 8 } });

  const Cover = ({ b, w: width = 64 }) => (b.cover_url
    ? <img src={coverSrc(b.cover_url)} alt="" loading="lazy" style={{ width, aspectRatio: "2 / 3", objectFit: "cover", borderRadius: 4, boxShadow: "0 6px 12px -4px #000c", flexShrink: 0 }} />
    : <div aria-hidden="true" style={{ width, aspectRatio: "2 / 3", background: C.border, borderRadius: 4, flexShrink: 0 }} />);
  const Title = ({ b }) => (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 600, color: C.text, lineHeight: 1.25 }}>{b.title}</div>
      {b.author && <div style={{ fontFamily: "var(--font-body)", fontSize: 15, color: C.muted, fontStyle: "italic" }}>{b.author}</div>}
    </div>
  );

  return (
    <main id="main" style={{ maxWidth: 760, margin: "0 auto", padding: isMobile ? "16px 12px 48px" : "32px 24px 64px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 18, flexWrap: "wrap" }}>
        <Link to={w ? `/profile/${w.member.id}` : "/"} className="btn btn-ghost" style={{ textDecoration: "none" }}><ArrowLeft size={14} aria-hidden="true" /> Profile</Link>
        {w && w.years.length > 1 && (
          <label style={{ fontFamily: "var(--font-ui)", fontSize: 13, color: C.muted, display: "flex", alignItems: "center", gap: 8 }}>
            Year
            <select value={w.year} onChange={e => setSp({ year: e.target.value })} style={{ background: C.vdark, border: `1px solid ${C.border}`, borderRadius: 6, color: C.text, fontFamily: "var(--font-ui)", fontSize: 13, padding: "6px 10px" }}>
              {w.years.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </label>
        )}
      </div>

      {q.isLoading && <ListSkeleton rows={4} height={150} />}
      {q.isError && <ErrorState message={q.error?.message} onRetry={() => q.refetch()} retrying={q.isFetching} />}

      {w && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <section style={{ ...card, textAlign: "center", padding: isMobile ? "30px 18px" : "40px 30px" }}>
            <div style={{ display: "flex", justifyContent: "center", marginBottom: 12 }}><Avatar name={w.member.name} src={w.member.avatar_url} size={64} /></div>
            <h1 style={{ fontFamily: "var(--font-display)", fontSize: isMobile ? 26 : 32, fontWeight: 900, fontStyle: "italic", color: C.text }}>{w.member.name}’s {w.year} in books</h1>
            {w.finished === 0 ? (
              <EmptyState title={`No finished books dated ${w.year} yet`} hint="Mark a book as finished (with a date) and it lands here" />
            ) : (
              <div style={{ display: "flex", justifyContent: "center", gap: isMobile ? 28 : 56, marginTop: 22, flexWrap: "wrap" }}>
                <div><div style={{ ...big, fontSize: isMobile ? 58 : 72 }}>{w.finished}</div><div style={{ ...eyebrow, marginTop: 8, marginBottom: 0, display: "flex", gap: 6, justifyContent: "center", alignItems: "center" }}><BookCheck size={14} aria-hidden="true" /> {w.finished === 1 ? "book finished" : "books finished"}</div></div>
                {w.pages > 0 && <div><div style={{ ...big, fontSize: isMobile ? 58 : 72 }}>{w.pages.toLocaleString()}</div><div style={{ ...eyebrow, marginTop: 8, marginBottom: 0, display: "flex", gap: 6, justifyContent: "center", alignItems: "center" }}><FileText size={14} aria-hidden="true" /> pages</div></div>}
              </div>
            )}
          </section>

          {w.finished > 0 && (
            <>
              <section style={card} aria-label="Books finished per month">
                <div style={eyebrow}>Month by month</div>
                {w.busiest_month && <div style={{ fontFamily: "var(--font-display)", fontSize: 22, color: C.text, marginBottom: 14 }}>Your busiest month was <span style={{ color: C.accent }}>{MONTHS[w.busiest_month.month - 1]}</span> — {w.busiest_month.finished} {w.busiest_month.finished === 1 ? "book" : "books"}.</div>}
                <div style={{ display: "flex", alignItems: "flex-end", gap: isMobile ? 4 : 8, height: 110 }} role="img" aria-label={w.by_month.map(m => `${MONTHS[m.month - 1]}: ${m.finished}`).join(", ")}>
                  {(() => { const max = Math.max(1, ...w.by_month.map(m => m.finished)); return w.by_month.map(m => (
                    <div key={m.month} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%", gap: 4 }}>
                      <span style={{ fontFamily: "var(--font-ui)", fontSize: 11, color: C.muted }}>{m.finished || ""}</span>
                      <div style={{ width: "100%", height: `${(m.finished / max) * 70}%`, minHeight: m.finished ? 4 : 2, background: m.finished ? `linear-gradient(180deg,${C.accent},${C.accent2})` : C.border, borderRadius: "3px 3px 0 0" }} />
                      <span style={{ fontFamily: "var(--font-ui)", fontSize: isMobile ? 9 : 11, color: C.dim }}>{MONTHS[m.month - 1].slice(0, isMobile ? 1 : 3)}</span>
                    </div>
                  )); })()}
                </div>
              </section>

              {w.top_rated.length > 0 && (
                <section style={card} aria-label="Your top rated books">
                  <div style={eyebrow}>Your top rated</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    {w.top_rated.map(b => (
                      <div key={b.id} {...bookLine(b)}><Cover b={b} /><div><Title b={b} /><div style={{ marginTop: 6 }}><StarRating value={b.rating} size={16} /></div></div></div>
                    ))}
                  </div>
                </section>
              )}

              {w.spiciest && (
                <section style={card} aria-label="Your spiciest read">
                  <div style={eyebrow}>Your spiciest read</div>
                  <div {...bookLine(w.spiciest)}><Cover b={w.spiciest} w={72} /><div><Title b={w.spiciest} /><div style={{ marginTop: 8 }}><SpiceRating value={w.spiciest.spice} size={20} /></div></div></div>
                </section>
              )}

              {w.top_genres.length > 0 && (
                <section style={card} aria-label="Your favourite genres">
                  <div style={eyebrow}>What you read most</div>
                  {(() => { const max = w.top_genres[0].count; return w.top_genres.map((g, i) => (
                    <div key={g.genre} style={{ marginBottom: 12 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontFamily: i === 0 ? "var(--font-display)" : "var(--font-ui)", fontSize: i === 0 ? 22 : 14, color: i === 0 ? C.accent : C.text, marginBottom: 6 }}><span>{g.genre}</span><span style={{ fontFamily: "var(--font-ui)", fontSize: 13, color: C.muted }}>{g.count}</span></div>
                      <div style={{ height: 8, background: C.vdark, borderRadius: 4 }}><div style={{ height: "100%", width: `${(g.count / max) * 100}%`, background: C.accent2, borderRadius: 4 }} /></div>
                    </div>
                  )); })()}
                </section>
              )}

              {(w.longest || w.first) && (
                <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 16 }}>
                  {w.longest && <section style={card}><div style={eyebrow}>Longest read</div><div {...bookLine(w.longest)}><Cover b={w.longest} w={56} /><div><Title b={w.longest} /><div style={{ fontFamily: "var(--font-ui)", fontSize: 13, color: C.accent, marginTop: 4 }}>{w.longest.pages.toLocaleString()} pages</div></div></div></section>}
                  {w.shortest && w.shortest.id !== w.longest?.id && <section style={card}><div style={eyebrow}>Quickest read</div><div {...bookLine(w.shortest)}><Cover b={w.shortest} w={56} /><div><Title b={w.shortest} /><div style={{ fontFamily: "var(--font-ui)", fontSize: 13, color: C.accent, marginTop: 4 }}>{w.shortest.pages.toLocaleString()} pages</div></div></div></section>}
                  {w.first && <section style={card}><div style={eyebrow}>First finish · {dayText(w.first.on)}</div><div {...bookLine(w.first)}><Cover b={w.first} w={56} /><Title b={w.first} /></div></section>}
                  {w.last && w.last.id !== w.first?.id && <section style={card}><div style={eyebrow}>Latest finish · {dayText(w.last.on)}</div><div {...bookLine(w.last)}><Cover b={w.last} w={56} /><Title b={w.last} /></div></section>}
                </div>
              )}

              <section style={{ ...card, display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 18 }} aria-label="More numbers">
                {[["Reviews written", w.reviews_written], ["Average rating you gave", w.avg_rating != null ? `${w.avg_rating.toFixed(1)}★` : "—"], ["Books of the Month read", w.botm_read], ["Books you set down", w.dnf]].map(([label, val]) => (
                  <div key={label}><div style={{ ...big, fontSize: 34 }}>{val}</div><div style={{ fontFamily: "var(--font-ui)", fontSize: 12.5, color: C.muted, marginTop: 6 }}>{label}</div></div>
                ))}
              </section>

              {w.member.id === user.id && <WrappedShare key={`${w.member.id}-${w.year}`} w={w} card={card} eyebrow={eyebrow} />}
            </>
          )}
        </div>
      )}
    </main>
  );
}
