const router = require("express").Router();
const pool   = require("../db/pool");
const { auth } = require("../middleware/auth");
const { fail, uuidParam } = require("../http");
const { clubYear } = require("../clubtime");

router.param("id", uuidParam);

const VALID_THEMES = ["dark-purple","midnight","rose-gold","forest","ocean","blood"];

// GET /api/members
router.get("/", auth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT m.id, m.display_name, m.avatar_url, m.bio, m.is_admin, m.theme, m.joined_at,
              (SELECT COUNT(*) FROM reviews   WHERE member_id = m.id) AS review_count,
              (SELECT COUNT(*) FROM reading_progress WHERE member_id = m.id AND status='finished') AS books_finished
       FROM members m ORDER BY m.joined_at ASC`
    );
    res.json(rows);
  } catch (e) { fail(res, e); }
});

// GET /api/members/:id
router.get("/:id", auth, async (req, res) => {
  try {
    const { rows: [m] } = await pool.query(
      `SELECT id, display_name, avatar_url, bio, is_admin, theme, joined_at, reading_goal
       FROM members WHERE id = $1`,
      [req.params.id]
    );
    if (!m) return res.status(404).json({ error: "Not found" });

    // Progress toward this year's reading goal (club timezone, so a Dec 31 evening finish counts)
    const year = clubYear();
    const { rows: [{ finished_this_year }] } = await pool.query(
      `SELECT COUNT(DISTINCT book_id)::int AS finished_this_year
       FROM reading_progress
       WHERE member_id = $1 AND status = 'finished' AND finished_at >= $2 AND finished_at < $3`,
      [req.params.id, `${year}-01-01`, `${year + 1}-01-01`]
    );

    const { rows: reviews }  = await pool.query(
      `SELECT r.*, b.title AS book_title, b.author AS book_author, b.cover_url
       FROM reviews r JOIN books b ON b.id = r.book_id
       WHERE r.member_id = $1 AND r.rating > 0 ORDER BY r.updated_at DESC`,
      [req.params.id]
    );
    const { rows: progress } = await pool.query(
      `SELECT rp.*, b.title AS book_title, b.cover_url
       FROM reading_progress rp JOIN books b ON b.id = rp.book_id
       WHERE rp.member_id = $1 ORDER BY rp.updated_at DESC`,
      [req.params.id]
    );
    res.json({ ...m, finished_this_year, goal_year: year, reviews, progress });
  } catch (e) { fail(res, e); }
});

// GET /api/members/me/export — everything we hold about the logged-in member, as a JSON download
router.get("/me/export", auth, async (req, res) => {
  const id = req.user.id;
  try {
    const q = (sql) => pool.query(sql, [id]).then(r => r.rows);
    const [member, reviews, progress, booksAdded, nominations, votes, dialed, krillion] = await Promise.all([
      q(`SELECT id, discord_id, username, display_name, avatar_url, bio, theme, reading_goal, avoid_tw, joined_at, last_seen FROM members WHERE id = $1`),
      q(`SELECT b.title, b.author, r.rating, r.spice, r.notes, r.updated_at
         FROM reviews r JOIN books b ON b.id = r.book_id WHERE r.member_id = $1 ORDER BY r.updated_at DESC`),
      q(`SELECT b.title, b.author, rp.status, rp.current_page, rp.total_pages,
                to_char(rp.started_at, 'YYYY-MM-DD') AS started_at, to_char(rp.finished_at, 'YYYY-MM-DD') AS finished_at,
                rp.dnf_reason, rp.updated_at
         FROM reading_progress rp JOIN books b ON b.id = rp.book_id WHERE rp.member_id = $1 ORDER BY rp.updated_at DESC`),
      q(`SELECT title, author, series, added_at FROM books WHERE added_by = $1 ORDER BY added_at DESC`),
      q(`SELECT b.title, n.nominated_at FROM nominations n JOIN books b ON b.id = n.book_id WHERE n.nominated_by = $1`),
      q(`SELECT b.title, v.voted_at FROM nomination_votes v JOIN nominations n ON n.id = v.nomination_id
         JOIN books b ON b.id = n.book_id WHERE v.member_id = $1`),
      q(`SELECT score, to_char(play_date, 'YYYY-MM-DD') AS play_date, submitted_at FROM dialed_scores WHERE member_id = $1 ORDER BY play_date DESC`),
      q(`SELECT score, dive_number, to_char(play_date, 'YYYY-MM-DD') AS play_date, submitted_at FROM krillion_scores WHERE member_id = $1 ORDER BY play_date DESC`),
    ]);
    res.setHeader("Content-Disposition", `attachment; filename="spicy-shelf-my-data.json"`);
    res.setHeader("Cache-Control", "no-store");
    res.json({
      exported_at: new Date().toISOString(),
      note: "Everything The Spicy Shelf stores about you. Reviews and progress are matched to books by title and author.",
      profile: member[0] || null,
      reviews, reading_progress: progress, books_you_added: booksAdded,
      nominations_you_made: nominations, nomination_votes: votes,
      dialed_scores: dialed, krillion_scores: krillion,
    });
  } catch (e) { fail(res, e); }
});

// DELETE /api/members/me  { confirm: "DELETE" } — delete your own account and the data linked to it.
// (Reviews, progress, nominations, votes and game scores cascade; books you added stay in the library, unlinked.)
router.delete("/me", auth, async (req, res) => {
  if (!req.body || req.body.confirm !== "DELETE") return res.status(400).json({ error: 'Type DELETE to confirm' });
  try {
    const { rows: [me] } = await pool.query("SELECT is_admin FROM members WHERE id = $1", [req.user.id]);
    if (!me) return res.status(404).json({ error: "Not found" });
    if (me.is_admin) {
      const { rows: [{ others }] } = await pool.query("SELECT COUNT(*)::int AS others FROM members WHERE is_admin AND id <> $1", [req.user.id]);
      if (others === 0) return res.status(400).json({ error: "You're the only admin — make another member an admin first, then delete your account." });
    }
    await pool.query("DELETE FROM members WHERE id = $1", [req.user.id]);
    res.json({ deleted: true });
  } catch (e) { fail(res, e); }
});

// PATCH /api/members/me
router.patch("/me", auth, async (req, res) => {
  const body = req.body || {};
  const has  = (k) => Object.prototype.hasOwnProperty.call(body, k);

  // Only touch what was sent; blank display name / bio clears it (falls back to the Discord name)
  const sets = [], vals = [];
  if (has("display_name")) {
    const v = body.display_name == null ? "" : String(body.display_name).trim();
    if (v.length > 100) return res.status(400).json({ error: "Display name is too long (max 100 characters)" });
    vals.push(v || null); sets.push(`display_name=$${vals.length}`);
  }
  if (has("bio")) {
    const v = body.bio == null ? "" : String(body.bio).trim();
    if (v.length > 1000) return res.status(400).json({ error: "Bio is too long (max 1000 characters)" });
    vals.push(v || null); sets.push(`bio=$${vals.length}`);
  }
  if (has("reading_goal")) {
    const raw = body.reading_goal;
    if (raw === null || raw === "") { vals.push(null); }
    else {
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 1 || n > 1000) return res.status(400).json({ error: "Reading goal must be a whole number from 1 to 1000" });
      vals.push(n);
    }
    sets.push(`reading_goal=$${vals.length}`);
  }
  if (has("avoid_tw")) {
    if (!Array.isArray(body.avoid_tw)) return res.status(400).json({ error: "avoid_tw must be a list" });
    const clean = [...new Set(body.avoid_tw.map(x => String(x).trim()).filter(Boolean))];
    if (clean.length > 60 || clean.some(x => x.length > 100)) return res.status(400).json({ error: "That avoid list is too long" });
    vals.push(clean); sets.push(`avoid_tw=$${vals.length}`);
  }
  if (has("theme")) {
    vals.push(VALID_THEMES.includes(body.theme) ? body.theme : "dark-purple"); sets.push(`theme=$${vals.length}`);
  }

  try {
    vals.push(req.user.id);
    await pool.query(
      `UPDATE members SET ${sets.concat("last_seen=CURRENT_TIMESTAMP").join(", ")} WHERE id=$${vals.length}`,
      vals
    );
    const { rows: [m] } = await pool.query(
      "SELECT id, display_name, avatar_url, bio, is_admin, theme, reading_goal, avoid_tw FROM members WHERE id = $1",
      [req.user.id]
    );
    res.json(m);
  } catch (e) { fail(res, e); }
});

module.exports = router;
