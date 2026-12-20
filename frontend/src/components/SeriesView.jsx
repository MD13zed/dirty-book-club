import { Layers, Check } from "lucide-react";
import { coverSrc } from "../api";
import { clickable } from "../lib/a11y";
import { buildSeries } from "../lib/series";
import { EmptyState } from "./StateMessage";

// Every series with two or more books in the library, in order, with what to read next.
export default function SeriesView({ C, isMobile, books, myProgressMap, onOpenBook }) {
  const series = buildSeries(books, myProgressMap);
  const ui = { fontFamily: "var(--font-ui)" };
  return (
    <div style={{ padding: isMobile ? "16px 12px" : "24px", maxWidth: 820, margin: "0 auto" }}>
      <p style={{ fontFamily: "var(--font-body)", fontSize: 15, color: C.dim, fontStyle: "italic", marginBottom: 20 }}>
        Every series in the library, in reading order. Series you’re partway through come first.
      </p>
      {series.length === 0 && <EmptyState icon={<Layers size={36} />} title="No series yet" hint="Add the same series name (with #1, #2…) to two books and it shows up here" />}
      <ul style={{ listStyle: "none", display: "flex", flexDirection: "column", gap: 14 }}>
        {series.map(s => (
          <li key={s.name} style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "16px 18px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
              <h2 style={{ fontFamily: "var(--font-display)", fontSize: 19, fontWeight: 700, color: C.text }}>{s.name}</h2>
              <span style={{ ...ui, fontSize: 12.5, color: C.muted }}>{s.finishedCount} of {s.books.length} finished</span>
            </div>
            <div style={{ display: "flex", gap: 10, overflowX: "auto", padding: "12px 2px 6px" }}>
              {s.books.map(({ book, number }) => {
                const st = myProgressMap[book.id]?.status;
                return (
                  <button key={book.id} type="button" onClick={() => onOpenBook(book)} aria-label={`${book.title}${number != null ? `, book ${number}` : ""}${st === "finished" ? ", finished" : ""}`}
                    style={{ flex: "0 0 auto", width: 64, background: "none", border: "none", padding: 0, textAlign: "left" }}>
                    <div style={{ position: "relative", width: 64, aspectRatio: "2 / 3", borderRadius: 3, overflow: "hidden", background: C.vdark, boxShadow: "0 4px 8px -2px #000a" }}>
                      {book.cover_url && <img src={coverSrc(book.cover_url)} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
                      {st === "finished" && <span style={{ position: "absolute", right: 3, bottom: 3, background: "#409060", borderRadius: "50%", width: 18, height: 18, display: "flex", alignItems: "center", justifyContent: "center" }}><Check size={12} color="#fff" aria-hidden="true" /></span>}
                    </div>
                    <div style={{ ...ui, fontSize: 11.5, color: C.muted, marginTop: 4 }}>{number != null ? `#${number}` : "—"}</div>
                  </button>
                );
              })}
            </div>
            {s.next && (
              <div {...clickable(() => onOpenBook(s.next.book), `Open ${s.next.book.title}`)} style={{ ...ui, fontSize: 13, color: C.accent, cursor: "pointer", marginTop: 4, borderRadius: 4 }}>
                Next up: <strong>{s.next.book.title}</strong>{s.next.number != null ? ` (#${s.next.number})` : ""}
              </div>
            )}
            {!s.next && s.finishedCount === s.books.length && <div style={{ ...ui, fontSize: 13, color: "#6fb38a", marginTop: 4 }}>You’ve read everything we have of this series.</div>}
            {s.missing.length > 0 && <div style={{ ...ui, fontSize: 12.5, color: C.dim, marginTop: 4 }}>Not in the library yet: {s.missing.map(n => `#${n}`).join(", ")}</div>}
          </li>
        ))}
      </ul>
    </div>
  );
}
