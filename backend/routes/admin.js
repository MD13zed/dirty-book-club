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
          id: book.id, title: book.title, author: book.author, series: book.series,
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

// GET /api/admin/duplicates — books that look like the same book entered twice
// (same title once a trailing "(Series Book 2)" is ignored, and the same author or one has none).
router.get("/duplicates", async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT b.id, b.title, b.author, b.series, b.cover_url, b.total_pages, b.botm_month, b.added_at,
             regexp_replace(lower(regexp_replace(b.title, '\\s*\\([^)]*\\)\\s*$', '')), '[^a-z0-9]+', '', 'g') AS tkey,
             regexp_replace(lower(COALESCE(b.author, '')), '[^a-z0-9]+', '', 'g') AS akey,
             (SELECT COUNT(*) FROM reviews r WHERE r.book_id = b.id)::int          AS reviews,
             (SELECT COUNT(*) FROM reading_progress p WHERE p.book_id = b.id)::int AS readers,
             EXISTS (SELECT 1 FROM nominations n WHERE n.book_id = b.id)           AS nominated
      FROM books b`);
    const byTitle = new Map();
    for (const b of rows) {
      if (b.tkey.length < 3) continue;
      if (!byTitle.has(b.tkey)) byTitle.set(b.tkey, []);
      byTitle.get(b.tkey).push(b);
    }
    const groups = [];
    for (const list of byTitle.values()) {
      if (list.length < 2) continue;
      const byAuthor = new Map();
      for (const b of list.filter(x => x.akey)) { if (!byAuthor.has(b.akey)) byAuthor.set(b.akey, []); byAuthor.get(b.akey).push(b); }
      const authorless = list.filter(x => !x.akey);
      const buckets = [...byAuthor.values()];
      if (!buckets.length) buckets.push([]);
      // books with no author recorded join the biggest author group (or form their own)
      buckets.sort((a, b) => b.length - a.length)[0].push(...authorless);
      for (const g of buckets) if (g.length >= 2) groups.push(g.map(({ tkey, akey, ...b }) => b));
    }
    res.json(groups);
  } catch (e) { fail(res, e); }
});

// POST /api/admin/books/merge { keep_id, remove_ids: [...] }
// Moves everything useful from the duplicates onto the one you keep, then deletes the duplicates.
router.post("/books/merge", async (req, res) => {
  const { keep_id, remove_ids } = req.body || {};
  if (!isUuid(keep_id) || !Array.isArray(remove_ids) || !remove_ids.length || remove_ids.length > 10 || !remove_ids.every(isUuid) || remove_ids.includes(keep_id))
    return res.status(400).json({ error: "Choose one book to keep and 1–10 different books to merge into it" });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: [keep] } = await client.query("SELECT * FROM books WHERE id = $1 FOR UPDATE", [keep_id]);
    const { rows: gone } = await client.query("SELECT * FROM books WHERE id = ANY($1) FOR UPDATE", [remove_ids]);
    if (!keep || gone.length !== remove_ids.length) { await client.query("ROLLBACK"); return res.status(404).json({ error: "Book not found" }); }

    for (const r of gone) {
      // Reviews and reading progress: move them unless that member already has one on the kept book
      await client.query(`UPDATE reviews SET book_id = $1 WHERE book_id = $2
                          AND member_id NOT IN (SELECT member_id FROM reviews WHERE book_id = $1)`, [keep_id, r.id]);
      await client.query(`UPDATE reading_progress SET book_id = $1 WHERE book_id = $2
                          AND member_id NOT IN (SELECT member_id FROM reading_progress WHERE book_id = $1)`, [keep_id, r.id]);
      // A nomination (with its votes) moves across if the kept book isn't already nominated
      await client.query(`UPDATE nominations SET book_id = $1 WHERE book_id = $2
                          AND NOT EXISTS (SELECT 1 FROM nominations WHERE book_id = $1)`, [keep_id, r.id]);
      // Trigger warnings: keep them all. Genres: add the missing ones, up to the 8-genre limit.
      await client.query(`INSERT INTO book_tw (book_id, tag) SELECT $1, tag FROM book_tw WHERE book_id = $2 ON CONFLICT DO NOTHING`, [keep_id, r.id]);
      const { rows: have } = await client.query("SELECT genre FROM book_genres WHERE book_id = $1", [keep_id]);
      const { rows: extra } = await client.query(
        `SELECT genre FROM book_genres WHERE book_id = $1 AND genre NOT IN (SELECT genre FROM book_genres WHERE book_id = $2) ORDER BY genre`, [r.id, keep_id]);
      for (const g of extra.slice(0, Math.max(0, 8 - have.length))) {
        await client.query("INSERT INTO book_genres (book_id, genre) VALUES ($1, $2) ON CONFLICT DO NOTHING", [keep_id, g.genre]);
      }
      // Fill gaps on the kept book from the duplicate (never overwrite what's there)
      await client.query(
        `UPDATE books k SET
           cover_url      = CASE WHEN COALESCE(k.cover_url, '') = '' THEN r.cover_url ELSE k.cover_url END,
           series         = CASE WHEN COALESCE(k.series, '') = ''    THEN r.series    ELSE k.series    END,
           author         = CASE WHEN COALESCE(k.author, '') = ''    THEN r.author    ELSE k.author    END,
           total_pages    = COALESCE(k.total_pages, r.total_pages),
           date_read      = COALESCE(k.date_read, r.date_read),
           botm_due       = CASE WHEN k.botm_month IS NULL THEN r.botm_due       ELSE k.botm_due       END,
           botm_questions = CASE WHEN k.botm_month IS NULL THEN r.botm_questions ELSE k.botm_questions END,
           botm_month     = COALESCE(k.botm_month, r.botm_month)
         FROM books r WHERE k.id = $1 AND r.id = $2`, [keep_id, r.id]);
    }
    await client.query("DELETE FROM books WHERE id = ANY($1)", [remove_ids]);   // whatever couldn't move goes with them
    await client.query("COMMIT");
    res.json({ merged: remove_ids.length, kept: keep.title });
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    fail(res, e);
  } finally {
    client.release();
  }
});

module.exports = router;
