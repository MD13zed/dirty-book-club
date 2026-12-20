const router = require("express").Router();
const pool   = require("../db/pool");
const { auth } = require("../middleware/auth");
const { fail, uuidParam } = require("../http");
const { clubYear } = require("../clubtime");

router.param("id", uuidParam);

// GET /api/wrapped/:id?year=2026 — one member's year in books, worked out from their finished books
router.get("/:id", auth, async (req, res) => {
  try {
    const thisYear = clubYear();
    const year = req.query.year ? Number(req.query.year) : thisYear;
    if (!Number.isInteger(year) || year < 2000 || year > thisYear) return res.status(400).json({ error: "Invalid year" });
    const start = `${year}-01-01`, next = `${year + 1}-01-01`;
    const id = req.params.id;

    const { rows: [m] } = await pool.query("SELECT id, COALESCE(display_name, username) AS name, avatar_url FROM members WHERE id = $1", [id]);
    if (!m) return res.status(404).json({ error: "Not found" });

    const { rows: finished } = await pool.query(
      `SELECT b.id, b.title, b.author, b.cover_url, b.total_pages AS pages, b.botm_month,
              EXTRACT(MONTH FROM rp.finished_at)::int AS month, to_char(rp.finished_at, 'YYYY-MM-DD') AS finished_on,
              r.rating, r.spice
       FROM reading_progress rp
       JOIN books b ON b.id = rp.book_id
       LEFT JOIN reviews r ON r.book_id = b.id AND r.member_id = rp.member_id
       WHERE rp.member_id = $1 AND rp.status = 'finished' AND rp.finished_at >= $2 AND rp.finished_at < $3
       ORDER BY rp.finished_at, b.title`, [id, start, next]);

    const { rows: yearRows } = await pool.query(
      `SELECT DISTINCT EXTRACT(YEAR FROM finished_at)::int AS y FROM reading_progress
       WHERE member_id = $1 AND status = 'finished' AND finished_at IS NOT NULL ORDER BY y DESC`, [id]);
    const years = [...new Set([thisYear, ...yearRows.map(r => r.y)])].sort((a, b) => b - a);

    const bookIds = finished.map(b => b.id);
    const pick = (b) => b && { id: b.id, title: b.title, author: b.author, cover_url: b.cover_url };

    const monthly = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, finished: 0 }));
    finished.forEach(b => { monthly[b.month - 1].finished++; });
    const busiest = monthly.reduce((a, b) => (b.finished > a.finished ? b : a), monthly[0]);

    const rated = finished.filter(b => b.rating > 0);
    const topRated = [...rated].sort((a, b) => b.rating - a.rating || (b.pages || 0) - (a.pages || 0)).slice(0, 3)
      .map(b => ({ ...pick(b), rating: b.rating }));
    const spicy = finished.filter(b => b.spice > 0).sort((a, b) => b.spice - a.spice)[0];
    const withPages = finished.filter(b => b.pages > 0);
    const longest  = [...withPages].sort((a, b) => b.pages - a.pages)[0];
    const shortest = [...withPages].sort((a, b) => a.pages - b.pages)[0];

    let genres = [];
    if (bookIds.length) {
      ({ rows: genres } = await pool.query(
        `SELECT genre, COUNT(*)::int AS count FROM book_genres WHERE book_id = ANY($1)
         GROUP BY genre ORDER BY count DESC, genre LIMIT 3`, [bookIds]));
    }
    const { rows: [dnf] } = await pool.query(
      `SELECT COUNT(*)::int AS n FROM reading_progress WHERE member_id = $1 AND status = 'dnf' AND updated_at >= $2 AND updated_at < $3`,
      [id, start, next]);
    const { rows: [rev] } = await pool.query(
      `SELECT COUNT(*)::int AS n FROM reviews WHERE member_id = $1 AND (rating > 0 OR spice IS NOT NULL OR COALESCE(notes, '') <> '')
         AND updated_at >= $2 AND updated_at < $3`, [id, start, next]);

    res.json({
      member: m, year, years,
      finished: finished.length,
      pages: finished.reduce((s, b) => s + (b.pages || 0), 0),
      by_month: monthly,
      busiest_month: busiest.finished ? busiest : null,
      avg_rating: rated.length ? Math.round((rated.reduce((s, b) => s + b.rating, 0) / rated.length) * 10) / 10 : null,
      top_rated: topRated,
      spiciest: spicy ? { ...pick(spicy), spice: spicy.spice } : null,
      longest:  longest  ? { ...pick(longest),  pages: longest.pages }  : null,
      shortest: shortest ? { ...pick(shortest), pages: shortest.pages } : null,
      first: finished[0] ? { ...pick(finished[0]), on: finished[0].finished_on } : null,
      last:  finished.length ? { ...pick(finished[finished.length - 1]), on: finished[finished.length - 1].finished_on } : null,
      botm_read: finished.filter(b => b.botm_month).length,
      top_genres: genres,
      dnf: dnf.n,
      reviews_written: rev.n,
    });
  } catch (e) { fail(res, e); }
});

module.exports = router;
