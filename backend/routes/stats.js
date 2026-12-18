const router = require("express").Router();
const pool   = require("../db/pool");
const { auth } = require("../middleware/auth");
const { fail } = require("../http");
const { clubYear } = require("../clubtime");

// GET /api/stats — club-wide numbers for the members' Stats page (the admin dashboard has its own).
router.get("/", auth, async (req, res) => {
  try {
    const year  = clubYear();
    const start = `${year}-01-01`;
    const next  = `${year + 1}-01-01`;

    const [totals, topRated, mostReviewed, readers, byMonth, ratings, genres, spiciest] = await Promise.all([
      pool.query(`
        SELECT
          (SELECT COUNT(*)::int FROM books)                                               AS books,
          (SELECT COUNT(*)::int FROM reviews WHERE rating > 0)                            AS reviews,
          (SELECT COUNT(*)::int FROM members)                                             AS members,
          (SELECT ROUND(AVG(rating)::numeric, 2)::float FROM reviews WHERE rating > 0)    AS avg_rating,
          (SELECT COUNT(*)::int FROM reading_progress WHERE status = 'reading')           AS reading_now,
          (SELECT COUNT(*)::int FROM reading_progress WHERE status = 'finished')          AS finished_all_time,
          (SELECT COUNT(*)::int FROM reading_progress WHERE status = 'finished'
             AND finished_at >= $1 AND finished_at < $2)                                  AS finished_this_year,
          (SELECT COALESCE(SUM(b.total_pages), 0)::int FROM reading_progress rp
             JOIN books b ON b.id = rp.book_id
             WHERE rp.status = 'finished' AND b.total_pages IS NOT NULL
               AND rp.finished_at >= $1 AND rp.finished_at < $2)                          AS pages_this_year`,
        [start, next]),
      pool.query(`
        SELECT b.id, b.title, b.author, ROUND(AVG(r.rating)::numeric, 1)::float AS avg, COUNT(*)::int AS reviews
        FROM reviews r JOIN books b ON b.id = r.book_id
        WHERE r.rating > 0
        GROUP BY b.id, b.title, b.author
        HAVING COUNT(*) >= 2
        ORDER BY avg DESC, reviews DESC LIMIT 5`),
      pool.query(`
        SELECT b.id, b.title, b.author, COUNT(*)::int AS reviews
        FROM reviews r JOIN books b ON b.id = r.book_id
        WHERE r.rating > 0
        GROUP BY b.id, b.title, b.author
        ORDER BY reviews DESC, b.title LIMIT 5`),
      pool.query(`
        SELECT m.id, COALESCE(m.display_name, m.username) AS name, m.avatar_url, COUNT(DISTINCT rp.book_id)::int AS finished
        FROM reading_progress rp JOIN members m ON m.id = rp.member_id
        WHERE rp.status = 'finished' AND rp.finished_at >= $1 AND rp.finished_at < $2
        GROUP BY m.id, m.display_name, m.username, m.avatar_url
        ORDER BY finished DESC, name LIMIT 5`,
        [start, next]),
      pool.query(`
        SELECT EXTRACT(MONTH FROM finished_at)::int AS month, COUNT(*)::int AS finished
        FROM reading_progress
        WHERE status = 'finished' AND finished_at >= $1 AND finished_at < $2
        GROUP BY month`,
        [start, next]),
      pool.query("SELECT rating, COUNT(*)::int AS count FROM reviews WHERE rating > 0 GROUP BY rating"),
      pool.query(`
        SELECT genre, COUNT(*)::int AS count FROM book_genres
        GROUP BY genre ORDER BY count DESC, genre LIMIT 10`),
      // Spiciest = highest average of members' pepper ratings; ties go to the book with more ratings
      pool.query(`
        SELECT b.id, b.title, b.author, ROUND(AVG(r.spice)::numeric, 1)::float AS avg, COUNT(r.spice)::int AS ratings
        FROM reviews r JOIN books b ON b.id = r.book_id
        WHERE r.spice IS NOT NULL
        GROUP BY b.id, b.title, b.author
        ORDER BY avg DESC, ratings DESC, b.title LIMIT 5`),
    ]);

    const monthly = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, finished: 0 }));
    byMonth.rows.forEach(r => { monthly[r.month - 1].finished = r.finished; });
    const dist = [1, 2, 3, 4, 5].map(stars => ({ stars, count: ratings.rows.find(r => r.rating === stars)?.count || 0 }));

    res.json({
      year,
      ...totals.rows[0],
      top_rated:     topRated.rows,
      most_reviewed: mostReviewed.rows,
      top_readers:   readers.rows,
      finished_by_month: monthly,
      rating_distribution: dist,
      top_genres:    genres.rows,
      spiciest:      spiciest.rows,
    });
  } catch (e) { fail(res, e); }
});

module.exports = router;
