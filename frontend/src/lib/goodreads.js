import { api } from "../api";

// Reads a Goodreads library export (CSV text) and returns the books on the "read" shelf.
export function parseGoodreadsCSV(text) {
  const lines = text.split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];

  // Parse CSV row respecting quoted fields
  function parseRow(line) {
    const cells = [];
    let cur = "", inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"' && inQ && line[i+1] === '"') { cur += '"'; i++; }
      else if (ch === '"') { inQ = !inQ; }
      else if (ch === ',' && !inQ) { cells.push(cur.trim()); cur = ""; }
      else { cur += ch; }
    }
    cells.push(cur.trim());
    return cells;
  }

  const headers = parseRow(lines[0]).map(h => h.toLowerCase().replace(/\s+/g,"_"));
  const col = (row, name) => {
    const i = headers.indexOf(name);
    return i >= 0 ? (row[i] || "").replace(/^=?"?|"?$/g, "").trim() : "";
  };

  // Goodreads puts series info inside the title: "The Name of the Wind (The Kingkiller Chronicle, #1)"
  // Extract it into a separate series field
  function extractSeries(rawTitle) {
    const match = rawTitle.match(/^(.+?)\s*\((.+?),?\s*#([\d.]+)\)\s*$/);
    if (match) {
      return {
        title:  match[1].trim(),
        series: `${match[2].trim()} #${match[3]}`,
      };
    }
    return { title: rawTitle, series: "" };
  }

  const books = [];
  for (let i = 1; i < lines.length; i++) {
    const row = parseRow(lines[i]);
    if (row.length < 3) continue;

    const shelf = col(row, "exclusive_shelf");
    if (shelf !== "read") continue;

    const rawTitle = col(row, "title");
    if (!rawTitle) continue;

    const { title, series } = extractSeries(rawTitle);

    // Parse date — Goodreads exports as YYYY/MM/DD
    const rawDate = col(row, "date_read");
    let date_read = "";
    if (rawDate) {
      const parts = rawDate.split("/");
      if (parts.length === 3) date_read = `${parts[0]}-${parts[1].padStart(2,"0")}-${parts[2].padStart(2,"0")}`;
      else if (parts.length === 1 && parts[0].length === 4) date_read = `${parts[0]}-01-01`;
    }

    const isbn13 = col(row, "isbn13").replace(/[^0-9]/g,"");
    const isbn   = col(row, "isbn").replace(/[^0-9]/g,"");

    books.push({
      title,
      series,
      author:      col(row, "author"),
      total_pages: parseInt(col(row, "number_of_pages")) || null,
      date_read:   date_read || null,
      isbn:        isbn13 || isbn || "",
      cover_url:   "",
      genres:      [],
      trigger_warnings: [],
    });
  }
  return books;
}

// Finds covers for a list of ISBNs through OUR server (never straight from the browser — some mobile
// networks block Open Library). 25 ISBNs per request. Returns { isbn: coverUrl }; missing = no cover.
export async function fetchCoversByISBN(isbns) {
  const unique = [...new Set(isbns.filter(Boolean))];
  const covers = {};
  for (let i = 0; i < unique.length; i += 25) {
    try {
      const r = await api.getCoversByISBN(unique.slice(i, i + 25));
      Object.assign(covers, r.covers || {});
    } catch { /* no covers for this batch is fine — the import carries on */ }
  }
  return covers;
}
