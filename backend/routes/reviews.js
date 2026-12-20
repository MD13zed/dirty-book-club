const router = require("express").Router();
const { randomUUID: uuidv4 } = require("crypto");
const pool   = require("../db/pool");
const { auth } = require("../middleware/auth");
const { notifyReviewLeft } = require("../discord");
const { fail, isUuid, uuidParam } = require("../http");

router.param("bookId", uuidParam);

// GET /api/reviews?bookId=xxx  OR  GET /api/reviews (all) — members only
router.get("/", auth, async (req, res) => {
  try {
    if (req.query.bookId !== undefined) {
      if (!isUuid(req.query.bookId)) return res.status(400).json({ error: "Invalid id" });
      const { rows } = await pool.query(
        `SELECT r.*, m.display_name AS member_name, m.avatar_url AS member_avatar
         FROM reviews r JOIN members m ON m.id = r.member_id
         WHERE r.book_id = $1 ORDER BY r.updated_at DESC`,
        [req.query.bookId]
      );
      return res.json(rows);
    }
    const { rows } = await pool.query(
      `SELECT r.*, m.display_name AS member_name, m.avatar_url AS member_avatar
       FROM reviews r JOIN members m ON m.id = r.member_id
       ORDER BY r.updated_at DESC`
    );
    const map = {};
    rows.forEach(r => { (map[r.book_id] = map[r.book_id] || []).push(r); });
    res.json(map);
  } catch (e) { fail(res, e); }
});

// POST /api/reviews — upsert a review
router.post("/", auth, async (req, res) => {
  const { book_id, rating = 0, notes = "", silent = false } = req.body || {};
  if (!isUuid(book_id)) return res.status(400).json({ error: "book_id required" });

  const stars = Number(rating);
  if (!Number.isInteger(stars) || stars < 0 || stars > 5)
    return res.status(400).json({ error: "Rating must be a whole number from 0 to 5" });

  // Spice: 1–5, or empty/0/null to clear. If the request doesn't mention spice at all, leave it as it is.
  const body = req.body || {};
  const hasSpice = Object.prototype.hasOwnProperty.call(body, "spice");
  let spice = null;
  if (hasSpice && body.spice !== null && body.spice !== "" && Number(body.spice) !== 0) {
    spice = Number(body.spice);
    if (!Number.isInteger(spice) || spice < 1 || spice > 5)
      return res.status(400).json({ error: "Spice must be a whole number from 1 to 5" });
  }
  if (typeof notes !== "string") return res.status(400).json({ error: "Notes must be text" });
  if (notes.length > 5000) return res.status(400).json({ error: "Notes are too long (max 5000 characters)" });

  try {
    // Is this the first time this member says anything about the book? Only then is it worth a
    // Discord post — editing a typo or tweaking the stars must not re-announce the review.
    const { rows: [prev] } = await pool.query(
      "SELECT rating, notes, spice FROM reviews WHERE book_id = $1 AND member_id = $2", [book_id, req.user.id]
    );
    const hadContent = !!prev && (prev.rating > 0 || prev.spice > 0 || (prev.notes || "").trim() !== "");

    await pool.query(
      `INSERT INTO reviews (id, book_id, member_id, rating, notes, spice)
       VALUES ($1, $2, $3, $4, $5, $7::smallint)
       ON CONFLICT (book_id, member_id)
       DO UPDATE SET rating=$4, notes=$5,
                     spice = CASE WHEN $6::boolean THEN $7::smallint ELSE reviews.spice END,
                     updated_at=CURRENT_TIMESTAMP`,
      [uuidv4(), book_id, req.user.id, stars, notes, hasSpice, spice]
    );
    const { rows: [r] } = await pool.query(
      `SELECT r.*, m.display_name AS member_name, m.avatar_url AS member_avatar,
              b.title AS book_title
       FROM reviews r
       JOIN members m ON m.id = r.member_id
       JOIN books b ON b.id = r.book_id
       WHERE r.book_id = $1 AND r.member_id = $2`,
      [book_id, req.user.id]
    );

    // Discord notification — a failure here must not turn a saved review into an error
    const worthAnnouncing = stars > 0 || (r.spice > 0) || notes.trim() !== "";
    if (!hadContent && worthAnnouncing && silent !== true) {
      try {
        await notifyReviewLeft({
          book_id:     r.book_id,
          book_title:  r.book_title,
          member_name: r.member_name,
          rating:      r.rating,
          spice:       r.spice,
          notes:       r.notes,
        });
      } catch (e) { console.error("Discord notification failed:", e.message); }
    }

    res.status(201).json(r);
  } catch (e) { fail(res, e); }
});

// DELETE /api/reviews/:bookId — delete own review
router.delete("/:bookId", auth, async (req, res) => {
  try {
    await pool.query(
      "DELETE FROM reviews WHERE book_id = $1 AND member_id = $2",
      [req.params.bookId, req.user.id]
    );
    res.json({ deleted: true });
  } catch (e) { fail(res, e); }
});

module.exports = router;
