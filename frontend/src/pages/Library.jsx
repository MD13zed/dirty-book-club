import { useState, useRef, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { Library as LibraryIcon, BookOpen, Vote, Trophy, Layers, Upload, Plus, X } from "lucide-react";
import { useTheme, useAuth } from "../App";
import { api } from "../api";
import BookCard from "../components/BookCard";
import BookModal from "../components/BookModal";
import AddBookForm from "../components/AddBookForm";
import CsvImportModal from "../components/CsvImportModal";
import NominationsView from "../components/NominationsView";
import ReadingNowView from "../components/ReadingNowView";
import BotmHistoryView from "../components/BotmHistoryView";
import BotmBanner from "../components/BotmBanner";
import { EmptyState, ErrorState } from "../components/StateMessage";
import { BookGridSkeleton } from "../components/Skeleton";
import { GENRES, genreColor } from "../components/ui";
import { clickable } from "../lib/a11y";
import { buildSeries } from "../lib/series";
import { avoidHits } from "../lib/avoid";
import SeriesView from "../components/SeriesView";
import { spiceAverage } from "../components/Spice";
import useIsMobile from "../hooks/useIsMobile";
import { qk, useBooks, useReviews, useMyProgress, useNominations, useReadingNow } from "../hooks/queries";

const SORTS = [
  { value:"added_at",   label:"Recently Added" },
  { value:"date_read",  label:"Recently Read"  },
  { value:"avg_rating", label:"Highest Rated"  },
  { value:"spice",      label:"Spiciest"       },
  { value:"title",      label:"Title A–Z"      },
  { value:"author",     label:"Author A–Z"     },
  { value:"series",     label:"Series A–Z"     },
];

export default function Library() {
  const { C }    = useTheme();
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const qc       = useQueryClient();

  const [view,     setView]     = useState("library");
  const [selected, setSelected] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [search,   setSearch]   = useState("");
  const [filterG,  setFilterG]  = useState("");
  const [sortBy,   setSortBy]   = useState("added_at");
  const [statusFilter, setStatusFilter] = useState("");
  const [toast, setToast] = useState(null);
  const { id: routeBookId } = useParams();       // set when the address is /book/<id>
  const nav = useNavigate();
  const [hideFlagged, setHideFlagged] = useState(() => { try { return localStorage.getItem("dbc_hide_flagged") === "1"; } catch { return false; } });
  const gridRef = useRef();
  const formRef = useRef();

  // ── Server data (cached; see hooks/queries.js) ───────────────────────────
  const booksQ = useBooks();
  const reviewsQ = useReviews();
  const progressQ = useMyProgress();
  const nomsQ = useNominations();
  const readingQ = useReadingNow();
  const books    = booksQ.data || [];
  const reviews  = reviewsQ.data || {};
  const progress = progressQ.data || [];
  const noms     = nomsQ.data || [];
  const readingNow = readingQ.data || [];

  const showToast = (msg, color = C.accent) => {
    setToast({ msg, color });
    setTimeout(() => setToast(null), 3000);
  };

  // ── Changes: update the cache straight away so the screen reacts instantly ─
  const patchBooks = (fn) => qc.setQueryData(qk.books, (old = []) => fn(old));

  const closeForm = () => {
    setShowForm(false);
    setTimeout(() => gridRef.current?.scrollIntoView({ behavior:"smooth", block:"start" }), 50);
  };

  // A /book/<id> link opens that book once the library has loaded
  useEffect(() => {
    if (!routeBookId || !booksQ.isSuccess) return;
    const b = books.find(x => x.id === routeBookId);
    if (b) setSelected(b);
    else { showToast("That book isn’t in the library any more", C.dim); nav("/", { replace: true }); }
    // Only when the link or the loaded list changes — not on every selection change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeBookId, booksQ.isSuccess]);
  const closeBook = () => { setSelected(null); if (routeBookId) nav("/", { replace: true }); };

  const nominateMut = useMutation({
    mutationFn: (bookId) => api.nominate(bookId),
    onSuccess: (updated, bookId) => {
      qc.setQueryData(qk.nominations, updated);
      showToast(`"${books.find(b => b.id === bookId)?.title}" nominated`);
    },
    onError: (e) => showToast(e.message || "Couldn’t nominate", "#ff7a7a"),
  });

  // Voting is optimistic: the count changes immediately and rolls back if the server says no
  const voteMut = useMutation({
    mutationFn: ({ id, iVoted }) => iVoted ? api.unvoteNomination(id) : api.voteNomination(id),
    onMutate: async ({ id, iVoted }) => {
      await qc.cancelQueries({ queryKey: qk.nominations });
      const prev = qc.getQueryData(qk.nominations);
      qc.setQueryData(qk.nominations, (old = []) => old.map(n => n.id === id ? { ...n, i_voted: !iVoted, vote_count: (n.vote_count || 0) + (iVoted ? -1 : 1) } : n));
      return { prev };
    },
    onError: (e, _v, ctx) => { if (ctx?.prev) qc.setQueryData(qk.nominations, ctx.prev); showToast(e.message || "Vote failed", "#ff7a7a"); },
    onSuccess: (updated, { iVoted }) => { qc.setQueryData(qk.nominations, updated); showToast(iVoted ? "Vote removed" : "Vote counted", iVoted ? C.dim : C.accent); },
  });

  const removeNomMut = useMutation({
    mutationFn: (id) => api.deleteNomination(id),
    onSuccess: (updated) => { qc.setQueryData(qk.nominations, updated); showToast("Nomination removed", C.dim); },
    onError: (e) => showToast(e.message || "Couldn’t remove", "#ff7a7a"),
  });

  const deleteBookMut = useMutation({
    mutationFn: (id) => api.deleteBook(id),
    onMutate: (id) => { patchBooks(old => old.filter(x => x.id !== id)); setSelected(null); if (routeBookId) nav("/", { replace: true }); },
    onError: (e) => { showToast(e.message || "Couldn’t remove the book", "#ff7a7a"); qc.invalidateQueries({ queryKey: qk.books }); },
    onSettled: () => { qc.invalidateQueries({ queryKey: qk.nominations }); qc.invalidateQueries({ queryKey: qk.readingNow }); },
  });

  const myProgressMap = {};
  progress.forEach(p => { myProgressMap[p.book_id] = p; });

  const filtered = books
    .filter(b => {
      const q = search.toLowerCase();
      return (!q || b.title.toLowerCase().includes(q) || (b.author||"").toLowerCase().includes(q) || (b.series||"").toLowerCase().includes(q))
        && (!filterG || (b.genres||[]).includes(filterG))
        && (!statusFilter || myProgressMap[b.id]?.status === statusFilter)
        && (!hideFlagged || avoidHits(b, user).length === 0);
    })
    .sort((a, b) => {
      if (sortBy==="title")      return a.title.localeCompare(b.title);
      if (sortBy==="author")     return (a.author||"").localeCompare(b.author||"");
      if (sortBy==="series")     return (a.series||"zzz").localeCompare(b.series||"zzz");
      if (sortBy==="avg_rating") return (b.avg_rating||0)-(a.avg_rating||0);
      if (sortBy==="spice")      return spiceAverage(reviews[b.id]) - spiceAverage(reviews[a.id]) || (b.avg_rating||0)-(a.avg_rating||0);
      if (sortBy==="date_read")  return (b.date_read||"").localeCompare(a.date_read||"");
      return new Date(b.added_at)-new Date(a.added_at);
    });

  const nominatedBookIds = new Set(noms.map(n => n.book_id));
  const flaggedCount = books.filter(b => avoidHits(b, user).length > 0).length;   // books carrying something on my avoid list
  const seriesCount = buildSeries(books, myProgressMap).length;
  const activeGenres = GENRES.filter(g => books.some(b => (b.genres||[]).includes(g)));

  const tabBtn = (v, Icon, label, count) => (
    <button type="button" role="tab" aria-selected={view===v} aria-label={`${label}${count!==undefined?` (${count})`:""}`} onClick={()=>setView(v)}
      style={{ fontFamily:"var(--font-ui)", fontSize: isMobile ? 12.5 : 13.5, fontWeight:500, padding: isMobile ? "8px 10px" : "8px 16px", border:"none", background:view===v?C.accent2:"transparent", color:view===v?C.bg:C.muted, borderRadius:6, transition:"all .15s", display:"inline-flex", alignItems:"center", gap:6 }}>
      <Icon size={isMobile ? 16 : 15} aria-hidden="true" />
      {!isMobile && <span>{label}</span>}
      {count !== undefined && <span style={{ opacity:0.85 }}>{isMobile ? count : `(${count})`}</span>}
    </button>
  );

  return (
    <main id="main" style={{ minHeight:"calc(100vh - 55px)" }}>
      {/* Sub-header */}
      <div style={{ background:`linear-gradient(180deg,${C.bg2},${C.bg})`, borderBottom:`1px solid ${C.border}`, padding: isMobile ? "10px 12px" : "12px 24px", display:"flex", alignItems:"center", justifyContent:"space-between", flexWrap:"wrap", gap:8 }}>
        <div role="tablist" aria-label="Library sections" style={{ display:"flex", gap:4 }}>
          {tabBtn("library",     LibraryIcon, "Library", books.length)}
          {tabBtn("reading-now", BookOpen,    "Reading Now", readingNow.length)}
          {tabBtn("nominations", Vote,        "Nominations", noms.length)}
          {tabBtn("series",      Layers,      "Series", seriesCount)}
          {tabBtn("botm",        Trophy,      "BOTM History")}
        </div>
        {view==="library" && (
          <div style={{ display:"flex", gap:6 }}>
            <button type="button" className="btn btn-ghost" onClick={() => setShowCsvModal(true)} aria-label="Import from Goodreads" style={{ padding: isMobile ? "8px 10px" : "8px 14px" }}>
              <Upload size={15} aria-hidden="true" />{!isMobile && " Import from Goodreads"}
            </button>
            <button type="button" className="btn btn-primary" aria-label="Add book" aria-expanded={showForm}
              onClick={()=>{ setShowForm(s => !s); setTimeout(()=>formRef.current?.focusTitle(),50); }} style={{ padding: isMobile ? "8px 12px" : "9px 16px" }}>
              <Plus size={16} aria-hidden="true" />{!isMobile && " Add book"}
            </button>
          </div>
        )}
      </div>

      {view==="nominations" && (
        <NominationsView C={C} isMobile={isMobile} user={user} query={nomsQ}
          onVote={(id, iVoted) => voteMut.mutate({ id, iVoted })} onRemove={(id) => removeNomMut.mutate(id)} />
      )}

      {view==="reading-now" && (
        <ReadingNowView C={C} isMobile={isMobile} query={readingQ} books={books} onOpenBook={setSelected} />
      )}

      {view==="botm" && (
        <BotmHistoryView C={C} isMobile={isMobile} books={books} reviews={reviews} onOpenBook={setSelected} />
      )}

      {view==="series" && (
        <SeriesView C={C} isMobile={isMobile} books={books} myProgressMap={myProgressMap} onOpenBook={setSelected} />
      )}

      {view==="library" && (
        <>
          <BotmBanner books={books} myProgressMap={myProgressMap} onOpen={setSelected} />

          {/* Genre strip */}
          {activeGenres.length > 0 && (
            <div>
              <div style={{ display:"flex", borderBottom:`1px solid ${C.border2}` }}>
                {activeGenres.map(g => {
                  const count = books.filter(b=>(b.genres||[]).includes(g)).length;
                  return <div key={g} {...clickable(()=>setFilterG(filterG===g?"":g), `Filter by ${g} (${count})`)} title={`${g}: ${count}`}
                    style={{ flex:count, height:5, background:filterG===g||!filterG?genreColor(g):genreColor(g)+"33", cursor:"pointer", transition:"background 0.2s" }} />;
                })}
              </div>
              {isMobile && filterG && (
                <div style={{ padding:"4px 12px", display:"flex", alignItems:"center", gap:6 }}>
                  <div style={{ width:8, height:8, borderRadius:"50%", background:genreColor(filterG), flexShrink:0 }} />
                  <span style={{ fontFamily:"var(--font-ui)", fontSize:10, color:genreColor(filterG) }}>{filterG}</span>
                  <button onClick={()=>setFilterG("")} style={{ background:"transparent", border:"none", color:C.dimmer, fontFamily:"var(--font-ui)", fontSize:10, cursor:"pointer", marginLeft:2 }}>Clear</button>
                </div>
              )}
            </div>
          )}

          {/* Filters */}
          {isMobile ? (
            <div style={{ borderBottom:`1px solid ${C.border2}` }}>
              {/* Search */}
              <div style={{ padding:"10px 12px 6px" }}>
                <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search title, author, or series…"
                  style={{ width:"100%", background:C.vdark, border:`1px solid ${C.border}`, borderRadius:6, color:C.text, fontFamily:"'EB Garamond',serif", fontSize:15, padding:"8px 13px", outline:"none", boxSizing:"border-box" }} />
              </div>
              {/* Sort chips */}
              <div style={{ display:"flex", gap:6, overflowX:"auto", padding:"4px 12px", scrollbarWidth:"none" }}>
                {SORTS.map(s => (
                  <button key={s.value} onClick={()=>setSortBy(s.value)}
                    style={{ flexShrink:0, background:sortBy===s.value?C.accent+"22":"transparent", border:`1px solid ${sortBy===s.value?C.accent:C.border}`, borderRadius:20, color:sortBy===s.value?C.accent:C.dim, fontFamily:"var(--font-ui)", fontSize:10, padding:"4px 11px", cursor:"pointer", whiteSpace:"nowrap" }}>
                    {s.label}
                  </button>
                ))}
              </div>
              {/* Genre chips — only active genres */}
              <div style={{ display:"flex", gap:6, overflowX:"auto", padding:"4px 12px", scrollbarWidth:"none" }}>
                <button onClick={()=>setFilterG("")}
                  style={{ flexShrink:0, background:!filterG?C.accent+"22":"transparent", border:`1px solid ${!filterG?C.accent:C.border}`, borderRadius:20, color:!filterG?C.accent:C.dim, fontFamily:"var(--font-ui)", fontSize:10, padding:"4px 11px", cursor:"pointer" }}>
                  All
                </button>
                {activeGenres.map(g => (
                  <button key={g} onClick={()=>setFilterG(filterG===g?"":g)}
                    style={{ flexShrink:0, background:filterG===g?genreColor(g)+"33":"transparent", border:`1px solid ${filterG===g?genreColor(g):C.border}`, borderRadius:20, color:filterG===g?genreColor(g):C.dim, fontFamily:"var(--font-ui)", fontSize:10, padding:"4px 11px", cursor:"pointer", whiteSpace:"nowrap" }}>
                    {g}
                  </button>
                ))}
              </div>
              {/* Status chips */}
              <div style={{ display:"flex", gap:6, overflowX:"auto", padding:"4px 12px 10px", scrollbarWidth:"none" }}>
                {[["","All"],["reading","Reading"],["finished","Finished"],["want_to_read","Want to Read"],["dnf","DNF"]].map(([val,label]) => (
                  <button key={val} onClick={()=>setStatusFilter(val)}
                    style={{ flexShrink:0, background:statusFilter===val?C.accent+"22":"transparent", border:`1px solid ${statusFilter===val?C.accent:C.border}`, borderRadius:20, color:statusFilter===val?C.accent:C.dim, fontFamily:"var(--font-ui)", fontSize:10, padding:"4px 11px", cursor:"pointer", whiteSpace:"nowrap" }}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ padding:"12px 24px", display:"flex", gap:10, flexWrap:"wrap", borderBottom:`1px solid ${C.border2}` }}>
              <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search title, author, or series…"
                style={{ flex:1, minWidth:160, background:C.vdark, border:`1px solid ${C.border}`, borderRadius:3, color:C.text, fontFamily:"'EB Garamond',serif", fontSize:15, padding:"7px 13px", outline:"none" }} />
              <select value={filterG} onChange={e=>setFilterG(e.target.value)} style={{ background:C.vdark, border:`1px solid ${C.border}`, borderRadius:3, color:filterG?C.accent:C.dim, fontFamily:"var(--font-ui)", fontSize:12, padding:"7px 10px", outline:"none" }}>
                <option value="">All Genres</option>
                {GENRES.map(g=><option key={g} value={g}>{g}</option>)}
              </select>
              <select value={sortBy} onChange={e=>setSortBy(e.target.value)} style={{ background:C.vdark, border:`1px solid ${C.border}`, borderRadius:3, color:C.dim, fontFamily:"var(--font-ui)", fontSize:12, padding:"7px 10px", outline:"none" }}>
                {SORTS.map(s=><option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
              <select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} style={{ background:C.vdark, border:`1px solid ${C.border}`, borderRadius:3, color:statusFilter?C.accent:C.dim, fontFamily:"var(--font-ui)", fontSize:12, padding:"7px 10px", outline:"none" }}>
                <option value="">All Statuses</option>
                <option value="reading">Reading</option>
                <option value="finished">Finished</option>
                <option value="want_to_read">Want to Read</option>
                <option value="dnf">DNF</option>
              </select>
            </div>
          )}


          {showForm && (
            <AddBookForm ref={formRef} C={C} isMobile={isMobile} books={books}
              onClose={closeForm}
              onAdded={(book) => { patchBooks(old => [book, ...old]); closeForm(); }} />
          )}

          {user?.avoid_tw?.length > 0 && (
            <label style={{ display:"flex", alignItems:"center", gap:8, padding: isMobile ? "10px 12px 0" : "12px 24px 0", fontFamily:"var(--font-ui)", fontSize:13, color:C.muted, cursor:"pointer" }}>
              <input type="checkbox" checked={hideFlagged} style={{ accentColor:C.accent }}
                onChange={e => { setHideFlagged(e.target.checked); try { localStorage.setItem("dbc_hide_flagged", e.target.checked ? "1" : "0"); } catch { /* ignore */ } }} />
              Hide books with content on my avoid list{flaggedCount > 0 ? ` (${flaggedCount} on the shelf)` : ""}
            </label>
          )}

          {/* Book grid */}
          <div style={{ padding: isMobile ? "12px" : "20px 24px" }} ref={gridRef}>
            {booksQ.isLoading ? (
              <BookGridSkeleton />
            ) : booksQ.isError ? (
              <ErrorState message={booksQ.error?.message} onRetry={() => booksQ.refetch()} retrying={booksQ.isFetching} />
            ) : filtered.length===0 ? (
              <EmptyState icon={<LibraryIcon size={44} />} title={books.length===0 ? "The shelf is bare" : "Nothing matches that"}
                hint={books.length===0 ? "Someone add a book already" : "Loosen a filter, or add it yourself"}
                action={books.length===0
                  ? <button type="button" className="btn btn-primary" onClick={()=>setShowForm(true)}><Plus size={15} aria-hidden="true" /> Add a book</button>
                  : (search || filterG || statusFilter || hideFlagged) && <button type="button" className="btn btn-ghost" onClick={()=>{ setSearch(""); setFilterG(""); setStatusFilter(""); setHideFlagged(false); }}><X size={14} aria-hidden="true" /> Clear filters</button>} />
            ) : (
              <div className="shelf-grid" style={{ "--shelf-gap": isMobile ? "16px" : "28px", gridTemplateColumns: isMobile ? "repeat(2,1fr)" : undefined }}>
                {filtered.map(book => (
                  <BookCard
                    key={book.id}
                    book={book}
                    reviews={reviews[book.id]||[]}
                    myProgress={myProgressMap[book.id]}
                    currentUser={user}
                    onClick={setSelected}
                    onNominate={!nominatedBookIds.has(book.id) && !book.botm_month ? () => nominateMut.mutate(book.id) : null}
                    isNominated={nominatedBookIds.has(book.id)}
                  />
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {selected && (
        <BookModal
          book={selected}
          allReviews={reviews[selected.id]||[]}
          onClose={closeBook}
          onBookUpdated={b=>{ patchBooks(prev=>prev.map(x=>x.id===b.id?{...x,...b}:x)); setSelected(s => s && s.id===b.id ? {...s,...b} : s); }}
          onBookDeleted={id=>deleteBookMut.mutate(id)}
          onReviewSaved={(bookId, fresh) => qc.setQueryData(qk.reviews, (old = {}) => ({ ...old, [bookId]: fresh }))}
          onProgressSaved={(saved) => {
            qc.setQueryData(qk.progress, (old = []) => [...old.filter(p => !(p.book_id === saved.book_id && p.member_id === saved.member_id)), saved]);
            qc.invalidateQueries({ queryKey: qk.readingNow });
          }}
        />
      )}

      {showCsvModal && (
        <CsvImportModal
          C={C}
          onClose={() => setShowCsvModal(false)}
          onImported={(added) => { patchBooks(old => [...added, ...old]); setShowCsvModal(false); }}
          existingBooks={books}
        />
      )}

      {toast && (
        <div role="status" aria-live="polite" style={{ position:"fixed", bottom:`calc(24px + env(safe-area-inset-bottom))`, left:"50%", transform:"translateX(-50%)", background:C.card, border:`1px solid ${toast.color}66`, borderRadius:8, padding:"10px 20px", fontFamily:"var(--font-ui)", fontSize:14, color:toast.color, boxShadow:"0 4px 20px #00000066", zIndex:300, whiteSpace:"nowrap", animation:"fadein .2s ease" }}>
          {toast.msg}
        </div>
      )}
    </main>
  );
}
