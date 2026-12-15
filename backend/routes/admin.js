const router       = require("express").Router();
const pool         = require("../db/pool");
const { auth }     = require("../middleware/auth");
const requireAdmin = require("../middleware/requireAdmin");
const { announceBookOfTheMonth, postTbrPoll } = require("../discord");
const { fail, isUuid, uuidParam } = require("../http");

const MONTH_RE = /^(January|February|March|April|May|June|July|August|September|October|November|December) \d{4}$/;

router.param("id", uuidParam);

router.use(auth, requireAdmin);

// GET /api/admin/stats
router.get("/stats", async (req, res) => {
  try {
    const { rows: [{ total_books }] }   = await pool.query("SELECT COUNT(*) AS total_books FROM books");
    const { rows: [{ total_reviews }] } = await pool.query("SELECT COUNT(*) AS total_reviews FROM reviews");
    const { rows: [{ total_members }] } = await pool.query("SELECT COUNT(*) AS total_members FROM members");
    const { rows: [{ avg_rating }] }    = await pool.query("SELECT ROUND(AVG(rating)::numeric,2) AS avg_rating FROM reviews WHERE rating>0");
    const { rows: [{ total_pages }] }   = await pool.query(`
      SELECT COALESCE(SUM(b.total_pages),0)::int AS total_pages
      FROM reading_progress rp JOIN books b ON b.id = rp.book_id
      WHERE rp.status = 'finished' AND b.total_pages IS NOT NULL
    `);
    const { rows: [top_rated] } = await pool.query(`
      SELECT b.title, b.author, ROUND(AVG(r.rating)::numeric,1) AS avg, COUNT(*)::int AS cnt
      FROM reviews r JOIN books b ON b.id = r.book_id
      WHERE r.rating > 0
      GROUP BY b.id, b.title, b.author
      HAVING COUNT(*) >= 2
      ORDER BY avg DESC, cnt DESC LIMIT 1
    `);

    const { rows: top_books } = await pool.query(
      `SELECT b.title, b.author, ROUND(AVG(r.rating)::numeric,1) AS avg, COUNT(r.id) AS reviews
       FROM books b JOIN reviews r ON r.book_id=b.id AND r.rating>0
       GROUP BY b.id, b.title, b.author ORDER BY avg DESC, reviews DESC LIMIT 5`
    );
    const { rows: genre_counts } = await pool.query(
      `SELECT genre, COUNT(*) AS count FROM book_genres GROUP BY genre ORDER BY count DESC`
    );
    const { rows: recent_activity } = await pool.query(
      `SELECT 'review' AS type, r.updated_at AS ts, m.display_name AS member, b.title AS book
       FROM reviews r JOIN members m ON m.id=r.member_id JOIN books b ON b.id=r.book_id
       ORDER BY ts DESC LIMIT 10`
    );

    res.json({ total_books, total_reviews, total_members, avg_rating, total_pages, top_rated: top_rated||null, top_books, genre_counts, recent_activity });
  } catch (e) { fail(res, e); }
});

// GET /api/admin/members
router.get("/members", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, discord_id, username, display_name, is_admin, joined_at, last_seen,
              (SELECT COUNT(*) FROM reviews WHERE member_id=members.id) AS reviews
       FROM members ORDER BY joined_at DESC`
    );
    res.json(rows);
  } catch (e) { fail(res, e); }
});

// PATCH /api/admin/members/:id/admin
router.patch("/members/:id/admin", async (req, res) => {
  try {
    if (req.params.id === req.user.id) return res.status(400).json({ error: "Cannot change own admin status" });
    await pool.query("UPDATE members SET is_admin=$1 WHERE id=$2", [!!req.body.is_admin, req.params.id]);
    res.json({ updated: true });
  } catch (e) { fail(res, e); }
});

// DELETE /api/admin/members/:id
router.delete("/members/:id", async (req, res) => {
  try {
    if (req.params.id === req.user.id) return res.status(400).json({ error: "Cannot delete yourself" });
    await pool.query("DELETE FROM members WHERE id=$1", [req.params.id]);
    res.json({ deleted: true });
  } catch (e) { fail(res, e); }
});

// DELETE /api/admin/books/:id
router.delete("/books/:id", async (req, res) => {
  try {
    await pool.query("DELETE FROM books WHERE id=$1", [req.params.id]);
    res.json({ deleted: true });
  } catch (e) { fail(res, e); }
});

// POST /api/admin/botm
router.post("/botm", async (req, res) => {
  try {
    const { book_id, month, announce = true, due_date, questions } = req.body || {};
    if (!isUuid(book_id) || !month) return res.status(400).json({ error: "book_id and month required" });
    // The weekly digest sorts Book-of-the-Month picks by this, so it has to be "Month YYYY"
    if (!MONTH_RE.test(month)) return res.status(400).json({ error: 'Month must look like "October 2026"' });

    // Optional: a "finish by" date (drives the countdown on the site) and discussion questions (one per line)
    let due = null;
    if (due_date !== undefined && due_date !== null && due_date !== "") {
      const ok = typeof due_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(due_date) && !Number.isNaN(Date.parse(`${due_date}T12:00:00Z`));
      if (!ok) return res.status(400).json({ error: "Finish-by date must look like 2026-12-31" });
      due = due_date;
    }
    let qs = null;
    if (questions !== undefined && questions !== null && String(questions).trim() !== "") {
      if (typeof questions !== "string") return res.status(400).json({ error: "Questions must be text" });
      qs = questions.split("\n").map(q => q.trim()).filter(Boolean).join("\n");
      if (qs.length > 3000) return res.status(400).json({ error: "Discussion questions are too long (max 3000 characters)" });
    }

    const { rows: [book] } = await pool.query("SELECT * FROM books WHERE id=$1", [book_id]);
    if (!book) return res.status(404).json({ error: "Book not found" });

    // Only set botm_month on the newly picked book — previously picked BOTMs
    // must keep their own botm_month so BOTM history / library badges still show them.
    await pool.query("UPDATE books SET botm_month=$1, botm_due=$3, botm_questions=$4 WHERE id=$2", [month, book_id, due, qs]);
    // The pick is no longer a candidate — drop its nomination (its votes go with it)
    await pool.query("DELETE FROM nominations WHERE book_id=$1", [book_id]);

    const { rows: genreRows } = await pool.query("SELECT genre FROM book_genres WHERE book_id=$1", [book_id]);
    const genres = genreRows.map(g => g.genre);

    // Respect the "Post announcement to Discord" checkbox. This MUST be awaited:
    // on Vercel the function is frozen as soon as the response is sent, so a
    // fire-and-forget Discord call can be silently dropped.
    let result = { ok: false, thread: false };
    if (announce) {
      try {
        result = await announceBookOfTheMonth({
          title: book.title, author: book.author, series: book.series,
          genres, cover_url: book.cover_url, month, due_date: due, questions: qs,
        });
      } catch (e) {
        console.error("Discord announce error:", e.message);
        result = { ok: false, thread: false, error: e.message };
      }
    }

    // The pick itself is saved either way; `announced` reports what Discord actually did.
    res.json({
      announced:  !!announce && result.ok,
      thread:     !!announce && !!result.thread,
      warning:    announce && !result.ok ? (result.error || "Discord post failed") : undefined,
      month,
      book_title: book.title,
    });
  } catch (e) { fail(res, e); }
});

// POST /api/admin/tbr-poll — post a Discord poll from nominations
router.post("/tbr-poll", async (req, res) => {
  try {
    const { book_ids, duration_hours = 48 } = req.body || {};
    if (!Array.isArray(book_ids) || !book_ids.length) return res.status(400).json({ error: "book_ids required" });
    if (!book_ids.every(isUuid)) return res.status(400).json({ error: "Invalid book id" });
    if (book_ids.length < 2) return res.status(400).json({ error: "Need at least 2 books for a poll" });
    if (book_ids.length > 10) return res.status(400).json({ error: "Max 10 books per poll" });

    const { rows: found } = await pool.query(
      "SELECT id, title, author FROM books WHERE id=ANY($1)", [book_ids]
    );
    // Keep the order the admin picked them in
    const books = book_ids.map(id => found.find(b => b.id === id)).filter(Boolean);
    if (books.length < 2) return res.status(400).json({ error: "Need at least 2 valid books for a poll" });

    const result = await postTbrPoll({ books, duration_hours });
    if (!result.ok) return res.status(502).json({ error: `Discord rejected the poll: ${result.error}` });
    res.json({ posted: true });
  } catch (e) { fail(res, e); }
});

module.exports = router;
