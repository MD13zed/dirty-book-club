import { useState, useRef, forwardRef, useImperativeHandle } from "react";
import { Search, AlertTriangle } from "lucide-react";
import { api } from "../api";
import { GenrePicker, GENRES, MAX_GENRES, TwPicker, DateField } from "./ui";
import SearchDropdown from "./SearchDropdown";
import { stripSeriesFromTitle, searchOpenLibrary, normalizeKey } from "../lib/bookSearch";
import useModalA11y from "../hooks/useModalA11y";

const EMPTY = { title:"", author:"", series:"", genres:[], trigger_warnings:[], date_read:"", cover_url:"", total_pages:"" };

// "Add a book" — a bottom sheet on phones, an inline panel on desktop. Search pre-fills the fields.
const AddBookForm = forwardRef(function AddBookForm({ C, isMobile, books, onAdded, onClose }, ref) {
  const [form, setForm] = useState(EMPTY);
  const [coverFile, setCoverFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [bookQuery, setBookQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [searchError, setSearchError] = useState("");
  const searchDebounce = useRef(null);
  const searchCache = useRef(new Map());   // query string → raw merged results
  const titleRef = useRef();
  const sheetRef = useModalA11y(onClose, isMobile);

  useImperativeHandle(ref, () => ({ focusTitle: () => titleRef.current?.focus() }));

  const INP = { width:"100%", background:C.bg, border:`1px solid ${C.border}`, borderRadius:6, color:C.text, fontFamily:"var(--font-body)", fontSize:16, padding:"8px 11px", boxSizing:"border-box" };
  const LBL = { display:"block", fontFamily:"var(--font-ui)", fontSize:11, fontWeight:600, letterSpacing:0.5, color:C.dim, marginBottom:4 };

  const handleBookQueryChange = (val) => {
    setBookQuery(val);
    setSearchError("");
    clearTimeout(searchDebounce.current);
    if (!val.trim()) { setSearchResults([]); setShowResults(false); return; }
    if (val.trim().length < 3) return;
    searchDebounce.current = setTimeout(async () => {
      const flag = (list) => {
        const byTA = new Set(books.map(b => normalizeKey(b.title, b.author)));
        const byT  = new Set(books.map(b => normalizeKey(b.title, "")));
        return list.slice(0, 8).map(r => ({ ...r, alreadyInLibrary: byTA.has(normalizeKey(r.title, r.author)) || byT.has(normalizeKey(r.title, "")) }));
      };
      // Cache hit → show instantly (re-flag against the current library in case it changed)
      const cached = searchCache.current.get(val);
      if (cached) { setSearchResults(flag(cached)); setShowResults(true); setSearchError(""); return; }

      setSearchLoading(true);
      try {
        const results = await searchOpenLibrary(val).catch(() => []);
        if (results.length) {
          searchCache.current.set(val, results);
          if (searchCache.current.size > 50) searchCache.current.delete(searchCache.current.keys().next().value);
        }
        setSearchResults(flag(results));
        setShowResults(true);
      } catch (err) {
        console.error("Search error:", err);
        setSearchError(err.name === "AbortError" ? "Search timed out — try again" : (err.message || "Search failed"));
      }
      setSearchLoading(false);
    }, 300);
  };

  const pickSearchResult = (result) => {
    // Whole-word match only (so "Art" doesn't match "Particular" or "War" doesn't match "Award")
    const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Broad nonfiction-style words only match when the subject is exactly that word
    // (otherwise "Science fiction" would tag "Science", "War stories" would tag "War", etc.)
    const EXACT_ONLY = new Set(["Art","Science","History","War","Music","Law","Nature","Business","Education",
      "Religion","Politics","Technology","Reference","Drama","Design","Travel","Psychology","Philosophy",
      "Economics","Physics","Biology","Mathematics","Fashion","Fitness","Photography","Parenting","Theatre",
      "Architecture","Gaming","Classics","Comics","Crafts","Detective","Supernatural","Paranormal","Inspirational"]);
    const matchedGenres = GENRES.filter(g => {
      const gl = g.toLowerCase();
      const re = new RegExp(`(^|[^a-z0-9])${esc(gl)}($|[^a-z0-9])`);
      return (result.subjects || []).some(s => {
        const sl = String(s).toLowerCase();
        return sl === gl || (!EXACT_ONLY.has(g) && re.test(sl));
      });
    }).slice(0, MAX_GENRES);

    const { title: cleanTitle, series: titleSeries } = stripSeriesFromTitle(result.title);
    setForm(f => ({
      ...f,
      title:       cleanTitle || result.title,
      author:      result.author,
      cover_url:   result.cover_url,
      total_pages: result.total_pages ? String(result.total_pages) : f.total_pages,
      series:      result.series || titleSeries || f.series,
      genres:      matchedGenres.length > 0 ? matchedGenres : f.genres,
    }));
    setBookQuery("");
    setShowResults(false);
    setTimeout(() => titleRef.current?.focus(), 50);
  };

  const submit = async () => {
    if (!form.title.trim() || saving) return;
    setSaving(true); setSaveError("");
    try {
      let cover_url = form.cover_url;
      if (coverFile) { const r = await api.uploadCover(coverFile); cover_url = r.url; }
      const book = await api.addBook({ ...form, cover_url, total_pages: form.total_pages ? parseInt(form.total_pages) : null });
      setForm(EMPTY); setCoverFile(null);
      onAdded(book);
    } catch (e) {
      setSaveError(e.message || "Couldn’t add the book — please try again.");
    } finally { setSaving(false); }
  };

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const body = (
    <>
      <h2 style={{ fontFamily:"var(--font-display)", fontSize:18, marginBottom:14, color:C.accent, fontStyle:"italic" }}>Add a book to the club</h2>

      <div style={{ marginBottom:18, position:"relative" }}>
        <label htmlFor="book-search" style={{ ...LBL, color:C.accent2, display:"flex", alignItems:"center", gap:5 }}><Search size={12} aria-hidden="true" /> SEARCH TO PRE-FILL</label>
        <div style={{ position:"relative" }}>
          <input id="book-search" value={bookQuery} autoComplete="off"
            onChange={e => handleBookQueryChange(e.target.value)}
            onBlur={() => setTimeout(() => setShowResults(false), 200)}
            onFocus={() => searchResults.length > 0 && setShowResults(true)}
            placeholder="Type a title or author to look up details…"
            style={{ ...INP, paddingRight: searchLoading ? 36 : 11 }} />
          {searchLoading && <span aria-hidden="true" style={{ position:"absolute", right:10, top:"50%", transform:"translateY(-50%)", color:C.dim, fontSize:12 }}>…</span>}
        </div>
        {searchError && <div role="alert" style={{ fontFamily:"var(--font-ui)", fontSize:12, color:"#ff7a7a", marginTop:4, display:"flex", gap:5, alignItems:"center" }}><AlertTriangle size={12} aria-hidden="true" /> {searchError}</div>}
        {showResults && <SearchDropdown results={searchResults} onPick={pickSearchResult} C={C} inline={isMobile} />}
      </div>

      <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(auto-fill,minmax(200px,1fr))", gap:12, marginBottom:14 }}>
        <div style={{ gridColumn: isMobile ? "auto" : "span 2" }}>
          <label htmlFor="bf-title" style={LBL}>TITLE *</label>
          <input id="bf-title" ref={titleRef} value={form.title} onChange={set("title")} style={INP} required />
        </div>
        <div><label htmlFor="bf-author" style={LBL}>AUTHOR</label><input id="bf-author" value={form.author} onChange={set("author")} style={INP} /></div>
        <div><label htmlFor="bf-series" style={LBL}>SERIES</label><input id="bf-series" value={form.series} onChange={set("series")} style={INP} /></div>
        <div><span style={LBL}>DATE READ</span><DateField C={C} value={form.date_read} onChange={v => setForm(f => ({ ...f, date_read: v }))} /></div>
        <div><label htmlFor="bf-pages" style={LBL}>TOTAL PAGES</label><input id="bf-pages" type="number" min={1} value={form.total_pages} onChange={set("total_pages")} placeholder="e.g. 400" style={INP} /></div>
        <div><label htmlFor="bf-cover" style={LBL}>COVER URL</label><input id="bf-cover" value={form.cover_url} onChange={set("cover_url")} placeholder="https://…" style={INP} /></div>
        <div><label htmlFor="bf-upload" style={LBL}>UPLOAD COVER</label><input id="bf-upload" type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={e => setCoverFile(e.target.files[0])} style={{ color:C.muted, fontFamily:"var(--font-ui)", fontSize:12, marginTop:6 }} /></div>
      </div>
      <div style={{ marginBottom:14 }}>
        <span style={{ ...LBL, marginBottom:8 }}>GENRES — pick up to {MAX_GENRES}</span>
        <GenrePicker value={form.genres} onChange={g => setForm(f => ({ ...f, genres: g }))} />
      </div>
      <div style={{ marginBottom:14 }}>
        <span style={{ ...LBL, color:"#ff7a7a", marginBottom:8, display:"flex", alignItems:"center", gap:5 }}><AlertTriangle size={12} aria-hidden="true" /> TRIGGER WARNINGS</span>
        <TwPicker value={form.trigger_warnings} onChange={t => setForm(f => ({ ...f, trigger_warnings: t }))} />
      </div>
      {saveError && <div role="alert" style={{ color:"#ff7a7a", fontFamily:"var(--font-ui)", fontSize:13, marginBottom:10 }}>{saveError}</div>}
      <div style={{ display:"flex", gap:10 }}>
        <button type="button" className="btn btn-primary" onClick={submit} disabled={saving || !form.title.trim()}>{saving ? "Adding…" : "Add to library"}</button>
        <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
      </div>
    </>
  );

  if (isMobile) {
    return (
      <div onClick={onClose} style={{ position:"fixed", inset:0, background:"#00000099", zIndex:100, display:"flex", alignItems:"flex-end" }}>
        <div ref={sheetRef} role="dialog" aria-modal="true" aria-label="Add a book" onClick={e => e.stopPropagation()}
          style={{ background:C.bg2, borderTop:`1px solid ${C.border}`, borderRadius:"16px 16px 0 0", padding:"0 16px 20px", width:"100%", maxHeight:"92dvh", overflowY:"auto", paddingBottom:"calc(20px + env(safe-area-inset-bottom))" }}>
          <div aria-hidden="true" style={{ width:36, height:4, background:C.border, borderRadius:2, margin:"10px auto 16px" }} />
          {body}
        </div>
      </div>
    );
  }
  return <section aria-label="Add a book" style={{ background:C.bg2, borderBottom:`1px solid ${C.border}`, padding:"20px 24px" }}>{body}</section>;
});

export default AddBookForm;
