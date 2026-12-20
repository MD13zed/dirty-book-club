const express  = require("express");
const router   = express.Router();
const pool     = require("../db/pool");
const cronAuth = require("../middleware/cronAuth");
const { rolePing } = require("../config");
const { md } = require("../text");
const { clubToday } = require("../clubtime");
const { monthValue } = require("../botmMonth");

const WEBHOOK  = process.env.DISCORD_WEBHOOK_ANNOUNCEMENTS;
const SITE_URL = process.env.FRONTEND_URL || "https://thespicyshelf.vercel.app";
const REMIND_AT = [3, 1, 0];     // days before the finish-by date (0 = the day itself)

// ONE cron-job.org job calls this every day. It looks at the current Book of the Month's finish-by date
// (set on the admin page) and only posts on the days in REMIND_AT — and only once per book per day-count.
async function postReminder() {
  const { rows } = await pool.query(
    `SELECT id, title, author, cover_url, botm_month, to_char(botm_due, 'YYYY-MM-DD') AS due
     FROM books WHERE botm_month IS NOT NULL AND botm_due IS NOT NULL`);
  const book = rows.sort((a, b) => monthValue(b.botm_month) - monthValue(a.botm_month))[0];
  if (!book) return { ok: true, skipped: "no Book of the Month has a finish-by date" };

  const days = Math.round((Date.parse(`${book.due}T00:00:00Z`) - Date.parse(`${clubToday()}T00:00:00Z`)) / 86400000);
  if (!REMIND_AT.includes(days)) return { ok: true, skipped: `${days} days to go — no reminder today`, book: book.title };

  // Claim "this book, this many days out" so a retry (or opening the URL twice) can't post twice
  const key = `${book.id}:${days}`;
  const claim = await pool.query("INSERT INTO cron_runs (job, run_key) VALUES ('botm-reminder', $1) ON CONFLICT DO NOTHING", [key]);
  if (claim.rowCount === 0) return { ok: true, skipped: "already posted", key };
  const release = () => pool.query("DELETE FROM cron_runs WHERE job = 'botm-reminder' AND run_key = $1", [key]).catch(() => {});

  try {
    const { rows: people } = await pool.query(
      `SELECT COALESCE(m.display_name, m.username) AS name, rp.status
       FROM reading_progress rp JOIN members m ON m.id = rp.member_id
       WHERE rp.book_id = $1 AND rp.status IN ('reading', 'finished') ORDER BY name`, [book.id]);
    const done    = people.filter(p => p.status === "finished");
    const reading = people.filter(p => p.status === "reading");

    const headline = days === 0 ? "Today is the finish line" : days === 1 ? "1 day left" : `${days} days left`;
    const fields = [{ name: "Finish by", value: `<t:${Math.floor(Date.parse(`${book.due}T12:00:00Z`) / 1000)}:D>`, inline: true }];
    fields.push({ name: "Finished", value: String(done.length), inline: true });
    if (reading.length) fields.push({ name: "Still reading", value: reading.map(p => md(p.name)).join(", ").slice(0, 1000), inline: false });

    const payload = {
      username: "Spicy Shelf",
      content: rolePing() || undefined,
      embeds: [{
        title: `⏳ ${headline} — ${book.botm_month} Book of the Month`,
        url: `${SITE_URL}/book/${book.id}`,
        description: `**${md(book.title)}**${book.author ? ` by *${md(book.author)}*` : ""}`,
        color: 0xe6c34d,
        fields,
        thumbnail: book.cover_url ? { url: book.cover_url } : undefined,
      }],
    };
    const r = await fetch(WEBHOOK, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    if (!r.ok) throw new Error(`Webhook failed: ${r.status} ${await r.text()}`);
    return { ok: true, posted: headline, book: book.title };
  } catch (e) {
    await release();            // let a retry try again
    throw e;
  }
}

router.get("/", cronAuth, async (req, res) => {
  try { res.json(await postReminder()); }
  catch (e) { console.error("BOTM reminder error:", e); res.status(500).json({ error: e.message }); }
});

module.exports = router;
