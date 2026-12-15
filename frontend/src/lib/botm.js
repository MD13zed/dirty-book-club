const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

// "October 2026" → sortable number (year*12 + month); -1 if unreadable.
export function monthValue(text) {
  const [m, y] = String(text || "").trim().split(/\s+/);
  const idx = MONTHS.findIndex(x => x.toLowerCase().startsWith((m || "").slice(0, 3).toLowerCase()));
  return idx < 0 || !/^\d{4}$/.test(y || "") ? -1 : Number(y) * 12 + idx;
}

// Books that have been a Book of the Month, newest first.
export function botmBooksNewestFirst(books) {
  return books.filter(b => b.botm_month).sort((a, b) => monthValue(b.botm_month) - monthValue(a.botm_month));
}

// Whole days from today until a "YYYY-MM-DD" date (negative = already past). Local time, so it matches the reader's calendar.
export function daysUntil(isoDate) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate || ""));
  if (!m) return null;
  const due = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((due - today) / 86400000);
}
