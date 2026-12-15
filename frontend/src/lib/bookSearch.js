import { api } from "../api";

// Search results (Open Library, Google Books) often embed series info in the title itself, e.g.
// "Twisted Trails (Rogue Riders Duet Book 2)" or "The Name of the Wind (The Kingkiller Chronicle, #1)".
// Our library stores series separately, so for matching/dedup (and when filling the form) we strip
// that trailing parenthetical. Returns { title, series } — series is "" if nothing was stripped.
export function stripSeriesFromTitle(rawTitle) {
  if (!rawTitle) return { title: "", series: "" };
  const match = rawTitle.match(/^(.+?)\s*\((.+)\)\s*$/);
  if (!match) return { title: rawTitle.trim(), series: "" };

  const core   = match[1].trim();
  const inside = match[2].trim();

  // Only treat the parenthetical as series info if it looks like one —
  // contains "book N", "#N", "series", "duet", "trilogy", etc. Otherwise
  // it might just be a subtitle/clarification and shouldn't be stripped.
  if (/book\s*\d|#\s*\d|\bseries\b|\bduet\b|\btrilogy\b|\bsaga\b/i.test(inside)) {
    return { title: core, series: inside };
  }
  return { title: rawTitle.trim(), series: "" };
}

// Searches through our own backend (never straight from the browser — some mobile networks block Open Library).
export async function searchOpenLibrary(query, onMeta) {
  if (!query || query.length < 3) { onMeta?.("skip<3"); return []; }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000); // 5s — server-to-server is fast
  try {
    const results = await api.searchBooks(query, controller.signal);
    clearTimeout(timeout);
    onMeta?.(`ok:${results.length}`);
    return results;
  } catch (e) {
    clearTimeout(timeout);
    onMeta?.(`threw:${e?.name || "Err"}`);
    return [];
  }
}

// Title+author fingerprint for spotting books already in the library.
export function normalizeKey(title, author) {
  const norm = s => (s || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
  const { title: coreTitle } = stripSeriesFromTitle(title);
  return `${norm(coreTitle)}|${norm(author)}`;
}
