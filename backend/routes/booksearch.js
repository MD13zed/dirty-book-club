const router = require("express").Router();
const axios  = require("axios");
const { auth } = require("../middleware/auth");

// Open Library (and Google Books' image host) are unreachable from some client
// networks (carrier/DNS/content filters close the connection by hostname) and
// Google thumbnails are often http (mixed-content on an https page). These
// routes proxy the search and the cover images through our own server, which
// can reach them fine, so the client only ever talks to our own origin.
//
// Google Books also requires an API key to avoid unkeyed rate limits/403s.
// Set GOOGLE_BOOKS_API_KEY in the backend environment to enable it; if it's
// absent, search gracefully falls back to Open Library only.

const OL_SEARCH   = "https://openlibrary.org/search.json";
const GB_SEARCH   = "https://www.googleapis.com/books/v1/volumes";
const COVER_OL    = "covers.openlibrary.org";
const UA          = "TheSpicyShelf/1.0 (private book club app)";
const TIMEOUT     = 5000;
const GOOGLE_GRACE = 700; // ms we'll wait for Google *after* Open Library is ready

// ── helpers ────────────────────────────────────────────────────────────────
function stripSeries(rawTitle) {
  if (!rawTitle) return { title: "", series: "" };
  const m = rawTitle.match(/^(.+?)\s*\((.+)\)\s*$/);
  if (!m) return { title: rawTitle.trim(), series: "" };
  const inside = m[2].trim();
  if (/book\s*\d|#\s*\d|\bseries\b|\bduet\b|\btrilogy\b|\bsaga\b/i.test(inside)) {
    return { title: m[1].trim(), series: inside };
  }
  return { title: rawTitle.trim(), series: "" };
}

function normKey(title, author) {
  const norm = s => (s || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
  const { title: core } = stripSeries(title);
  return `${norm(core)}|${norm(author)}`;
}

function mapOpenLibrary(docs) {
  return (docs || []).map(d => ({
    title:       d.title || "",
    author:      (d.author_name || [])[0] || "",
    cover_url:   d.cover_i ? `https://${COVER_OL}/b/id/${d.cover_i}-M.jpg` : "",
    total_pages: d.number_of_pages_median || "",
    isbn:        (d.isbn || [])[0] || "",
    series:      (d.series || [])[0] || "",
    subjects:    (d.subject || []).slice(0, 40),   // Open Library can return 100+ tags per book
    source:      "openlibrary",
  }));
}

function mapGoogle(items) {
  return (items || []).map(it => {
    const v   = it.volumeInfo || {};
    const ids = v.industryIdentifiers || [];
    const i13 = ids.find(x => x.type === "ISBN_13");
    const i10 = ids.find(x => x.type === "ISBN_10");
    let cover = (v.imageLinks && (v.imageLinks.thumbnail || v.imageLinks.smallThumbnail)) || "";
    if (cover) cover = cover.replace(/^http:/, "https:"); // proxied client-side via coverSrc()
    return {
      title:       v.title || "",
      author:      (v.authors || [])[0] || "",
      cover_url:   cover,
      total_pages: v.pageCount || "",
      isbn:        (i13 && i13.identifier) || (i10 && i10.identifier) || "",
      series:      "",
      subjects:    (v.categories || []).slice(0, 40),
      source:      "google",
    };
  });
}

// OL is canonical (first-seen wins) but a Google duplicate backfills any
// cover / page count / isbn that OL was missing. Capped at 8.
function merge(ol, google) {
  const byKey = new Map();
  const order = [];
  for (const r of [...ol, ...google]) {
    if (!r.title) continue;
    const k = normKey(r.title, r.author);
    if (!byKey.has(k)) { byKey.set(k, { ...r }); order.push(k); }
    else {
      const kept = byKey.get(k);
      if (!kept.cover_url   && r.cover_url)   kept.cover_url   = r.cover_url;
      if (!kept.total_pages && r.total_pages) kept.total_pages = r.total_pages;
      if (!kept.isbn        && r.isbn)        kept.isbn        = r.isbn;
    }
  }
  return order.slice(0, 8).map(k => byKey.get(k));
}

// ── GET /api/booksearch?q=... ───────────────────────────────────────────────
// Login required: without it this is a free public search proxy that also spends our Google Books quota.
router.get("/", auth, async (req, res) => {
  const q = (req.query.q || "").toString().trim();
  if (q.length < 3) return res.json([]);

  const olReq = axios.get(OL_SEARCH, {
    params:  { q, limit: 6, fields: "key,title,author_name,cover_i,number_of_pages_median,first_publish_year,isbn,subject,series" },
    timeout: TIMEOUT,
    headers: { "User-Agent": UA },
  });

  const key = process.env.GOOGLE_BOOKS_API_KEY;
  const gbReq = key
    ? axios.get(GB_SEARCH, {
        params:  { q, maxResults: 6, printType: "books", country: process.env.GOOGLE_BOOKS_COUNTRY || "US", key },
        timeout: TIMEOUT,
        headers: { "User-Agent": UA },
      })
    : Promise.reject(new Error("no google books key"));

  let olOk = false, gbOk = false;
  const olP = olReq.then(r => { olOk = true; return mapOpenLibrary(r.data && r.data.docs); }).catch(() => []);
  const gbP = gbReq.then(r => { gbOk = true; return mapGoogle(r.data && r.data.items); }).catch(() => []);

  // Wait for Open Library (canonical), then give Google only a short grace
  // window — a slow Google can't drag the whole response out. If Google was
  // already done (common), this resolves instantly.
  const ol = await olP;
  const gb = await Promise.race([gbP, new Promise(r => setTimeout(() => r([]), GOOGLE_GRACE))]);

  // Both upstreams failed (and Google was actually attempted) → surface an error.
  if (!olOk && !gbOk && key) {
    return res.status(502).json({ error: "search upstream failed" });
  }
  res.json(merge(ol, gb));
});

// ── POST /api/booksearch/covers  { isbns: ["978…", …] } ─────────────────────
// Goodreads import: find a cover for up to 25 ISBNs in ONE Open Library request (done here, because
// some mobile networks block Open Library). Returns { covers: { "<isbn>": "<cover url>" } } — books
// with no cover are simply left out. The URLs are covers.openlibrary.org, which /cover below serves.
router.post("/covers", auth, async (req, res) => {
  const raw = Array.isArray(req.body && req.body.isbns) ? req.body.isbns : [];
  const isbns = [...new Set(
    raw.map(x => String(x).replace(/[^0-9Xx]/g, "").toUpperCase()).filter(x => /^(\d{9}[\dX]|\d{13})$/.test(x))
  )].slice(0, 25);
  if (!isbns.length) return res.json({ covers: {} });
  try {
    const r = await axios.get("https://openlibrary.org/api/books", {
      params:  { bibkeys: isbns.map(i => `ISBN:${i}`).join(","), format: "json", jscmd: "data" },
      timeout: 8000,
      headers: { "User-Agent": UA },
    });
    const covers = {};
    for (const isbn of isbns) {
      const b = r.data && r.data[`ISBN:${isbn}`];
      const url = b && b.cover && (b.cover.medium || b.cover.large || b.cover.small);
      try { if (url && new URL(url).hostname === COVER_OL) covers[isbn] = url; } catch { /* ignore bad url */ }
    }
    res.json({ covers });
  } catch (e) {
    console.warn("Cover lookup failed:", e.message);
    res.json({ covers: {} });      // no covers is fine — the import carries on without them
  }
});

// ── GET /api/booksearch/cover?u=<encoded cover url> ─────────────────────────
// <img> tags can't send an auth header, so this is unauthenticated but
// host-locked (covers.openlibrary.org + Google's book image hosts). Always
// fetched over https (Google thumbnails are frequently http).
router.get("/cover", async (req, res) => {
  const u = (req.query.u || "").toString();
  let parsed;
  try { parsed = new URL(u); } catch { return res.status(400).send("bad url"); }
  const host = parsed.hostname;
  const allowed =
    host === COVER_OL ||
    host === "books.google.com" ||
    host.endsWith(".googleusercontent.com");
  if (!allowed) return res.status(400).send("host not allowed");
  parsed.protocol = "https:";
  try {
    const upstream = await axios.get(parsed.toString(), {
      responseType: "arraybuffer",
      timeout: TIMEOUT,
      maxRedirects: 3,
      maxContentLength: 2 * 1024 * 1024,   // covers are small; refuse anything big
      maxBodyLength:    2 * 1024 * 1024,
      headers: { "User-Agent": UA },
    });
    const type = String(upstream.headers["content-type"] || "");
    if (!/^image\//i.test(type)) return res.status(502).send("not an image");   // never relay non-image content
    res.set("Content-Type", type);
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Cache-Control", "public, max-age=604800, immutable");
    res.send(Buffer.from(upstream.data));
  } catch (e) {
    res.status(502).send("cover upstream failed");
  }
});

module.exports = router;
