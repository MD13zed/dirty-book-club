// Series are stored as text like "Hiney Badger Chronicles #4". This groups the library by series name,
// orders each series by book number, and works out what you should read next.

export function parseSeries(raw) {
  const s = String(raw || "").trim();
  const m = /^(.*?)[\s,]*#\s*(\d+(?:\.\d+)?)\s*$/.exec(s);
  return m ? { name: m[1].trim(), number: Number(m[2]) } : { name: s, number: null };
}

// Returns series with 2+ books in the library:
//   { name, books: [{ book, number }], finishedCount, next, missing: [numbers not in the library yet] }
export function buildSeries(books, myProgressMap = {}) {
  const map = new Map();
  for (const b of books) {
    const { name, number } = parseSeries(b.series);
    if (!name || /^standalone/i.test(name)) continue;
    const key = name.toLowerCase();
    if (!map.has(key)) map.set(key, { name, books: [] });
    map.get(key).books.push({ book: b, number });
  }
  const out = [];
  for (const s of map.values()) {
    if (s.books.length < 2) continue;
    s.books.sort((a, b) => (a.number ?? 1e9) - (b.number ?? 1e9) || a.book.title.localeCompare(b.book.title));
    const status = (x) => myProgressMap[x.book.id]?.status;
    const finished = s.books.filter(x => status(x) === "finished");
    const lastNum = finished.map(x => x.number).filter(n => n != null);
    const lastFinished = lastNum.length ? Math.max(...lastNum) : null;
    // Next up: the first book you haven't finished or dropped that comes after the last one you finished
    const next = s.books.find(x => !["finished", "dnf"].includes(status(x)) && (lastFinished === null || x.number === null || x.number > lastFinished)) || null;
    const nums = s.books.map(x => x.number).filter(n => n != null && Number.isInteger(n));
    const have = new Set(nums);
    const missing = [];
    for (let n = 1; n <= (nums.length ? Math.max(...nums) : 0); n++) if (!have.has(n)) missing.push(n);
    out.push({ ...s, finishedCount: finished.length, next, missing });
  }
  // Series you're partway through first, then the rest A–Z
  return out.sort((a, b) => (Number(!!b.finishedCount && !!b.next) - Number(!!a.finishedCount && !!a.next)) || a.name.localeCompare(b.name));
}
