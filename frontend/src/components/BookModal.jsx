import { useState, useEffect, useRef } from "react";

import { useNavigate } from "react-router-dom";
import { useTheme, useAuth } from "../App";
import { DateField, StarRating, Avatar, genreColor, ProgressBar, STATUS_LABELS, STATUS_COLORS, GenrePicker, TwPicker, StatusLabel } from "./ui";
import { api, coverSrc } from "../api";
import { EyeOff, BookMarked, Skull, AlertTriangle } from "lucide-react";
import useIsMobile from "../hooks/useIsMobile";
import useModalA11y from "../hooks/useModalA11y";
import ReviewText from "./ReviewText";
import SpiceRating, { spiceAverage } from "./Spice";
import { clickable } from "../lib/a11y";
import { avoidHits } from "../lib/avoid";
import { wrapSelectionAsSpoiler } from "../lib/spoilers";

const INP = (C) => ({ width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:3, color:C.text, fontFamily:"'EB Garamond',serif", fontSize:15, padding:"7px 11px", outline:"none", boxSizing:"border-box" });

function fmtDate(d) {
  if (!d) return null;
  try {
    const s = typeof d === "object" ? d.toISOString().slice(0,10) : String(d).slice(0,10);
    const dt = new Date(s + "T12:00:00");
    if (isNaN(dt)) return null;
    return dt.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  } catch { return null; }
}

// ── DNF members section ───────────────────────────────────────────────────────
function DnfMembersSection({ dnfRows, C, onClose, navigate, meId }) {
  const [openIds, setOpenIds] = useState(new Set());
  const toggle = (id) => setOpenIds(s => {
    const n = new Set(s);
    n.has(id) ? n.delete(id) : n.add(id);
    return n;
  });
  return (
    <div>
      <div style={{ fontFamily:"var(--font-ui)", fontSize:11, color:"#904040", marginBottom:10, letterSpacing:1, display:"flex", alignItems:"center", gap:5 }}><Skull size={13} aria-hidden="true" /> DID NOT FINISH</div>
      <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
        {dnfRows.map(p => (
          <div key={p.member_id} style={{ background:"#c0404011", border:"1px solid #90404033", borderRadius:6, padding:"10px 14px" }}>
            <div style={{ display:"flex", alignItems:"center", gap:8, justifyContent:"space-between" }}>
              <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                <Avatar name={p.member_name} src={p.member_avatar} size={24} />
                <span {...clickable(() => { onClose(); navigate(`/profile/${p.member_id}`); }, `View ${p.member_name}'s profile`)}
                  style={{ fontFamily:"var(--font-ui)", fontSize:12, color:C.accent, cursor:"pointer", textDecoration:"underline", textDecorationStyle:"dotted" }}>
                  {p.member_name}{p.member_id === meId ? " (you)" : ""}
                </span>
              </div>
              {p.dnf_reason && (
                <button onClick={() => toggle(p.member_id)}
                  style={{ background:"transparent", border:"1px solid #90404055", borderRadius:20, color:"#c06060", fontFamily:"var(--font-ui)", fontSize:10, padding:"2px 10px", cursor:"pointer" }}>
                  {openIds.has(p.member_id) ? "hide reason ▲" : "why? ▼"}
                </button>
              )}
              {!p.dnf_reason && (
                <span style={{ fontFamily:"var(--font-ui)", fontSize:10, color:"#904040", opacity:0.5 }}>no reason left</span>
              )}
            </div>
            {p.dnf_reason && openIds.has(p.member_id) && (
              <div style={{ fontFamily:"'EB Garamond',serif", fontSize:14, color:"#c06060", fontStyle:"italic", marginTop:8, paddingTop:8, borderTop:"1px solid #90404033", lineHeight:1.5 }}>
                “{p.dnf_reason}”
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function BookModal({ book: initialBook, allReviews, onClose, onBookUpdated, onBookDeleted, onReviewSaved, onProgressSaved }) {
  const { C }    = useTheme();
  const { user } = useAuth();
  const navigate = useNavigate();
  const isMobile = useIsMobile();

  const [book, setBook]           = useState(initialBook);
  const [reviews, setReviews]     = useState(allReviews || []);
  const [progress, setProgress]   = useState(null);
  const [allProgress, setAllProgress] = useState([]);
  const [myRating, setMyRating]   = useState(0);
  const [myNotes,  setMyNotes]    = useState("");
  const [mySpice,  setMySpice]    = useState(0);
  const [saved,    setSaved]      = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [confirmDelReview, setConfirmDelReview] = useState(false);
  const [progressToast, setProgressToast] = useState(null);
  const [editing,  setEditing]    = useState(false);
  const [editForm, setEditForm]   = useState({
    title:            book.title,
    author:           book.author||"",
    series:           book.series||"",
    date_read:        book.date_read ? String(book.date_read).slice(0,10) : "",
    genres:           book.genres||[],
    trigger_warnings: book.trigger_warnings||[],
    cover_url:        book.cover_url||"",
    total_pages:      book.total_pages||"",
  });
  const [coverFile, setCoverFile] = useState(null);
  const [tab, setTab]             = useState("reviews");
  const [showTw, setShowTw]       = useState(false);
  const [dnfReason, setDnfReason] = useState("");
  const [finishedAt, setFinishedAt] = useState("");

  const genres = book.genres || [];
  const tws    = book.trigger_warnings || [];
  const hits   = avoidHits(book, user);

  // Escape to close, Tab stays inside, page behind can't scroll, focus returns to the card on close
  const dialogRef = useModalA11y(onClose);
  const notesRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;                 // always the latest onClose, without re-running the effect below
  const [postToDiscord, setPostToDiscord] = useState(true);

  // Mobile back button — push a history entry when modal opens so the back
  // button closes the modal instead of exiting the site/PWA
  useEffect(() => {
    window.history.pushState({ modal: true }, "", `/book/${book.id}`);    // the address bar becomes a shareable link to this book
    const handlePop = () => closeRef.current();
    window.addEventListener("popstate", handlePop);
    return () => {
      window.removeEventListener("popstate", handlePop);
      // If closed via button/Escape (not back button), pop the entry we pushed
      if (window.history.state?.modal) {
        window.history.back();
      }
    };
    // The modal is created for one book, so its id never changes during its life.
  }, [book.id]);

  // Runs once when the modal opens: fills the form from your existing review and loads reading progress.
  // (Re-running on every change would overwrite what you're typing.)
  useEffect(() => {
    const myReview = reviews.find(r => r.member_id === user?.id);
    if (myReview) { setMyRating(myReview.rating); setMyNotes(myReview.notes||""); setMySpice(myReview.spice||0); }
    api.getProgress(book.id).then(rows => {
      setAllProgress(rows);
      const mine = rows.find(r => r.member_id === user?.id);
      if (mine) { setProgress(mine); setDnfReason(mine.dnf_reason||""); setFinishedAt(mine.finished_at ? String(mine.finished_at).slice(0,10) : ""); }
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveReview = async () => {
    setSaving(true);
    try {
      // Discord only hears about a review the first time it's written; the checkbox lets you keep a new one quiet
      await api.saveReview({ book_id:book.id, rating:myRating, notes:myNotes, spice: mySpice || null, silent: !postToDiscord });
      const fresh = await api.getReviews(book.id);
      setReviews(fresh);
      onReviewSaved?.(book.id, fresh);
      const updatedBook = await api.getBook(book.id);
      setBook(updatedBook);
      onBookUpdated?.(updatedBook);
      setSaved(true); setTimeout(() => setSaved(false), 1500);
    } finally { setSaving(false); }
  };

  const deleteReview = async () => {
    setSaving(true);
    try {
      await api.deleteReview(book.id);
      setMyRating(0); setMyNotes(""); setMySpice(0);
      const fresh = await api.getReviews(book.id);
      setReviews(fresh);
      onReviewSaved?.(book.id, fresh);
      const updatedBook = await api.getBook(book.id);
      setBook(updatedBook);
      onBookUpdated?.(updatedBook);
    } finally { setSaving(false); }
  };

  const STATUS_TOAST = { want_to_read:"Want to read", reading:"Now reading", finished:"Marked finished", dnf:"Marked DNF" };

  // For buttons that don't have their own error handling: a failed save shows a message instead of failing silently
  const showSaveError = () => { setProgressToast("Couldn't save — please try again"); setTimeout(() => setProgressToast(null), 3000); };
  const saveProgressSafe = (updates) => saveProgress(updates).catch(showSaveError);

  const saveProgress = async (updates) => {
    const p = { book_id:book.id, ...(progress||{}), ...updates };
    const saved = await api.saveProgress(p);
    setProgress(saved);
    onProgressSaved?.(saved);
    api.getProgress(book.id).then(setAllProgress).catch(() => {});
    if (isMobile && updates.status) {
      setProgressToast(STATUS_TOAST[updates.status] || "Saved");
      setTimeout(() => setProgressToast(null), 2000);
    }
  };

  // ── Page-number boxes ──────────────────────────────────────────────────────
  // Typing used to save on every keystroke (typing "250" = 3 saves + 3 reloads, and stale
  // responses could flicker the number back). Now the box keeps its own text and saves once —
  // 0.7s after you stop typing, or immediately when you leave the box.
  const [curPageIn, setCurPageIn] = useState("");
  const [totPageIn, setTotPageIn] = useState("");
  const pageTimer = useRef(null);
  const pageFocused = useRef(false);

  useEffect(() => {
    if (pageFocused.current) return;   // never overwrite what someone is typing
    setCurPageIn(String(progress?.current_page ?? 0));
    setTotPageIn(String(progress?.total_pages || book.total_pages || ""));
  }, [progress?.current_page, progress?.total_pages, book.total_pages]);

  const pageValue = (field, text) => {
    const n = parseInt(text, 10);
    return field === "current_page" ? (n >= 0 ? n : 0) : (n > 0 ? n : null);
  };
  const savePage = (field, text) => {
    const val  = pageValue(field, text);
    const prev = field === "current_page" ? (progress?.current_page ?? 0) : (progress?.total_pages ?? null);
    if (val === prev) return;
    saveProgress({ [field]: val }).catch(showSaveError);
  };
  const onPageType = (field, setter) => (e) => {
    const text = e.target.value;
    setter(text);
    clearTimeout(pageTimer.current);
    pageTimer.current = setTimeout(() => savePage(field, text), 700);
  };
  const onPageBlur = (field, text) => {
    clearTimeout(pageTimer.current);
    pageFocused.current = false;
    savePage(field, text);
  };
  useEffect(() => () => clearTimeout(pageTimer.current), []);

  const [dnfState, setDnfState] = useState(""); // "", "saving", "saved", or an error message
  const saveDnfReason = async () => {
    setDnfState("saving");
    try {
      await saveProgress({ status:"dnf", dnf_reason: dnfReason.trim() || null });
      setDnfState("saved");
      setTimeout(() => setDnfState(s => s === "saved" ? "" : s), 2500);
    } catch (e) {
      setDnfState(`Couldn't save: ${e.message || "try again"}`);
    }
  };

  const saveEdit = async () => {
    let cover_url = editForm.cover_url;
    if (coverFile) { const r = await api.uploadCover(coverFile); cover_url = r.url; }
    const updated = await api.updateBook(book.id, {
      ...editForm,
      cover_url,
      total_pages: editForm.total_pages ? parseInt(editForm.total_pages) : null,
    });
    setBook(updated);
    setEditing(false);
    onBookUpdated?.(updated);
  };

  const others = reviews.filter(r => r.member_id !== user?.id);
  const avg    = reviews.filter(r=>r.rating>0).reduce((s,r,_,a)=>s+r.rating/a.length,0);

  const tabStyle = (t) => ({
    fontFamily:"var(--font-ui)", fontSize:12, padding:"6px 14px", cursor:"pointer", border:"none",
    background:tab===t?C.accent2:"transparent", color:tab===t?C.bg:C.dim, borderRadius:3, transition:"all 0.15s"
  });

  return (
    <div onClick={onClose} style={{ position:"fixed", inset:0, background:"#00000099", zIndex:100, display:"flex", alignItems: isMobile ? "flex-end" : "flex-start", justifyContent:"center", padding: isMobile ? "0" : "12px 8px", overflowY: isMobile ? "hidden" : "auto" }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={book.title} onClick={e=>e.stopPropagation()} style={{ background:`linear-gradient(160deg,${C.card},${C.card2})`, border:`1px solid ${C.border}`, borderLeft: isMobile ? "none" : `5px solid ${genres.length?genreColor(genres[0]):C.dim}`, borderTop: isMobile ? `4px solid ${genres.length?genreColor(genres[0]):C.dim}` : "none", borderRadius: isMobile ? "16px 16px 0 0" : 6, maxWidth: isMobile ? "100%" : 560, width:"100%", boxShadow:"0 20px 60px #00000099", overflowY:"auto", maxHeight: isMobile ? "92dvh" : "none", paddingBottom: isMobile ? "env(safe-area-inset-bottom)" : 0 }}>

        {isMobile && <div style={{ width:36, height:4, background:"#3d2f5e", borderRadius:2, margin:"10px auto 4px" }} />}
        {book.cover_url && (
          <div style={{ position:"relative", width:"100%", background:C.bg, display:"flex", justifyContent:"center", overflow:"hidden" }}>
            {/* blurred copy fills the side bars so the full (uncropped) cover sits on a matching backdrop */}
            <img src={coverSrc(book.cover_url)} alt="" aria-hidden="true" style={{ position:"absolute", inset:0, width:"100%", height:"100%", objectFit:"cover", filter:"blur(24px) brightness(0.45)", transform:"scale(1.2)" }} />
            <img src={coverSrc(book.cover_url)} alt={book.title} style={{ position:"relative", display:"block", width:"auto", maxWidth:"100%", maxHeight: isMobile ? "46dvh" : 420, objectFit:"contain" }} />
          </div>
        )}

        <div style={{ padding:"28px 24px", display:"flex", flexDirection:"column", gap:14 }}>
          {hits.length > 0 && (
            <div role="note" style={{ background:"#c0404022", border:"1px solid #c0404066", borderRadius:8, padding:"10px 12px", fontFamily:"var(--font-ui)", fontSize:13, color:"#ff9a9a", display:"flex", gap:8, alignItems:"flex-start" }}>
              <AlertTriangle size={15} aria-hidden="true" style={{ flexShrink:0, marginTop:1 }} />
              <span>Heads up — this book has content on your avoid list: <strong>{hits.join(", ")}</strong>.</span>
            </div>
          )}

          {/* Edit form */}
          {editing ? (
            <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
              <input value={editForm.title}  onChange={e=>setEditForm(f=>({...f,title:e.target.value}))}  placeholder="Title"  style={INP(C)} />
              <input value={editForm.author} onChange={e=>setEditForm(f=>({...f,author:e.target.value}))} placeholder="Author" style={INP(C)} />
              <input value={editForm.series} onChange={e=>setEditForm(f=>({...f,series:e.target.value}))} placeholder="Series" style={INP(C)} />
              <div style={{ display:"flex", gap:10 }}>
                <div style={{ flex:1 }}>
                  <label style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer, display:"block", marginBottom:3 }}>DATE READ</label>
                  <DateField C={C} value={editForm.date_read} onChange={v=>setEditForm(f=>({...f,date_read:v}))} />
                </div>
                <div style={{ flex:1 }}>
                  <label style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer, display:"block", marginBottom:3 }}>TOTAL PAGES</label>
                  <input type="number" value={editForm.total_pages} onChange={e=>setEditForm(f=>({...f,total_pages:e.target.value}))} placeholder={book.total_pages ? `${book.total_pages} (book default)` : "e.g. 400"} style={INP(C)} />
                </div>
              </div>
              <input value={editForm.cover_url} onChange={e=>setEditForm(f=>({...f,cover_url:e.target.value}))} placeholder="Cover URL" style={INP(C)} />
              <input type="file" accept="image/*" onChange={e=>setCoverFile(e.target.files[0])} style={{ color:C.muted, fontFamily:"var(--font-ui)", fontSize:12 }} />
              <div>
                <label style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer, display:"block", marginBottom:6 }}>GENRES — up to 8</label>
                <GenrePicker value={editForm.genres} onChange={g=>setEditForm(f=>({...f,genres:g}))} />
              </div>
              <div>
                <label style={{ fontFamily:"var(--font-ui)", fontSize:11, color:"#c04040", display:"flex", alignItems:"center", gap:5, marginBottom:6 }}><AlertTriangle size={12} aria-hidden="true" /> TRIGGER WARNINGS</label>
                <TwPicker value={editForm.trigger_warnings} onChange={t=>setEditForm(f=>({...f,trigger_warnings:t}))} />
              </div>
              <div style={{ display:"flex", gap:8 }}>
                <button onClick={saveEdit} style={{ background:C.accent2, border:"none", borderRadius:3, color:C.bg, fontFamily:"'Playfair Display',serif", fontSize:13, fontWeight:700, padding:"7px 16px", cursor:"pointer" }}>Save</button>
                <button onClick={()=>setEditing(false)} style={{ background:"transparent", border:`1px solid ${C.border}`, borderRadius:3, color:C.dim, fontFamily:"var(--font-ui)", fontSize:12, padding:"7px 12px", cursor:"pointer" }}>Cancel</button>
              </div>
            </div>
          ) : (
            <div>
              <div style={{ fontFamily:"'Playfair Display',serif", fontSize:22, color:C.text, fontWeight:700, lineHeight:1.3 }}>{book.title}</div>
              {book.author && <div style={{ fontFamily:"'EB Garamond',serif", fontSize:15, color:C.muted, fontStyle:"italic" }}>by {book.author}</div>}
              {book.series && <div style={{ fontFamily:"var(--font-ui)", fontSize:12, color:C.accent2, display:"flex", alignItems:"center", gap:5 }}><BookMarked size={13} aria-hidden="true" /> {book.series}</div>}
              {book.total_pages && <div style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer, marginTop:2 }}>{book.total_pages} pages</div>}
              <div style={{ display:"flex", gap:8, flexWrap:"wrap", marginTop:8 }}>
                {genres.map(g=><span key={g} style={{ fontFamily:"var(--font-ui)", fontSize:12, color:genreColor(g), background:C.bg, padding:"2px 9px", borderRadius:20, border:`1px solid ${genreColor(g)}55` }}>{g}</span>)}
                {fmtDate(book.date_read) && <span style={{ fontFamily:"var(--font-ui)", fontSize:12, color:C.dimmer }}>Read {fmtDate(book.date_read)}</span>}
                {reviews.length > 0 && <span style={{ fontFamily:"var(--font-ui)", fontSize:12, color:C.dimmer }}>Club avg: {avg.toFixed(1)}★</span>}
                {spiceAverage(reviews) > 0 && <span style={{ display:"inline-flex", alignItems:"center", gap:6 }}><SpiceRating value={spiceAverage(reviews)} size={13} /><span style={{ fontFamily:"var(--font-ui)", fontSize:12, color:C.dimmer }}>{spiceAverage(reviews).toFixed(1)}</span></span>}
              </div>
              {/* TW toggle */}
              {tws.length > 0 && (
                <div style={{ marginTop:8 }}>
                  <button onClick={()=>setShowTw(v=>!v)} style={{ background:"transparent", border:"1px solid #c0404055", borderRadius:20, color:"#c04040", fontFamily:"var(--font-ui)", fontSize:11, padding:"3px 10px", cursor:"pointer" }}>
                    <AlertTriangle size={12} aria-hidden="true" style={{ verticalAlign:"-2px" }} /> {showTw?"Hide":"Show"} trigger warnings ({tws.length})
                  </button>
                  {showTw && (
                    <div style={{ marginTop:6, display:"flex", flexWrap:"wrap", gap:4 }}>
                      {tws.map(t=><span key={t} style={{ fontFamily:"var(--font-ui)", fontSize:11, color:"#e06060", background:"#c0404022", padding:"2px 9px", borderRadius:20, border:"1px solid #c0404044" }}>{t}</span>)}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Tabs */}
          <div style={{ display:"flex", gap:4, borderBottom:`1px solid ${C.border}`, paddingBottom:10 }}>
            <button style={tabStyle("reviews")}  onClick={()=>setTab("reviews")}>Reviews ({reviews.length})</button>
            <button style={tabStyle("progress")} onClick={()=>setTab("progress")}>My Progress</button>
          </div>

          {/* Reviews tab */}
          {tab === "reviews" && (
            <>
              <div style={{ background:C.vdark, border:`1px solid ${C.border}`, borderRadius:4, padding:"16px 18px" }}>
                <div style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.accent, marginBottom:8, letterSpacing:1 }}>MY REVIEW</div>
                <StarRating value={myRating} onChange={setMyRating} size={isMobile ? 32 : 22} />
                <div style={{ display:"flex", alignItems:"center", gap:10, marginTop:8 }}>
                  <span style={{ fontFamily:"var(--font-ui)", fontSize:12, fontWeight:600, letterSpacing:0.5, color:C.dim }}>SPICE</span>
                  <SpiceRating value={mySpice} onChange={setMySpice} size={isMobile ? 26 : 20} />
                </div>
                <textarea ref={notesRef} aria-label="Your review" value={myNotes} onChange={e=>setMyNotes(e.target.value)} placeholder="Your thoughts…" rows={3} maxLength={5000}
                  style={{ width:"100%", marginTop:10, background:C.bg, border:`1px solid ${C.border}`, borderRadius:3, color:C.text, fontFamily:"'EB Garamond',serif", fontSize:15, padding:"8px 12px", outline:"none", resize:"vertical", boxSizing:"border-box" }} />
                <div style={{ display:"flex", gap:12, marginTop:8, alignItems:"center", flexWrap:"wrap" }}>
                  <button type="button" className="btn btn-ghost" style={{ padding:"4px 10px", fontSize:12 }}
                    title="Hide the selected text behind a spoiler tag (||like this||)"
                    onClick={() => {
                      const el = notesRef.current; if (!el) return;
                      const r = wrapSelectionAsSpoiler(myNotes, el.selectionStart ?? myNotes.length, el.selectionEnd ?? myNotes.length);
                      setMyNotes(r.value);
                      requestAnimationFrame(() => { el.focus(); el.setSelectionRange(r.selectionStart, r.selectionEnd); });
                    }}>
                    <EyeOff size={13} aria-hidden="true" /> Spoiler
                  </button>
                  {!reviews.some(r => r.member_id === user?.id) && (
                    <label style={{ display:"flex", alignItems:"center", gap:6, fontFamily:"var(--font-ui)", fontSize:12, color:C.muted, cursor:"pointer" }}>
                      <input type="checkbox" checked={postToDiscord} onChange={e=>setPostToDiscord(e.target.checked)} style={{ accentColor:C.accent }} />
                      Post to Discord
                    </label>
                  )}
                </div>
                <div style={{ display:"flex", gap:8, marginTop:10 }}>
                  <button onClick={saveReview} disabled={saving} style={{ background:saved?`#1a3a2a`:`linear-gradient(135deg,${C.accent},${C.accent2})`, border:"none", borderRadius:3, color:saved?"#7aff7a":C.bg, fontFamily:"'Playfair Display',serif", fontSize:13, fontWeight:700, padding:"7px 18px", cursor:saving?"not-allowed":"pointer", opacity:saving?0.7:1, transition:"background 0.3s" }}>
                    {saving?"Saving…":saved?"✓ Saved":"Save Review"}
                  </button>
                  {reviews.find(r => r.member_id === user?.id) && (
                    confirmDelReview
                      ? <div style={{ display:"flex", gap:6, alignItems:"center" }}>
                          <span style={{ fontFamily:"var(--font-ui)", fontSize:12, color:"#c05070" }}>Delete?</span>
                          <button onClick={() => { deleteReview(); setConfirmDelReview(false); }} style={{ background:"#5a1a30", border:"1px solid #a33", borderRadius:3, color:"#ffaacc", fontFamily:"var(--font-ui)", fontSize:12, padding:"5px 10px", cursor:"pointer" }}>Yes</button>
                          <button onClick={() => setConfirmDelReview(false)} style={{ background:"transparent", border:`1px solid ${C.border}`, borderRadius:3, color:C.dim, fontFamily:"var(--font-ui)", fontSize:12, padding:"5px 10px", cursor:"pointer" }}>No</button>
                        </div>
                      : <button onClick={() => setConfirmDelReview(true)} style={{ background:"transparent", border:"1px solid #904040", borderRadius:3, color:"#c06060", fontFamily:"var(--font-ui)", fontSize:12, padding:"7px 14px", cursor:"pointer" }}>
                          Delete
                        </button>
                  )}
                </div>
              </div>

              {others.length > 0 && (
                <div>
                  <div style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer, marginBottom:10, letterSpacing:1 }}>CLUB REVIEWS</div>
                  <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
                    {others.map(r => (
                      <div key={r.member_id} style={{ display:"flex", gap:10, alignItems:"flex-start" }}>
                        <div {...clickable(()=>{ onClose(); navigate(`/profile/${r.member_id}`); }, `View ${r.member_name}'s profile`)} style={{ cursor:"pointer", borderRadius:"50%" }}>
                          <Avatar name={r.member_name} src={r.member_avatar} size={28} />
                        </div>
                        <div style={{ flex:1 }}>
                          <div style={{ display:"flex", gap:8, alignItems:"center", marginBottom:2 }}>
                            <span {...clickable(()=>{ onClose(); navigate(`/profile/${r.member_id}`); }, `View ${r.member_name}'s profile`)}
                              style={{ fontFamily:"var(--font-ui)", fontSize:12, color:C.accent, cursor:"pointer", textDecoration:"underline", textDecorationStyle:"dotted" }}>
                              {r.member_name}
                            </span>
                            <StarRating value={r.rating} size={12} />
                            {r.spice > 0 && <SpiceRating value={r.spice} size={12} />}
                          </div>
                          {r.notes && <div style={{ fontFamily:"'EB Garamond',serif", fontSize:15, color:C.muted, fontStyle:"italic", lineHeight:1.5 }}>“<ReviewText text={r.notes} />”</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* DNF members — tap to reveal reason */}
              {allProgress.filter(p => p.status === "dnf").length > 0 && (
                <DnfMembersSection
                  dnfRows={allProgress.filter(p => p.status === "dnf")}
                  meId={user?.id}
                  C={C}
                  onClose={onClose}
                  navigate={navigate}
                />
              )}
            </>
          )}

          {/* Progress tab */}
          {tab === "progress" && (
            <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
              <div>
                <label style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer, display:"block", marginBottom:6 }}>STATUS</label>
                <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
                  {Object.entries(STATUS_LABELS).map(([k,v]) => (
                    <button key={k} type="button" aria-pressed={progress?.status===k} onClick={() => {
                      const updates = { status: k };
                      if (k !== "finished") { updates.finished_at = null; setFinishedAt(""); }
                      saveProgressSafe(updates);
                    }}
                      style={{ background:progress?.status===k?STATUS_COLORS[k]+"44":"transparent", border:`1px solid ${progress?.status===k?STATUS_COLORS[k]:C.border}`, borderRadius:20, color:progress?.status===k?STATUS_COLORS[k]:C.dim, fontFamily:"var(--font-ui)", fontSize:11, padding:"4px 12px", cursor:"pointer" }}>
                      <StatusLabel status={k} label={v} size={12} />
                    </button>
                  ))}
                </div>
              </div>

              {(progress?.status==="reading"||progress?.status==="finished") && (
                <div style={{ display:"flex", gap:10 }}>
                  <div style={{ flex:1 }}>
                    <label style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer, display:"block", marginBottom:4 }}>CURRENT PAGE</label>
                    <input type="number" min={0} value={curPageIn}
                      onFocus={()=>{ pageFocused.current = true; }}
                      onChange={onPageType("current_page", setCurPageIn)}
                      onBlur={()=>onPageBlur("current_page", curPageIn)} style={INP(C)} />
                  </div>
                  <div style={{ flex:1 }}>
                    <label style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer, display:"block", marginBottom:4 }}>TOTAL PAGES</label>
                    <input type="number" min={1} value={totPageIn}
                      onFocus={()=>{ pageFocused.current = true; }}
                      onChange={onPageType("total_pages", setTotPageIn)}
                      onBlur={()=>onPageBlur("total_pages", totPageIn)} placeholder="e.g. 400" style={INP(C)} />
                  </div>
                </div>
              )}

              {progress?.status==="reading" && progress?.total_pages && (
                <ProgressBar current={progress.current_page} total={progress.total_pages} color={C.accent} />
              )}

              {progress?.status==="finished" && (
                <div>
                  <label style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer, display:"block", marginBottom:4 }}>DATE FINISHED</label>
                  <DateField C={C} value={finishedAt}
                    onChange={v => { setFinishedAt(v); saveProgressSafe({ finished_at: v || null }); }} />
                </div>
              )}

              {progress?.status==="dnf" && (
                <div>
                  <label style={{ fontFamily:"var(--font-ui)", fontSize:11, color:"#904040", display:"block", marginBottom:4 }}>WHY DID YOU DNF?</label>
                  <textarea value={dnfReason} onChange={e=>{ setDnfReason(e.target.value); if (dnfState) setDnfState(""); }}
                    onBlur={() => { if ((dnfReason.trim()||null) !== (progress?.dnf_reason||null)) saveDnfReason(); }}
                    placeholder="Optional — what made you stop?" rows={3}
                    style={{ width:"100%", background:C.bg, border:"1px solid #90404055", borderRadius:3, color:C.text, fontFamily:"'EB Garamond',serif", fontSize:16, padding:"7px 11px", outline:"none", resize:"vertical", boxSizing:"border-box" }} />
                  <div style={{ display:"flex", alignItems:"center", gap:10, marginTop:6 }}>
                    <button onClick={saveDnfReason} disabled={dnfState==="saving"}
                      style={{ background:"transparent", border:"1px solid #904040", borderRadius:3, color:"#c06060", fontFamily:"var(--font-ui)", fontSize:12, padding:"6px 14px", cursor:"pointer" }}>
                      {dnfState==="saving" ? "Saving…" : "Save reason"}
                    </button>
                    {dnfState==="saved" && <span style={{ fontFamily:"var(--font-ui)", fontSize:11, color:"#60c080" }}>✓ Saved</span>}
                    {dnfState && dnfState!=="saved" && dnfState!=="saving" && <span style={{ fontFamily:"var(--font-ui)", fontSize:11, color:"#e06060" }}>{dnfState}</span>}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Footer */}
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", borderTop:`1px solid ${C.border}`, paddingTop:14 }}>
            <div style={{ display:"flex", gap:8 }}>
              <button onClick={onClose} style={{ background:"transparent", border:`1px solid ${C.border}`, borderRadius:3, color:C.dim, fontFamily:"var(--font-ui)", fontSize:12, padding:"6px 14px", cursor:"pointer" }}>Close</button>
              {(user?.is_admin||book.added_by===user?.id) && !editing && (
                <button onClick={()=>setEditing(true)} style={{ background:"transparent", border:`1px solid ${C.border}`, borderRadius:3, color:C.dim, fontFamily:"var(--font-ui)", fontSize:12, padding:"6px 14px", cursor:"pointer" }}>Edit</button>
              )}
            </div>
            {(user?.is_admin||book.added_by===user?.id) && (
              confirmDel
                ? <div style={{ display:"flex", gap:8 }}>
                    <span style={{ fontFamily:"var(--font-ui)", fontSize:12, color:"#c05070", alignSelf:"center" }}>Remove?</span>
                    <button onClick={()=>{onBookDeleted(book.id);onClose();}} style={{ background:"#5a1a30", border:"1px solid #a33", borderRadius:3, color:"#ffaacc", fontFamily:"var(--font-ui)", fontSize:12, padding:"5px 12px", cursor:"pointer" }}>Yes</button>
                    <button onClick={()=>setConfirmDel(false)} style={{ background:"transparent", border:`1px solid ${C.border}`, borderRadius:3, color:C.dim, fontFamily:"var(--font-ui)", fontSize:12, padding:"5px 12px", cursor:"pointer" }}>No</button>
                  </div>
                : <button onClick={()=>setConfirmDel(true)} style={{ background:"transparent", border:`1px solid ${C.border}`, borderRadius:3, color:C.dimmer, fontFamily:"var(--font-ui)", fontSize:12, padding:"6px 12px", cursor:"pointer" }}>Remove book</button>
            )}
          </div>
        </div>
        {progressToast && (
          <div style={{ position:"sticky", bottom: 0, left:0, right:0, background:C.accent2, color:C.bg, fontFamily:"'EB Garamond',serif", fontSize:15, fontWeight:700, textAlign:"center", padding:"12px", borderRadius: isMobile ? "0 0 16px 16px" : 0, animation:"fadein 0.15s ease" }}>
            {progressToast}
          </div>
        )}
      </div>
    </div>
  );
}
