import { useState, useRef } from "react";
import { FolderOpen, Image as ImageIcon, PartyPopper } from "lucide-react";
import { api } from "../api";
import { parseGoodreadsCSV, fetchCoversByISBN } from "../lib/goodreads";
import useModalA11y from "../hooks/useModalA11y";

// Import a Goodreads export: upload → preview → import (covers looked up, saved in batches of 100).
export default function CsvImportModal({ C, onClose, onImported, existingBooks }) {
  const isMobile = window.innerWidth < 640;
  const dialogRef = useModalA11y(onClose);
  const [stage, setStage]     = useState("upload");   // upload | preview | importing | done
  const [parsed, setParsed]   = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [skipped, setSkipped]  = useState(0);
  const [progress, setProgress] = useState({ done: 0, total: 0, current: "" });
  const [error, setError]     = useState("");
  const fileRef = useRef();

  // Build a lowercase title set from the current library for duplicate detection
  const existingTitles = new Set(
    (existingBooks || []).map(b => b.title.toLowerCase().trim())
  );

  const INP = { background: C.bg, border: `1px solid ${C.border}`, borderRadius: 3, color: C.text, fontFamily: "'EB Garamond',serif", fontSize: 14, padding: "7px 11px", outline: "none", boxSizing: "border-box" };

  const handleFile = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!file.name.endsWith(".csv")) { setError("Please upload a .csv file"); return; }
    setError("");
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const all  = parseGoodreadsCSV(ev.target.result);
        if (all.length === 0) { setError("No 'read' books found in this CSV. Make sure you're using a Goodreads export."); return; }
        // Split into new and already-in-library
        const newBooks  = all.filter(b => !existingTitles.has(b.title.toLowerCase().trim()));
        const dupCount  = all.length - newBooks.length;
        setSkipped(dupCount);
        if (newBooks.length === 0) { setError(`All ${dupCount} book${dupCount!==1?"s":""} in this CSV are already in the library.`); return; }
        setParsed(newBooks);
        setSelected(new Set(newBooks.map((_, i) => i)));
        setStage("preview");
      } catch (err) {
        setError("Could not parse CSV: " + err.message);
      }
    };
    reader.readAsText(file);
  };

  const toggleAll = () => {
    if (selected.size === parsed.length) setSelected(new Set());
    else setSelected(new Set(parsed.map((_, i) => i)));
  };

  const toggle = (i) => {
    const s = new Set(selected);
    s.has(i) ? s.delete(i) : s.add(i);
    setSelected(s);
  };

  const [result, setResult] = useState({ added: 0, skipped: 0, failed: 0 });

  const doImport = async () => {
    const toImport = parsed.filter((_, i) => selected.has(i));
    setProgress({ done: 0, total: toImport.length, current: "" });
    setStage("importing");

    // Step 1 — look up covers: our server asks Open Library for 25 ISBNs at a time, so it also
    // works on mobile networks that block Open Library directly
    const prepared = toImport.map(b => ({ ...b }));
    const isbns = [...new Set(prepared.filter(b => !b.cover_url && b.isbn).map(b => b.isbn))];
    setProgress(p => ({ ...p, current: isbns.length ? "Looking up covers…" : "" }));
    const covers = {};
    for (let i = 0; i < isbns.length; i += 25) {
      Object.assign(covers, await fetchCoversByISBN(isbns.slice(i, i + 25)));
      setProgress(p => ({ ...p, done: Math.min(prepared.length, Math.round(((i + 25) / isbns.length) * prepared.length)) }));
    }
    prepared.forEach(b => { if (!b.cover_url && covers[b.isbn]) b.cover_url = covers[b.isbn]; });

    // Step 2 — save in batches: one request per 100 books instead of one per book,
    // so big libraries don't run into the request limit. The server skips books
    // that are already in the library.
    setProgress(p => ({ ...p, current: "Saving to the library…" }));
    const added = [];
    let skippedDup = 0, failed = 0;
    for (let i = 0; i < prepared.length; i += 100) {
      const chunk = prepared.slice(i, i + 100).map(b => ({
        title: b.title, author: b.author, series: b.series,
        date_read: b.date_read, total_pages: b.total_pages, cover_url: b.cover_url || "",
      }));
      try {
        const r = await api.importBooks(chunk);
        added.push(...r.added);
        skippedDup += r.skipped;
        failed     += r.invalid;
      } catch (err) {
        console.warn("Import batch failed:", err.message);
        failed += chunk.length;
      }
    }

    setResult({ added: added.length, skipped: skippedDup, failed });
    setStage("done");
    onImported(added);
  };

  return (
    <div onClick={onClose} style={{ position:"fixed", inset:0, background:"#00000099", zIndex:200, display:"flex", alignItems: isMobile ? "flex-end" : "flex-start", justifyContent:"center", padding: isMobile ? 0 : "12px 8px", overflowY: isMobile ? "hidden" : "auto" }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Import from Goodreads" onClick={e=>e.stopPropagation()} style={{ background:C.bg2, border:`1px solid ${C.border}`, borderRadius: isMobile ? "16px 16px 0 0" : 8, padding: isMobile ? "0 16px 20px" : "20px 16px", width:"100%", maxWidth:620, overflowY:"auto", maxHeight: isMobile ? "92dvh" : "none", paddingBottom: isMobile ? `calc(20px + env(safe-area-inset-bottom))` : undefined }}>
        {isMobile && <div style={{ width:36, height:4, background:"#3d2f5e", borderRadius:2, margin:"10px auto 16px" }} />}

        {/* Header */}
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:20 }}>
          <div>
            <div style={{ fontFamily:"'Playfair Display',serif", fontSize:19, color:C.accent, fontStyle:"italic" }}>Import from Goodreads</div>
            <div style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer, marginTop:3 }}>
              Export your library from Goodreads → My Books → Import/Export → Export Library
            </div>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} style={{ background:"transparent", border:"none", color:C.dim, fontSize:20, cursor:"pointer", lineHeight:1, padding:6 }}>✕</button>
        </div>

        {/* Upload stage */}
        {stage === "upload" && (
          <div>
            <div style={{ border:`2px dashed ${C.border}`, borderRadius:6, padding:40, textAlign:"center", cursor:"pointer" }}
              onClick={() => fileRef.current?.click()}>
              <div style={{ marginBottom:10, display:"flex", justifyContent:"center", color:C.accent2 }} aria-hidden="true"><FolderOpen size={34} /></div>
              <div style={{ fontFamily:"'Playfair Display',serif", fontSize:16, color:C.text }}>Drop your CSV here or click to browse</div>
              <div style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer, marginTop:6 }}>goodreads_library_export.csv</div>
              <input ref={fileRef} type="file" accept=".csv" onChange={handleFile} style={{ display:"none" }} />
            </div>
            {error && <div style={{ color:"#e05050", fontFamily:"var(--font-ui)", fontSize:12, marginTop:10 }}>{error}</div>}
            <div style={{ marginTop:16, fontFamily:"'EB Garamond',serif", fontSize:13, color:C.dimmer, fontStyle:"italic", lineHeight:1.6 }}>
              Only books from your "Read" shelf will be imported. Covers are automatically fetched from Open Library using the ISBN. Genres and trigger warnings can be added afterwards.
            </div>
          </div>
        )}

        {/* Preview stage */}
        {stage === "preview" && (
          <div>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:12 }}>
              <div style={{ fontFamily:"var(--font-ui)", fontSize:12, color:C.dim }}>
                {selected.size} of {parsed.length} books selected
                {skipped > 0 && (
                  <span style={{ color:C.dimmer }}> · {skipped} already in library, skipped</span>
                )}
              </div>
              <button onClick={toggleAll} style={{ background:"transparent", border:`1px solid ${C.border}`, borderRadius:3, color:C.dim, fontFamily:"var(--font-ui)", fontSize:11, padding:"4px 10px", cursor:"pointer" }}>
                {selected.size === parsed.length ? "Deselect all" : "Select all"}
              </button>
            </div>

            <div style={{ display:"flex", flexDirection:"column", gap:6, maxHeight:340, overflowY:"auto", paddingRight:4 }}>
              {parsed.map((book, i) => (
                <div key={i} onClick={() => toggle(i)}
                  style={{ display:"flex", alignItems:"center", gap:10, padding:"11px 10px", borderRadius:4, border:`1px solid ${selected.has(i)?C.accent+55:C.border}`, background:selected.has(i)?C.accent+"11":"transparent", cursor:"pointer", transition:"all 0.12s" }}>
                  <div style={{ width:22, height:22, borderRadius:4, border:`2px solid ${selected.has(i)?C.accent:C.border}`, background:selected.has(i)?C.accent:"transparent", flexShrink:0, display:"flex", alignItems:"center", justifyContent:"center" }}>
                    {selected.has(i) && <span style={{ color:C.bg, fontSize:13, lineHeight:1, fontWeight:700 }}>✓</span>}
                  </div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontFamily:"'EB Garamond',serif", fontSize:14, color:C.text, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{book.title}</div>
                    <div style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer }}>
                      {book.author}{book.total_pages ? ` · ${book.total_pages}pp` : ""}{book.date_read ? ` · ${book.date_read.slice(0,4)}` : ""}
                    </div>
                  </div>
                  {book.isbn && <div style={{ fontFamily:"var(--font-ui)", fontSize:10, color:C.accent2, flexShrink:0 }} title="Has an ISBN — a cover will be looked up"><ImageIcon size={13} aria-label="Cover will be looked up" /></div>}
                </div>
              ))}
            </div>

            <div style={{ display:"flex", flexDirection:"column", gap:8, marginTop:16 }}>
              <button onClick={doImport} disabled={selected.size === 0}
                style={{ background:`linear-gradient(135deg,${C.accent},${C.accent2})`, border:"none", borderRadius:6, color:C.bg, fontFamily:"'Playfair Display',serif", fontSize:14, fontWeight:700, padding:"12px 22px", cursor:selected.size?'pointer':'not-allowed', opacity:selected.size?1:0.5, width:"100%" }}>
                Import {selected.size} book{selected.size!==1?"s":""}
              </button>
              <button onClick={onClose} style={{ background:"transparent", border:`1px solid ${C.border}`, borderRadius:6, color:C.dim, fontFamily:"var(--font-ui)", fontSize:12, padding:"11px 14px", cursor:"pointer", width:"100%" }}>Cancel</button>
            </div>
          </div>
        )}

        {/* Importing stage */}
        {stage === "importing" && (
          <div style={{ textAlign:"center", padding:"20px 0" }}>
            <div style={{ fontFamily:"'Playfair Display',serif", fontSize:18, color:C.accent, marginBottom:16 }}>Importing your books…</div>
            <div style={{ background:C.bg, borderRadius:20, height:8, overflow:"hidden", margin:"0 auto 16px", maxWidth:400 }}>
              <div style={{ height:"100%", background:`linear-gradient(90deg,${C.accent},${C.accent2})`, width:`${(progress.done/progress.total)*100}%`, transition:"width 0.3s", borderRadius:20 }} />
            </div>
            <div style={{ fontFamily:"var(--font-ui)", fontSize:12, color:C.dimmer }}>{progress.done} / {progress.total}</div>
            {progress.current && (
              <div style={{ fontFamily:"'EB Garamond',serif", fontSize:13, color:C.dim, marginTop:8, fontStyle:"italic" }}>"{progress.current}"</div>
            )}
          </div>
        )}

        {/* Done stage */}
        {stage === "done" && (
          <div style={{ textAlign:"center", padding:"20px 0" }}>
            <div style={{ marginBottom:12, display:"flex", justifyContent:"center", color:C.accent }} aria-hidden="true"><PartyPopper size={40} /></div>
            <div style={{ fontFamily:"'Playfair Display',serif", fontSize:18, color:C.accent }}>Import complete!</div>
            <div style={{ fontFamily:"'EB Garamond',serif", fontSize:14, color:C.dim, marginTop:8 }}>
              {result.added} book{result.added!==1?"s":""} added to the library.
              {result.skipped > 0 && ` ${result.skipped} already in the library ${result.skipped!==1?"were":"was"} skipped.`}
              {result.failed > 0 && ` ${result.failed} couldn't be imported.`}
              {" "}You can add genres and trigger warnings by clicking into each book.
            </div>
            <button onClick={onClose} style={{ background:`linear-gradient(135deg,${C.accent},${C.accent2})`, border:"none", borderRadius:3, color:C.bg, fontFamily:"'Playfair Display',serif", fontSize:13, fontWeight:700, padding:"9px 22px", cursor:"pointer", marginTop:20 }}>
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
