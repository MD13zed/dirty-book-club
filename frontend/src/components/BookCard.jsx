import { useState, useEffect } from "react";
import { useTheme } from "../App";
import { Avatar, genreColor, STATUS_COLORS } from "./ui";
import { coverSrc } from "../api";
import { clickable } from "../lib/a11y";
import { avoidHits } from "../lib/avoid";
import { Vote, AlertTriangle, Trophy } from "lucide-react";
import SpiceRating, { spiceAverage } from "./Spice";

function fmtDate(d) {
  if (!d) return null;
  try {
    const s = typeof d === "object" ? d.toISOString().slice(0,10) : String(d).slice(0,10);
    const dt = new Date(s + "T12:00:00");
    if (isNaN(dt)) return null;
    return dt.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  } catch { return null; }
}

function twDismissKey(userId, bookId) { return `tw_dismissed_${userId}_${bookId}`; }

// A book standing on the shelf: the whole cover sits on a ledge (see .ledge in styles.css) and the details hang below it.
export default function BookCard({ book, reviews = [], myProgress, currentUser, onClick, onNominate, isNominated }) {
  const { C }  = useTheme();
  const [showTw,     setShowTw]     = useState(false);
  const [twDismissed, setTwDismissed] = useState(false);

  useEffect(() => {
    if (!currentUser?.id || !book.id) return;
    if (localStorage.getItem(twDismissKey(currentUser.id, book.id)) === "1") setTwDismissed(true);
  }, [currentUser?.id, book.id]);

  const dismissTw = (e) => { e.stopPropagation(); localStorage.setItem(twDismissKey(currentUser.id, book.id), "1"); setTwDismissed(true); setShowTw(false); };
  const undismissTw = (e) => { e.stopPropagation(); localStorage.removeItem(twDismissKey(currentUser.id, book.id)); setTwDismissed(false); };

  const rated    = reviews.filter(r => r.rating > 0);
  const avg      = rated.length ? rated.reduce((s, r) => s + r.rating, 0) / rated.length : 0;
  const spiceAvg = spiceAverage(reviews);
  const genres   = book.genres || [];
  const tws      = book.trigger_warnings || [];
  const hits     = avoidHits(book, currentUser);          // tags from the member's own "avoid" list
  const isBotm   = !!book.botm_month;
  const mainColor = genres.length ? genreColor(genres[0]) : C.dim;
  const pct = myProgress?.current_page && myProgress?.total_pages ? Math.min(100, Math.round((myProgress.current_page / myProgress.total_pages) * 100)) : null;
  const ui = { fontFamily: "var(--font-ui)" };

  return (
    <article style={{ display: "flex", flexDirection: "column", minWidth: 0, height: "100%" }}>
      {/* Cover — always the full 2:3 cover, never cropped to a strip */}
      <div style={{ position: "relative" }}>
        <button type="button" onClick={() => onClick(book)} aria-label={`Open ${book.title}`}
          className="shelf-cover" style={{ aspectRatio: "2 / 3", border: isBotm ? "2px solid #d4af37" : "none" }}>
          {book.cover_url
            ? <img src={coverSrc(book.cover_url)} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
            : <div style={{ width: "100%", height: "100%", background: `linear-gradient(160deg,${mainColor}44,${mainColor}14)`, display: "flex", alignItems: "center", justifyContent: "center", padding: 14, boxSizing: "border-box" }}>
                <span style={{ fontFamily: "var(--font-display)", fontStyle: "italic", fontSize: 17, color: C.muted, textAlign: "center", lineHeight: 1.25 }}>{book.title}</span>
              </div>}
        </button>
        <div className="ledge" aria-hidden="true" />
      </div>

      {/* Details */}
      <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 3, flex: 1 }}>
        {isBotm && (
          <div style={{ ...ui, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, color: "#e6c34d", display: "flex", alignItems: "center", gap: 5, marginBottom: 2 }}>
            <Trophy size={12} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span>BOTM · {book.botm_month}</span>
          </div>
        )}
        <div {...clickable(() => onClick(book), `Open ${book.title}`)} style={{ cursor: "pointer", borderRadius: 3 }}>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 16, fontWeight: 600, color: C.text, lineHeight: 1.25, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "anywhere" }}>{book.title}</div>
          {book.author && <div style={{ ...ui, fontSize: 13, color: C.muted, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{book.author}</div>}
          {book.series && <div style={{ ...ui, fontSize: 12.5, color: C.accent, marginTop: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{book.series}</div>}
        </div>

        {genres.length > 0 && (
          <div style={{ ...ui, fontSize: 12.5, color: C.muted, display: "flex", alignItems: "center", gap: 6, overflow: "hidden", whiteSpace: "nowrap" }}>
            <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: "50%", background: mainColor, flexShrink: 0 }} />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{genres[0]}</span>
            {genres.length > 1 && <span style={{ color: C.dim, flexShrink: 0 }}>+{genres.length - 1}</span>}
          </div>
        )}

        {hits.length > 0 && (
          <div role="note" style={{ ...ui, fontSize: 12, fontWeight: 600, color: "#ff8a8a", background: "#c0404022", border: "1px solid #c0404055", borderRadius: 6, padding: "4px 8px", marginTop: 4, display: "flex", gap: 6, alignItems: "flex-start" }}>
            <AlertTriangle size={13} aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }} />
            <span>Contains: {hits.slice(0, 2).join(", ")}{hits.length > 2 ? ` +${hits.length - 2}` : ""}</span>
          </div>
        )}

        {/* Spice (club average) and stars */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
          <SpiceRating value={spiceAvg} size={15} />
          <span style={{ ...ui, fontSize: 12.5, color: C.muted, marginLeft: "auto", whiteSpace: "nowrap" }}>
            {rated.length ? <><span aria-hidden="true">★</span> {avg.toFixed(1)} ({rated.length})<span className="sr-only"> stars from {rated.length} reviews</span></> : "Not rated"}
          </span>
        </div>

        {/* Who reviewed it */}
        {reviews.length > 0 && (
          <div style={{ display: "flex", gap: 4, alignItems: "center", marginTop: 4 }}>
            {reviews.slice(0, 5).map(r => <span key={r.member_id} title={r.member_name}><Avatar name={r.member_name} src={r.member_avatar} size={20} /></span>)}
            {reviews.length > 5 && <span style={{ ...ui, fontSize: 11.5, color: C.dim }}>+{reviews.length - 5}</span>}
          </div>
        )}

        {/* Your own progress */}
        {myProgress && myProgress.status !== "want_to_read" && (
          <div style={{ ...ui, fontSize: 12.5, fontWeight: 500, marginTop: 4, color: STATUS_COLORS[myProgress.status] }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: "50%", background: STATUS_COLORS[myProgress.status] }} />
              {myProgress.status === "reading" && (pct !== null ? `Reading · ${pct}%` : "Reading")}
              {myProgress.status === "finished" && `Finished${fmtDate(myProgress.finished_at) ? ` · ${fmtDate(myProgress.finished_at)}` : ""}`}
              {myProgress.status === "dnf" && `Did not finish${pct !== null ? ` · ${pct}%` : ""}`}
            </span>
            {myProgress.status === "reading" && pct !== null && (
              <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Your reading progress" style={{ height: 3, background: C.border, borderRadius: 2, marginTop: 5 }}>
                <div style={{ height: "100%", width: `${pct}%`, background: STATUS_COLORS.reading, borderRadius: 2 }} />
              </div>
            )}
          </div>
        )}

        {/* Trigger warnings (still one tap away, and can be hidden for good) */}
        {tws.length > 0 && (
          <div style={{ marginTop: 4 }}>
            {twDismissed ? (
              <button type="button" onClick={undismissTw} style={{ ...ui, background: "transparent", border: "none", color: C.dim, fontSize: 11.5, padding: 0, textDecoration: "underline" }}>
                Trigger warnings hidden — show
              </button>
            ) : (
              <>
                <button type="button" aria-expanded={showTw} onClick={e => { e.stopPropagation(); setShowTw(v => !v); }}
                  style={{ ...ui, background: "transparent", border: "1px solid #c0404066", borderRadius: 20, color: "#e06060", fontSize: 11.5, padding: "2px 9px", display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <AlertTriangle size={11} aria-hidden="true" /> {showTw ? "Hide" : "Show"} TW ({tws.length})
                </button>
                {showTw && (
                  <div style={{ marginTop: 6 }}>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 6 }}>
                      {tws.map(t => <span key={t} style={{ ...ui, fontSize: 11.5, color: "#e06060", background: "#c0404022", padding: "2px 8px", borderRadius: 20, border: "1px solid #c0404044" }}>{t}</span>)}
                    </div>
                    <button type="button" onClick={dismissTw} style={{ ...ui, background: "transparent", border: "none", color: C.dim, fontSize: 11.5, padding: 0, textDecoration: "underline" }}>don’t show again</button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {(onNominate || isNominated) && (
          <div style={{ marginTop: "auto", paddingTop: 10 }}>      {/* pinned to the bottom, so every card in a row lines up */}
            {isNominated
              ? <span style={{ ...ui, fontSize: 12.5, color: C.accent, display: "inline-flex", alignItems: "center", gap: 5 }}><Vote size={13} aria-hidden="true" /> Nominated</span>
              : <button type="button" onClick={e => { e.stopPropagation(); onNominate(); }}
                  style={{ ...ui, background: "transparent", border: "none", color: C.dim, fontSize: 12.5, padding: "2px 0", textDecoration: "underline", textUnderlineOffset: 3 }}>
                  Nominate for BOTM
                </button>}
          </div>
        )}
      </div>
    </article>
  );
}
