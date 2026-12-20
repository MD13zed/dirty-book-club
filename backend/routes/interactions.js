const router = require("express").Router();
const { verifyKey } = require("discord-interactions");
const pool = require("../db/pool");
const { randomUUID: uuidv4 } = require("crypto");
const dialed = require("../dialed");
const krillion = require("../krillion");
const { clubToday, clubMonthStart } = require("../clubtime");
const { md, likeEscape, clipForDiscord, clipKeepSpoilers } = require("../text");
const { interactionFollowup } = require("../discord");

// Discord requires an answer within 3 seconds. Most commands answer well inside that, but the
// first command after a quiet spell can wait on the sleeping database. If a command is still
// running after SLASH_DEFER_MS we answer Discord right away with "thinking…" and edit that
// message with the real result when it's ready. Set SLASH_DEFER_MS=0 to turn this off.
const DEFER_AFTER_MS = Number(process.env.SLASH_DEFER_MS ?? 1800);
let waitUntil = null;
try { ({ waitUntil } = require("@vercel/functions")); } catch { /* not installed / not on Vercel */ }
const keepAlive = (promise) => {
  // On Vercel the function is frozen as soon as the response is sent, unless it's told to wait
  if (waitUntil) { try { waitUntil(promise); } catch (e) { console.warn("waitUntil unavailable:", e.message); } }
};
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const DIALED_TIMEZONE = process.env.DIALED_TIMEZONE || "America/New_York";

function getDialedDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: DIALED_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

const SITE_URL = process.env.FRONTEND_URL || "https://thespicyshelf.vercel.app";

// ── Signature verification ────────────────────────────────────────────────────
async function verify(req, res, next) {
  const sig  = req.headers["x-signature-ed25519"];
  const ts   = req.headers["x-signature-timestamp"];
  const body = req.body;
  if (!sig || !ts || !body) return res.status(401).end("Unauthorized");
  let isValid;
  try {
    isValid = await verifyKey(body, sig, ts, process.env.DISCORD_APP_PUBLIC_KEY);
  } catch {
    return res.status(401).end("Invalid signature");
  }
  if (!isValid) return res.status(401).end("Invalid signature");
  try { req.interaction = JSON.parse(body.toString()); }
  catch { return res.status(400).end("Bad JSON"); }
  next();
}

// ── Response helpers ──────────────────────────────────────────────────────────
const color = { purple:0xb08af0, pink:0xd060a0, gold:0xffd700, green:0x409060, red:0xe83030, indigo:0x7a54c8 };

function embed(title, desc, col = color.purple, fields = [], thumbnail = null, image = null) {
  const e = { title, description:desc, color:col, fields };
  if (thumbnail) e.thumbnail = { url:thumbnail };
  if (image)     e.image     = { url:image };
  return e;
}

function reply(embeds, ephemeral = false) {
  return { type:4, data:{ embeds, flags:ephemeral ? 64 : 0 } };
}

function err(msg) { return reply([embed("❌ Error", msg, color.red)], true); }

// ── DB helpers ────────────────────────────────────────────────────────────────
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function findBook(query) {
  // Picking a suggestion from the autocomplete list sends the book's id; typed text is matched against titles
  if (UUID_RE.test(String(query))) {
    const { rows } = await pool.query(
      `SELECT b.*, array_agg(g.genre) FILTER (WHERE g.genre IS NOT NULL) AS genres,
              ROUND(AVG(r.rating)::numeric,1) AS avg_rating, COUNT(r.id)::int AS review_count
       FROM books b
       LEFT JOIN book_genres g ON g.book_id = b.id
       LEFT JOIN reviews r ON r.book_id = b.id AND r.rating > 0
       WHERE b.id = $1 GROUP BY b.id`, [query]);
    return rows[0] || null;
  }
  const { rows } = await pool.query(
    `SELECT b.*, array_agg(g.genre) FILTER (WHERE g.genre IS NOT NULL) AS genres,
            ROUND(AVG(r.rating)::numeric,1) AS avg_rating,
            COUNT(r.id)::int AS review_count
     FROM books b
     LEFT JOIN book_genres g ON g.book_id = b.id
     LEFT JOIN reviews r ON r.book_id = b.id AND r.rating > 0
     WHERE b.title ILIKE $1
     GROUP BY b.id ORDER BY LENGTH(b.title) ASC LIMIT 1`,
    [`%${likeEscape(query)}%`]
  );
  return rows[0] || null;
}

// Suggestions for the "title" box of /review, /reading, /search, /nominate and /vote (up to 25)
async function bookChoices(typed) {
  const q = String(typed || "").trim();
  const { rows } = await pool.query(
    q
      ? `SELECT id, title, author FROM books WHERE title ILIKE $1 OR author ILIKE $1
         ORDER BY (title ILIKE $2) DESC, LENGTH(title) ASC LIMIT 25`
      : `SELECT id, title, author FROM books ORDER BY added_at DESC LIMIT 25`,
    q ? [`%${likeEscape(q)}%`, `${likeEscape(q)}%`] : []
  );
  // Discord shows `name` (max 100 characters) and sends back `value` (the book's id)
  return rows.map(b => ({ name: `${b.title}${b.author ? ` — ${b.author}` : ""}`.slice(0, 100), value: b.id }));
}

const peppers = (n) => (n > 0 ? "🌶️".repeat(Math.max(1, Math.min(5, Math.round(n)))) : "");

async function getMemberId(discordId) {
  const { rows } = await pool.query("SELECT id FROM members WHERE discord_id = $1", [discordId]);
  return rows[0]?.id || null;
}

// ── Command handlers ──────────────────────────────────────────────────────────

async function handleShelf(res) {
  const { rows } = await pool.query(
    `SELECT b.title, b.author, b.cover_url,
            ROUND(AVG(r.rating)::numeric,1) AS avg_rating,
            COUNT(r.id)::int AS review_count, b.id,
            (SELECT ROUND(AVG(spice)::numeric,1) FROM reviews WHERE book_id = b.id AND spice IS NOT NULL) AS avg_spice
     FROM books b
     LEFT JOIN reviews r ON r.book_id = b.id AND r.rating > 0
     GROUP BY b.id ORDER BY b.added_at DESC LIMIT 5`
  );
  if (!rows.length) return res.json(reply([embed("📚 The Spicy Shelf", "No books yet!")]));
  const fields = rows.map(b => ({
    name:  b.title,
    value: [
      b.author ? `*by ${md(b.author)}*` : "",
      b.avg_rating ? `⭐ ${b.avg_rating} (${b.review_count} review${b.review_count!==1?"s":""})` : "_No reviews yet_",
      b.avg_spice ? `${peppers(b.avg_spice)} ${b.avg_spice}` : "",
      `[Open on the site](${SITE_URL}/book/${b.id})`,
    ].filter(Boolean).join("\n"),
    inline: false,
  }));
  return res.json(reply([embed("📚 The Spicy Shelf", `[View full library](${SITE_URL}) — 5 most recent`, color.purple, fields, rows[0]?.cover_url||null)]));
}

async function handleBotm(res) {
  const { rows } = await pool.query(
    `SELECT b.*, array_agg(g.genre) FILTER (WHERE g.genre IS NOT NULL) AS genres,
            ROUND(AVG(r.rating)::numeric,1) AS avg_rating,
            to_char(b.botm_due, 'YYYY-MM-DD') AS due,
            (SELECT ROUND(AVG(spice)::numeric,1) FROM reviews WHERE book_id = b.id AND spice IS NOT NULL) AS avg_spice
     FROM books b
     LEFT JOIN book_genres g ON g.book_id = b.id
     LEFT JOIN reviews r ON r.book_id = b.id AND r.rating > 0
     WHERE b.botm_month IS NOT NULL
     GROUP BY b.id ORDER BY TO_DATE(b.botm_month, 'Month YYYY') DESC LIMIT 1`
  );
  if (!rows.length) return res.json(reply([embed("🏆 Book of the Month", "Not set yet.", color.gold)]));
  const b = rows[0];
  const desc = [
    `**${md(b.title)}**`,
    b.author ? `*by ${md(b.author)}*` : "",
    b.series ? `📚 ${md(b.series)}` : "",
    b.genres?.length ? `\n**Genres:** ${b.genres.join(", ")}` : "",
    b.avg_rating ? `\n⭐ ${b.avg_rating} club rating` : "",
    b.avg_spice ? `${peppers(b.avg_spice)} ${b.avg_spice} spice` : "",
  ].filter(Boolean).join("\n");
  const fields = [];
  if (b.due) {
    const days = Math.round((Date.parse(`${b.due}T00:00:00Z`) - Date.parse(`${clubToday()}T00:00:00Z`)) / 86400000);
    const left = days > 1 ? `${days} days left` : days === 1 ? "1 day left" : days === 0 ? "due today" : "finish-by date has passed";
    fields.push({ name: "Finish by", value: `<t:${Math.floor(Date.parse(`${b.due}T12:00:00Z`) / 1000)}:D> — ${left}`, inline: false });
  }
  const nq = String(b.botm_questions || "").split("\n").filter(l => l.trim()).length;
  if (nq) fields.push({ name: "Discussion", value: `${nq} question${nq !== 1 ? "s" : ""} — see the thread, or [open the book](${SITE_URL}/book/${b.id})`, inline: false });
  else fields.push({ name: "Open on the site", value: `[${md(b.title)}](${SITE_URL}/book/${b.id})`, inline: false });
  return res.json(reply([embed(`🏆 Book of the Month — ${b.botm_month}`, desc, color.gold, fields, null, b.cover_url||null)]));
}

async function handleStats(res) {
  // The queries don't depend on each other, so run them side by side — one round-trip
  // of waiting instead of five (Discord only gives us 3 seconds to answer).
  const [
    { rows:[s] },
    { rows:[topRated] },
    { rows:[mostReviewed] },
    { rows:[topReader] },
    { rows:[pages] },
  ] = await Promise.all([
    pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM books)                                        AS books,
        (SELECT COUNT(*)::int FROM reviews)                                      AS reviews,
        (SELECT COUNT(*)::int FROM members)                                      AS members,
        (SELECT ROUND(AVG(rating)::numeric,1) FROM reviews WHERE rating > 0)    AS avg_rating,
        (SELECT COUNT(*)::int FROM reading_progress WHERE status='finished')     AS finished,
        (SELECT COUNT(*)::int FROM reading_progress WHERE status='reading')      AS reading_now
    `),
    // Top rated book (min 2 reviews)
    pool.query(`
      SELECT b.title, b.author, ROUND(AVG(r.rating)::numeric,1) AS avg, COUNT(*)::int AS cnt
      FROM reviews r JOIN books b ON b.id = r.book_id
      WHERE r.rating > 0
      GROUP BY b.id, b.title, b.author
      HAVING COUNT(*) >= 2
      ORDER BY avg DESC, cnt DESC LIMIT 1
    `),
    // Most reviewed book
    pool.query(`
      SELECT b.title, COUNT(*)::int AS cnt
      FROM reviews r JOIN books b ON b.id = r.book_id
      WHERE r.rating > 0
      GROUP BY b.id, b.title
      ORDER BY cnt DESC LIMIT 1
    `),
    // Most active reader this month — by FINISH date (same rule as the weekly digest),
    // so editing an already-finished book can't inflate the count. Month is in club time.
    pool.query(`
      SELECT m.display_name, m.username, COUNT(*)::int AS cnt
      FROM reading_progress rp JOIN members m ON m.id = rp.member_id
      WHERE rp.status = 'finished'
        AND COALESCE(rp.finished_at, rp.updated_at::date) >= $1::date
      GROUP BY m.id, m.display_name, m.username
      ORDER BY cnt DESC LIMIT 1
    `, [clubMonthStart()]),
    // Total pages read across all members
    pool.query(`
      SELECT COALESCE(SUM(b.total_pages),0)::int AS total
      FROM reading_progress rp JOIN books b ON b.id = rp.book_id
      WHERE rp.status = 'finished' AND b.total_pages IS NOT NULL
    `),
  ]);

  const fields = [
    { name:"📚 Books",              value:String(s.books),                        inline:true },
    { name:"⭐ Reviews",            value:String(s.reviews),                      inline:true },
    { name:"👥 Members",            value:String(s.members),                      inline:true },
    { name:"✅ Finished",           value:String(s.finished),                     inline:true },
    { name:"📖 Reading now",        value:String(s.reading_now),                  inline:true },
    { name:"📈 Club avg rating",    value:s.avg_rating?`${s.avg_rating}★`:"—",   inline:true },
    { name:"📄 Total pages read",   value:pages.total.toLocaleString(),           inline:true },
  ];

  if (topRated) fields.push({
    name:"🥇 Top rated",
    value:`**${md(topRated.title)}**${topRated.author?` *by ${md(topRated.author)}*`:""}  \n${topRated.avg}★ from ${topRated.cnt} review${topRated.cnt!==1?"s":""}`,
    inline:false,
  });
  if (mostReviewed) fields.push({
    name:"💬 Most reviewed",
    value:`**${md(mostReviewed.title)}** — ${mostReviewed.cnt} review${mostReviewed.cnt!==1?"s":""}`,
    inline:false,
  });
  if (topReader) fields.push({
    name:"🔥 Most active this month",
    value:`**${md(topReader.display_name||topReader.username)}** — ${topReader.cnt} book${topReader.cnt!==1?"s":""} finished`,
    inline:false,
  });

  const { rows:[spiciest] } = await pool.query(`
    SELECT b.title, ROUND(AVG(r.spice)::numeric,1) AS avg, COUNT(r.spice)::int AS cnt
    FROM reviews r JOIN books b ON b.id = r.book_id
    WHERE r.spice IS NOT NULL
    GROUP BY b.id, b.title ORDER BY avg DESC, cnt DESC LIMIT 1
  `);
  if (spiciest) fields.push({
    name:"🌶️ Spiciest",
    value:`**${md(spiciest.title)}** — ${peppers(spiciest.avg)} ${spiciest.avg} from ${spiciest.cnt} rating${spiciest.cnt!==1?"s":""}`,
    inline:false,
  });

  return res.json(reply([embed(
    "📊 The Spicy Shelf — Stats",
    `[Open the library](${SITE_URL})`,
    color.purple,
    fields,
  )]));
}

async function handleSearch(res, options) {
  const query = options.find(o=>o.name==="title")?.value;
  if (!query) return res.json(err("Provide a title to search for."));
  const { rows } = await pool.query(
    `SELECT b.title, b.author, b.series, b.cover_url,
            array_agg(g.genre) FILTER (WHERE g.genre IS NOT NULL) AS genres,
            ROUND(AVG(r.rating)::numeric,1) AS avg_rating,
            COUNT(r.id)::int AS review_count, b.id,
            (SELECT ROUND(AVG(spice)::numeric,1) FROM reviews WHERE book_id = b.id AND spice IS NOT NULL) AS avg_spice
     FROM books b
     LEFT JOIN book_genres g ON g.book_id = b.id
     LEFT JOIN reviews r ON r.book_id = b.id AND r.rating > 0
     WHERE b.id::text = $2 OR b.title ILIKE $1
     GROUP BY b.id ORDER BY (b.id::text = $2) DESC, LENGTH(b.title) ASC LIMIT 4`,
    [`%${likeEscape(query)}%`, String(query)]
  );
  if (!rows.length) return res.json(reply([embed("🔍 No results", `No books matching **"${md(query)}"**`, color.indigo)]));
  const fields = rows.map(b => ({
    name:  b.title,
    value: [
      b.author ? `*by ${md(b.author)}*` : "",
      b.series ? `📚 ${md(b.series)}` : "",
      b.genres?.filter(Boolean).length ? b.genres.join(", ") : "",
      b.avg_rating ? `⭐ ${b.avg_rating} (${b.review_count} review${b.review_count!==1?"s":""})` : "_No reviews yet_",
      b.avg_spice ? `${peppers(b.avg_spice)} ${b.avg_spice}` : "",
      `[Open on the site](${SITE_URL}/book/${b.id})`,
    ].filter(Boolean).join("\n"),
    inline: false,
  }));
  const shown = UUID_RE.test(String(query)) ? rows[0].title : query;   // picked from autocomplete → show the title, not the id
  return res.json(reply([embed(`🔍 "${shown}" — ${rows.length} result${rows.length!==1?"s":""}`, "", color.purple, fields, rows[0]?.cover_url||null)]));
}

async function handleReview(res, options, discordId) {
  const titleQuery = options.find(o=>o.name==="title")?.value;
  const rating     = options.find(o=>o.name==="rating")?.value;
  const notes      = options.find(o=>o.name==="notes")?.value || "";
  const spice      = options.find(o=>o.name==="spice")?.value ?? null;   // leaving it out keeps any spice rating you already gave
  const memberId   = await getMemberId(discordId);
  if (!memberId) return res.json(err(`You need to log in first: ${SITE_URL}`));
  const book = await findBook(titleQuery);
  if (!book) return res.json(err(`No book found matching **"${md(titleQuery)}"**\nTry \`/search\` to find the exact title.`));
  await pool.query(
    `INSERT INTO reviews (id, book_id, member_id, rating, notes, spice)
     VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (book_id, member_id) DO UPDATE SET
       rating=EXCLUDED.rating, notes=EXCLUDED.notes,
       spice=COALESCE(EXCLUDED.spice, reviews.spice), updated_at=CURRENT_TIMESTAMP`,
    [uuidv4(), book.id, memberId, rating, notes, spice]
  );
  return res.json(reply([embed(
    "✅ Review saved!",
    [`**${md(book.title)}**`, `${"⭐".repeat(rating)}`, spice ? `${"🌶️".repeat(spice)}` : "", notes?`*"${notes}"*`:""].filter(Boolean).join("\n"),
    color.green, [], book.cover_url||null,
  )]));
}

async function handleDialedScore(res, options, discordId, guildId) {
  const score = options.find(o => o.name === "score")?.value;
  const targetDiscordId = options.find(o => o.name === "user")?.value || discordId;

  if (score === undefined || score === null) return res.json(err("Provide the score."));
  if (score < 0 || score > 50) return res.json(err("Score must be between 0 and 50."));

  // By default, /dialed score records the score for whoever ran the command.
  // Recording a score for another member is intentionally admin-only.
  if (targetDiscordId !== discordId) {
    const { rows: [admin] } = await pool.query(
      `SELECT is_admin FROM members WHERE discord_id = $1`,
      [discordId]
    );
    if (!admin?.is_admin) {
      return res.json(err("Only club admins can record a Dialed.gg score for another member."));
    }
  }

  const memberId = await getMemberId(targetDiscordId);
  if (!memberId) {
    return res.json(err(
      targetDiscordId === discordId
        ? `You need to log in first: ${SITE_URL}`
        : "That member hasn't joined The Spicy Shelf yet."
    ));
  }

  // Use the same Eastern calendar date as the leaderboard. Do not use
  // PostgreSQL CURRENT_DATE here because the DB/session may be UTC.
  const playDate = getDialedDate();

  const { rows: [existing] } = await pool.query(
    `SELECT score FROM dialed_scores WHERE member_id=$1 AND play_date=$2::date`,
    [memberId, playDate]
  );

  // Only a strictly higher score counts as an improvement — ties and lower
  // scores leave today's stored best (and the public leaderboard) untouched.
  if (existing && Number(score) <= Number(existing.score)) {
    const targetName = targetDiscordId === discordId ? "Your" : `<@${targetDiscordId}>'s`;
    return res.json(reply([embed(
      "🎨 Not a new best",
      `${targetName} best today is still **${Number(existing.score).toFixed(2)}** / 50 — it wasn't recorded since **${Number(score).toFixed(2)}** doesn't beat it.`,
      color.indigo,
    )], true));
  }

  await pool.query(
    `INSERT INTO dialed_scores (id, member_id, score, play_date)
     VALUES ($1,$2,$3,$4::date)
     ON CONFLICT (member_id, play_date) DO UPDATE SET
       score=EXCLUDED.score, submitted_at=CURRENT_TIMESTAMP
     WHERE dialed_scores.score < EXCLUDED.score`,
    [uuidv4(), memberId, score, playDate]
  );

  const improvedNote = existing ? ` — improved from ${Number(existing.score).toFixed(2)}` : "";
  const targetLabel = targetDiscordId === discordId ? "Your" : `<@${targetDiscordId}>'s`;

  return res.json(reply([embed(
    "🎨 New best score!",
    `${targetLabel} score **${Number(score).toFixed(2)}** / 50 logged for today${improvedNote}.\n*The final leaderboard posts at the end of the day.*`,
    color.green,
  )], true));
}

// `/dialed leaderboard` — on-demand pull, visible to everyone in the channel
// it's run from. Plain content (not an embed) so it renders identically to
// the live leaderboard message, mentions and all.
async function handleDialedLeaderboard(res) {
  const content = await dialed.getLeaderboardSnapshot();
  // The board mentions yesterday's winner and today's leader (<@id>) — render them as names, never ping them
  return res.json({ type: 4, data: { content, allowed_mentions: { parse: [] } } });
}

// `/dialed` router — dispatches to the `score` or `leaderboard` subcommand
async function handleDialed(res, options, discordId, guildId) {
  const sub = options[0];
  if (!sub) return res.json(err("Unknown subcommand."));
  if (sub.name === "leaderboard") return await handleDialedLeaderboard(res);
  if (sub.name === "score")       return await handleDialedScore(res, sub.options || [], discordId, guildId);
  return res.json(err("Unknown subcommand."));
}

// `/krillion score` — paste the whole share (or just the number). Anyone can log a score for
// anyone else (e.g. when a friend shares theirs in chat). Only a strictly higher score replaces
// today's stored one, so a wrong or lower entry can't clobber someone's best.
async function handleKrillionScore(res, options, discordId) {
  const input = options.find(o => o.name === "score")?.value;
  const targetDiscordId = options.find(o => o.name === "user")?.value || discordId;

  const parsed = krillion.parseShare(input);
  if (parsed.error) return res.json(err(parsed.error));
  const { score, dive } = parsed;

  const memberId = await getMemberId(targetDiscordId);
  if (!memberId) {
    return res.json(err(
      targetDiscordId === discordId
        ? `You need to log in first: ${SITE_URL}`
        : "That member hasn't joined The Spicy Shelf yet."
    ));
  }

  const playDate = getDialedDate();   // same Eastern calendar day as the Dialed board
  const targetLabel = targetDiscordId === discordId ? "Your" : `<@${targetDiscordId}>'s`;

  const { rows: [existing] } = await pool.query(
    `SELECT score FROM krillion_scores WHERE member_id=$1 AND play_date=$2::date`,
    [memberId, playDate]
  );

  if (existing && score <= existing.score) {
    return res.json(reply([embed(
      "🦐 Not a new best",
      `${targetLabel} best today is still **${existing.score}** — it wasn't recorded since **${score}** doesn't beat it.`,
      color.indigo,
    )], true));
  }

  await pool.query(
    `INSERT INTO krillion_scores (id, member_id, score, dive_number, play_date)
     VALUES ($1,$2,$3,$4,$5::date)
     ON CONFLICT (member_id, play_date) DO UPDATE SET
       score=EXCLUDED.score, dive_number=EXCLUDED.dive_number, submitted_at=CURRENT_TIMESTAMP
     WHERE krillion_scores.score < EXCLUDED.score`,
    [uuidv4(), memberId, score, dive, playDate]
  );

  const improvedNote = existing ? ` — improved from ${existing.score}` : "";
  const diveNote = dive ? ` (dive #${dive})` : "";
  return res.json(reply([embed(
    "🦐 New best dive!",
    `${targetLabel} score **${score}** · ${krillion.tierName(score)}${diveNote} logged for today${improvedNote}.\n*The final leaderboard posts at the end of the day.*`,
    color.green,
  )], true));
}

// `/krillion leaderboard` — on-demand standings, visible to everyone in the channel
async function handleKrillionLeaderboard(res) {
  const today = await krillion.getTodayLeaderboard(getDialedDate());
  const content = clipForDiscord(krillion.buildSection({ today }).join("\n"));
  return res.json({ type: 4, data: { content, allowed_mentions: { parse: [] } } });
}

// `/krillion` router — dispatches to the `score` or `leaderboard` subcommand
async function handleKrillion(res, options, discordId) {
  const sub = options[0];
  if (!sub) return res.json(err("Unknown subcommand."));
  if (sub.name === "leaderboard") return await handleKrillionLeaderboard(res);
  if (sub.name === "score")       return await handleKrillionScore(res, sub.options || [], discordId);
  return res.json(err("Unknown subcommand."));
}

async function handleReading(res, options, discordId) {
  const titleQuery = options.find(o=>o.name==="title")?.value;
  const status     = options.find(o=>o.name==="status")?.value;
  const page       = options.find(o=>o.name==="page")?.value || 0;
  const memberId   = await getMemberId(discordId);
  if (!memberId) return res.json(err(`You need to log in first: ${SITE_URL}`));
  const book = await findBook(titleQuery);
  if (!book) return res.json(err(`No book found matching **"${md(titleQuery)}"**\nTry \`/search\` to find the exact title.`));
  const today = clubToday();   // club time (Aruba), not UTC
  await pool.query(
    `INSERT INTO reading_progress (id, book_id, member_id, status, current_page, started_at, finished_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (book_id, member_id) DO UPDATE SET
       status=EXCLUDED.status,
       current_page=EXCLUDED.current_page,
       started_at=CASE WHEN EXCLUDED.status='reading' AND reading_progress.started_at IS NULL THEN $6 ELSE reading_progress.started_at END,
       finished_at=CASE WHEN EXCLUDED.status='finished' THEN $7 WHEN EXCLUDED.status != 'finished' THEN NULL ELSE reading_progress.finished_at END,
       updated_at=CURRENT_TIMESTAMP`,
    [uuidv4(), book.id, memberId, status, page,
     status === "reading" ? today : null,
     status === "finished" ? today : null]
  );
  const labels = { want_to_read:"📚 Want to read", reading:"📖 Currently reading", finished:"✅ Finished", dnf:"💀 Did not finish" };
  return res.json(reply([embed(
    "📖 Progress updated!",
    [`**${md(book.title)}**`, `Status: ${labels[status]}`, status==="reading"&&page?`Page: ${page}`:""].filter(Boolean).join("\n"),
    color.indigo, [], book.cover_url||null,
  )]));
}

const STATUS_LABELS = { want_to_read:"📚 Want to read", reading:"📖 Currently reading", finished:"✅ Finished", dnf:"💀 Did not finish" };

async function handleMyShelf(res, options, discordId) {
  const status   = options.find(o=>o.name==="status")?.value || null;
  const memberId = await getMemberId(discordId);
  if (!memberId) return res.json(err(`You need to log in first: ${SITE_URL}`));
  const whereStatus = status ? "AND rp.status = $2" : "";
  const params      = status ? [memberId, status] : [memberId];
  const { rows } = await pool.query(
    `SELECT rp.status, rp.current_page, rp.total_pages, b.title, b.author, b.cover_url
     FROM reading_progress rp JOIN books b ON b.id = rp.book_id
     WHERE rp.member_id = $1 ${whereStatus}
     ORDER BY rp.updated_at DESC LIMIT 10`,
    params
  );
  if (!rows.length) {
    const label = status ? STATUS_LABELS[status] : "any books tracked";
    return res.json(reply([embed("📚 Your Shelf", `Nothing marked as ${label} yet.`, color.indigo)]));
  }
  const grouped = {};
  for (const r of rows) { (grouped[r.status] = grouped[r.status] || []).push(r); }
  const fields = [];
  for (const [st, books] of Object.entries(grouped)) {
    fields.push({
      name:  STATUS_LABELS[st],
      value: books.map(b => {
        let line = `**${md(b.title)}**${b.author?` *by ${md(b.author)}*`:""}`;
        if (st==="reading" && b.current_page && b.total_pages) {
          const pct   = Math.round((b.current_page / b.total_pages) * 100);
          const filled = Math.round(pct / 10);
          const bar   = "█".repeat(filled) + "░".repeat(10 - filled);
          line += `\n\`${bar}\` ${pct}% · p.${b.current_page}/${b.total_pages}`;
        }
        return line;
      }).join("\n"),
      inline: false,
    });
  }
  const title = status ? `📚 Your shelf — ${STATUS_LABELS[status]}` : "📚 Your Shelf";
  return res.json(reply([embed(title, `[View full profile](${SITE_URL})`, color.indigo, fields)]));
}

async function handleNominations(res) {
  const { rows } = await pool.query(
    `SELECT b.title, b.author, COUNT(v.member_id)::int AS votes, m.display_name AS nominated_by
     FROM nominations n
     JOIN books b ON b.id = n.book_id
     JOIN members m ON m.id = n.nominated_by
     LEFT JOIN nomination_votes v ON v.nomination_id = n.id
     GROUP BY n.id, b.title, b.author, m.display_name
     ORDER BY votes DESC, n.nominated_at ASC`
  );
  if (!rows.length) return res.json(reply([embed("🗳 Nominations", "No nominations yet! Add books on the website then nominate them.", color.indigo)]));
  const fields = rows.map((n, i) => ({
    name:  `${i+1}. ${n.title}`,   // field names are plain text — no escaping
    value: [
      n.author ? `*by ${md(n.author)}*` : "",
      `▲ ${n.votes} vote${n.votes!==1?"s":""} · nominated by ${n.nominated_by}`,
    ].filter(Boolean).join("\n"),
    inline: false,
  }));
  return res.json(reply([embed(
    `🗳 Nominations — ${rows.length} book${rows.length!==1?"s":""}`,
    `Vote on the website: ${SITE_URL}`,
    color.indigo, fields,
  )]));
}

async function handleLeaderboard(res) {
  // Correlated subqueries instead of joining reading_progress twice + reviews
  // (that was a big row multiplication and, with a cold Neon DB, blew past
  // Discord's 3-second interaction deadline -> "application did not respond").
  const { rows } = await pool.query(
    `SELECT COALESCE(m.display_name, m.username) AS name,
            (SELECT COUNT(*)::int FROM reading_progress rp WHERE rp.member_id = m.id AND rp.status = 'finished') AS books_finished,
            (SELECT COUNT(*)::int FROM reading_progress rp WHERE rp.member_id = m.id AND rp.status = 'reading')  AS currently_reading,
            (SELECT COUNT(*)::int FROM reviews r          WHERE r.member_id  = m.id AND r.rating > 0)            AS reviews_left
     FROM members m
     ORDER BY books_finished DESC, reviews_left DESC, name ASC
     LIMIT 10`
  );
  const active = rows.filter(m => m.books_finished || m.currently_reading || m.reviews_left);
  if (!active.length) return res.json(reply([embed("🏅 Leaderboard", "No activity yet!", color.gold)]));

  const medals = ["🥇","🥈","🥉"];
  const fields = active.map((m, i) => ({
    name:  `${medals[i]||`${i+1}.`} ${m.name}`,
    value: [
      `✅ ${m.books_finished} finished`,
      `📖 ${m.currently_reading} reading`,
      `⭐ ${m.reviews_left} reviews`,
    ].join("  ·  "),
    inline: false,
  }));

  return res.json(reply([embed("🏅 Reading Leaderboard", `[View profiles](${SITE_URL})`, color.gold, fields)]));
}

// ── Members list ──────────────────────────────────────────────────────────────
async function handleMembers(res, options) {
  const targetDiscordId = options?.find(o => o.name === "user")?.value || null;

  // ── Single member view ──────────────────────────────────────────────────────
  if (targetDiscordId) {
    const { rows: [member] } = await pool.query(
      `SELECT m.id, m.display_name, m.username
       FROM members m WHERE m.discord_id = $1`, [targetDiscordId]
    );
    if (!member) return res.json(err("That person hasn't joined The Spicy Shelf yet."));

    const name = member.display_name || member.username;

    const { rows: [stats] } = await pool.query(`
      SELECT
        COUNT(DISTINCT rp.book_id) FILTER (WHERE rp.status = 'finished')::int  AS finished,
        COUNT(DISTINCT rp.book_id) FILTER (WHERE rp.status = 'reading')::int   AS reading,
        COUNT(DISTINCT rp.book_id) FILTER (WHERE rp.status = 'dnf')::int       AS dnf,
        COUNT(DISTINCT r.id)::int                                               AS reviews,
        ROUND(AVG(r.rating) FILTER (WHERE r.rating > 0), 1)::float             AS avg_rating
      FROM members m
      LEFT JOIN reading_progress rp ON rp.member_id = m.id
      LEFT JOIN reviews r ON r.member_id = m.id
      WHERE m.id = $1
    `, [member.id]);

    const { rows: currentlyReading } = await pool.query(`
      SELECT b.title, rp.current_page, rp.total_pages
      FROM reading_progress rp JOIN books b ON b.id = rp.book_id
      WHERE rp.member_id = $1 AND rp.status = 'reading'
      ORDER BY rp.updated_at DESC LIMIT 5
    `, [member.id]);

    const { rows: recentReviews } = await pool.query(`
      SELECT b.title, r.rating, r.notes
      FROM reviews r JOIN books b ON b.id = r.book_id
      WHERE r.member_id = $1 AND r.rating > 0
      ORDER BY r.updated_at DESC LIMIT 3
    `, [member.id]);

    const { rows: [topGenre] } = await pool.query(`
      SELECT bg.genre, COUNT(*)::int AS cnt
      FROM reading_progress rp
      JOIN book_genres bg ON bg.book_id = rp.book_id
      WHERE rp.member_id = $1 AND rp.status = 'finished'
      GROUP BY bg.genre ORDER BY cnt DESC LIMIT 1
    `, [member.id]);

    const fields = [
      {
        name: "📊 Stats",
        value: [
          stats.finished   ? `📚 ${stats.finished} book${stats.finished!==1?"s":""} finished`     : "No books finished yet",
          stats.reading    ? `📖 ${stats.reading} currently reading`   : null,
          stats.dnf        ? `💀 ${stats.dnf} DNF`                    : null,
          stats.reviews    ? `⭐ ${stats.reviews} reviews · avg ${stats.avg_rating}★` : null,
          topGenre         ? `❤️ Fave genre: ${topGenre.genre}`        : null,
        ].filter(Boolean).join("\n") || "No activity yet",
        inline: false,
      },
    ];

    if (currentlyReading.length) {
      fields.push({
        name: "📖 Currently reading",
        value: currentlyReading.map(b => {
          let line = `**${md(b.title)}**`;
          if (b.current_page && b.total_pages) {
            const pct = Math.round((b.current_page / b.total_pages) * 100);
            const bar = "█".repeat(Math.round(pct/10)) + "░".repeat(10 - Math.round(pct/10));
            line += `\n\`${bar}\` ${pct}%`;
          }
          return line;
        }).join("\n"),
        inline: false,
      });
    }

    if (recentReviews.length) {
      fields.push({
        name: "💬 Recent reviews",
        value: recentReviews.map(r =>
          `**${md(r.title)}** — ${"⭐".repeat(r.rating)}${r.notes ? `\n*"${clipKeepSpoilers(r.notes, 80)}"*` : ""}`
        ).join("\n"),
        inline: false,
      });
    }

    return res.json(reply([embed(
      `👤 ${md(name)}`,
      `[View full profile](${SITE_URL})`,
      color.purple, fields,
    )]));
  }

  // ── Full member list ────────────────────────────────────────────────────────
  const { rows } = await pool.query(`
    SELECT
      m.display_name, m.username,
      COUNT(DISTINCT rp.book_id) FILTER (WHERE rp.status = 'finished')::int  AS finished,
      COUNT(DISTINCT rp.book_id) FILTER (WHERE rp.status = 'reading')::int   AS reading,
      COUNT(DISTINCT r.id)::int                                               AS reviews,
      ROUND(AVG(r.rating) FILTER (WHERE r.rating > 0), 1)::float             AS avg_rating
    FROM members m
    LEFT JOIN reading_progress rp ON rp.member_id = m.id
    LEFT JOIN reviews r ON r.member_id = m.id
    GROUP BY m.id
    ORDER BY finished DESC, reviews DESC
  `);
  if (!rows.length) return res.json(reply([embed("👥 Members", "No members yet.", color.purple)]));
  const fields = rows.map((m, i) => {
    const name  = m.display_name || m.username;
    const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i+1}.`;
    const stats = [
      m.finished   ? `📚 ${m.finished} finished`   : null,
      m.reading    ? `📖 ${m.reading} reading`     : null,
      m.reviews    ? `⭐ ${m.reviews} reviews`     : null,
      m.avg_rating ? `avg ${m.avg_rating}★`        : null,
    ].filter(Boolean).join(" · ") || "No activity yet";
    return { name:`${medal} ${name}`, value:stats, inline:false };
  });
  return res.json(reply([embed(
    `👥 Club Members — ${rows.length}`,
    `[View profiles on the site](${SITE_URL})`,
    color.purple, fields,
  )]));
}

// ── Getting started guide ─────────────────────────────────────────────────────
// /spicy — the club's spiciest books by average pepper rating
async function handleSpicy(res) {
  const { rows } = await pool.query(
    `SELECT b.id, b.title, b.author, ROUND(AVG(r.spice)::numeric,1) AS avg, COUNT(r.spice)::int AS cnt, b.cover_url
     FROM reviews r JOIN books b ON b.id = r.book_id
     WHERE r.spice IS NOT NULL
     GROUP BY b.id, b.title, b.author, b.cover_url
     ORDER BY avg DESC, cnt DESC, b.title LIMIT 5`);
  if (!rows.length) return res.json(reply([embed("🌶️ Spiciest books", "Nobody has rated a book's heat yet — add `spice:` to `/review`, or tap the peppers in a book's review box.", color.red)]));
  const fields = rows.map((b, i) => ({
    name:  `${i + 1}. ${b.title}`,
    value: [b.author ? `*by ${md(b.author)}*` : "", `${peppers(b.avg)} **${b.avg}** from ${b.cnt} rating${b.cnt !== 1 ? "s" : ""}`, `[Open on the site](${SITE_URL}/book/${b.id})`].filter(Boolean).join("\n"),
    inline: false,
  }));
  return res.json(reply([embed("🌶️ The spiciest books in the club", "Average of members' pepper ratings", color.red, fields, rows[0].cover_url || null)]));
}

// /nominate — put a library book up for Book of the Month (same rules as the website)
async function handleNominate(res, options, discordId) {
  const titleQuery = options.find(o => o.name === "title")?.value;
  const memberId = await getMemberId(discordId);
  if (!memberId) return res.json(err(`You need to log in first: ${SITE_URL}`));
  const book = await findBook(titleQuery);
  if (!book) return res.json(err(`No book found matching **"${md(String(titleQuery))}"**\nStart typing and pick one from the list, or try \`/search\`.`));
  if (book.botm_month) return res.json(err(`**${md(book.title)}** was already a Book of the Month (${book.botm_month}).`));
  const ins = await pool.query(
    `INSERT INTO nominations (id, book_id, nominated_by) VALUES ($1,$2,$3) ON CONFLICT (book_id) DO NOTHING RETURNING id`,
    [uuidv4(), book.id, memberId]);
  if (!ins.rowCount) return res.json(err(`**${md(book.title)}** is already nominated — vote for it with \`/vote\`.`));
  return res.json(reply([embed("🗳 New nomination", `<@${discordId}> nominated **${md(book.title)}**${book.author ? ` by *${md(book.author)}*` : ""}\nVote with \`/vote\` or on the [website](${SITE_URL}).`, color.indigo, [], book.cover_url || null)]));
}

// /vote — add or remove your vote on a nominated book
async function handleVote(res, options, discordId) {
  const titleQuery = options.find(o => o.name === "title")?.value;
  const memberId = await getMemberId(discordId);
  if (!memberId) return res.json(err(`You need to log in first: ${SITE_URL}`));
  const book = await findBook(titleQuery);
  if (!book) return res.json(err(`No book found matching **"${md(String(titleQuery))}"**\nStart typing and pick one from the list.`));
  const { rows: [nom] } = await pool.query("SELECT id FROM nominations WHERE book_id = $1", [book.id]);
  if (!nom) return res.json(err(`**${md(book.title)}** isn't nominated yet — use \`/nominate\` first.`));
  const del = await pool.query("DELETE FROM nomination_votes WHERE nomination_id = $1 AND member_id = $2", [nom.id, memberId]);
  const removed = del.rowCount > 0;
  if (!removed) await pool.query("INSERT INTO nomination_votes (nomination_id, member_id) VALUES ($1,$2) ON CONFLICT DO NOTHING", [nom.id, memberId]);
  const { rows: [{ n }] } = await pool.query("SELECT COUNT(*)::int AS n FROM nomination_votes WHERE nomination_id = $1", [nom.id]);
  return res.json(reply([embed(removed ? "Vote removed" : "🗳 Vote counted", `**${md(book.title)}** now has **${n}** vote${n !== 1 ? "s" : ""}.`, color.indigo, [], book.cover_url || null)], true));
}

// /goal — see your books-this-year goal, or set one with books:
async function handleGoal(res, options, discordId) {
  const memberId = await getMemberId(discordId);
  if (!memberId) return res.json(err(`You need to log in first: ${SITE_URL}`));
  const target = options.find(o => o.name === "books")?.value;
  if (target != null) {
    await pool.query("UPDATE members SET reading_goal = $1 WHERE id = $2", [target, memberId]);
  }
  const year = Number(clubToday().slice(0, 4));
  const [{ rows: [{ goal }] }, { rows: [{ done }] }] = await Promise.all([
    pool.query("SELECT reading_goal AS goal FROM members WHERE id = $1", [memberId]),
    pool.query(`SELECT COUNT(DISTINCT book_id)::int AS done FROM reading_progress
                WHERE member_id = $1 AND status = 'finished' AND finished_at >= $2 AND finished_at < $3`, [memberId, `${year}-01-01`, `${year + 1}-01-01`]),
  ]);
  const links = `[See your ${year} wrapped](${SITE_URL}/wrapped)`;
  if (!goal) return res.json(reply([embed(`🎯 ${year} reading goal`, `You haven't set one. \`/goal books:52\` sets it. You've finished **${done}** so far this year.\n${links}`, color.purple)], true));
  const pct = Math.min(100, Math.round((done / goal) * 100));
  const bar = "█".repeat(Math.round(pct / 10)) + "░".repeat(10 - Math.round(pct / 10));
  return res.json(reply([embed(`🎯 ${year} reading goal${target != null ? " — updated" : ""}`, `\`${bar}\` **${done} / ${goal}** books (${pct}%)\n${done >= goal ? "Goal smashed. Time to set a bigger one?" : `${goal - done} to go.`}\n${links}`, color.purple)], true));
}

// /pick — a random book you haven't started, optionally from one genre; skips anything on your private avoid list
async function handlePick(res, options, discordId) {
  const memberId = await getMemberId(discordId);
  if (!memberId) return res.json(err(`You need to log in first: ${SITE_URL}`));
  const genre = options.find(o => o.name === "genre")?.value?.trim();
  const { rows: [me] } = await pool.query("SELECT avoid_tw FROM members WHERE id = $1", [memberId]);
  const params = [memberId, me?.avoid_tw || []];
  let genreSql = "";
  if (genre) { params.push(`%${likeEscape(genre)}%`); genreSql = `AND EXISTS (SELECT 1 FROM book_genres g WHERE g.book_id = b.id AND g.genre ILIKE $${params.length})`; }
  const { rows: [b] } = await pool.query(
    `SELECT b.id, b.title, b.author, b.series, b.cover_url, b.total_pages,
            (SELECT ROUND(AVG(rating)::numeric,1) FROM reviews WHERE book_id = b.id AND rating > 0) AS avg_rating,
            (SELECT ROUND(AVG(spice)::numeric,1) FROM reviews WHERE book_id = b.id AND spice IS NOT NULL) AS avg_spice
     FROM books b
     WHERE NOT EXISTS (SELECT 1 FROM reading_progress p WHERE p.book_id = b.id AND p.member_id = $1 AND p.status IN ('reading','finished','dnf'))
       AND NOT EXISTS (SELECT 1 FROM book_tw t WHERE t.book_id = b.id AND t.tag = ANY($2::text[]))
       ${genreSql}
     ORDER BY random() LIMIT 1`, params);
  if (!b) return res.json(reply([embed("🎲 Nothing to pick", genre ? `No unread books matching **${md(genre)}** (that don't cross your avoid list).` : "You've started or finished everything on the shelf!", color.indigo)], true));
  const desc = [`**${md(b.title)}**`, b.author ? `*by ${md(b.author)}*` : "", b.series ? `📚 ${md(b.series)}` : "",
    b.avg_rating ? `⭐ ${b.avg_rating}` : "", b.avg_spice ? `${peppers(b.avg_spice)} ${b.avg_spice}` : "", b.total_pages ? `${b.total_pages} pages` : "",
    `[Open on the site](${SITE_URL}/book/${b.id})`].filter(Boolean).join("\n");
  return res.json(reply([embed("🎲 Try this one", desc, color.purple, [], null, b.cover_url || null)], true));
}

function handleGettingStarted(res) {
  const embed1 = embed(
    "🔥 Welcome to The Spicy Shelf",
    `Everything you can do on [thespicyshelf.vercel.app](${SITE_URL}) — a quick guide to getting the most out of the app.`,
    color.purple,
    [
      {
        name:  "🚀 Getting started",
        value: [
          `**1.** Log in with Discord — no account to create, just your existing Discord. Your username and avatar sync automatically.`,
          `**2.** Set up your profile — click your avatar in the top right to add a display name, bio, and pick a colour theme. Six dark themes available.`,
          `**3.** Start tracking — add books, leave reviews, and mark your reading progress. Everything syncs in real time across the whole club.`,
        ].join("\n"),
        inline: false,
      },
      {
        name:  "📚 The library",
        value: [
          "**Add books** — search to pre-fill title, author, cover & page count from Open Library automatically",
          "**Goodreads import** — upload your export CSV to bulk-import your entire read shelf, covers fetched automatically by ISBN",
          "**Genres & trigger warnings** — up to 8 genres per book from 350+ tags, TW collapsed behind a toggle on each card",
          "**Filter & sort** — by genre, reading status, rating, date read, or search by title/author/series",
          "",
          "> To import from Goodreads: **My Books → Import/Export → Export Library**, then click **Import from Goodreads** in the library header and upload the CSV.",
        ].join("\n"),
        inline: false,
      },
      {
        name:  "📖 Reading Now tab",
        value: "See what every club member is currently reading — with cover, progress bar and percentage. Tap any entry to open the book.",
        inline: false,
      },
      {
        name:  "🏆 BOTM History tab",
        value: "Browse every past Book of the Month sorted newest first, with club average rating and review count for each.",
        inline: false,
      },
      {
        name:  "📖 Reading progress",
        value: [
          "Set a status for any book — **Want to Read**, **Currently Reading**, **Finished**, or **Did Not Finish**.",
          "Log your current page and watch the progress bar fill automatically when total pages are set.",
          "Leave a DNF note so the club knows why you stopped — shown on your profile.",
        ].join(" "),
        inline: false,
      },
      {
        name:  "⭐ Reviews & ratings",
        value: "Leave a star rating (1–5), a **spice rating** (1–5 peppers) and written notes on any book. Wrap plot details in `||spoiler||` and they stay hidden until tapped. The club averages show on every card, and member avatars show who has reviewed.",
        inline: false,
      },
      {
        name:  "🗳 Nominations & voting",
        value: [
          "Nominate any library book for next month's pick with the button on each card — or `/nominate` right here in Discord.",
          "One upvote per member per nomination — vote on the nominations tab, or with `/vote`.",
        ].join(" "),
        inline: false,
      },
      {
        name:  "✨ More to explore",
        value: [
          "**Series tab** — every series in order, with what to read next",
          "**Wrapped** — your year in books, from your profile or the Stats page",
          "**Avoid list** — in *Edit profile*, pick content you'd rather avoid; matching books get a warning (private to you)",
          "**Book links** — every book has its own link you can paste into chat",
          "**Your data** — download or delete everything from the bottom of your profile",
        ].join("\n"),
        inline: false,
      },
    ],
  );

  const embed2 = embed(
    "🤖 Discord bot commands",
    "Use these slash commands directly in the server — no need to open the app.",
    color.indigo,
    [
      {
        name:  "📚 Library",
        value: [
          "`/shelf` — the 5 most recently added books",
          "`/botm` — current Book of the Month, with finish-by date and discussion",
          "`/search` — search the library (start typing and pick from the list)",
          "`/review` — star rating, spice (peppers) and notes",
          "`/reading` — update your reading status and page",
          "`/myshelf` — your reading list by status",
          "`/pick` — a random book you haven't started (skips your avoid list); add `genre:` to narrow it",
          "`/spicy` — the club's spiciest books",
          "`/goal` — your books-this-year progress; `/goal books:52` sets it",
        ].join("\n"),
        inline: false,
      },
      {
        name:  "🗳 Club",
        value: [
          "`/nominate` — put a book up for Book of the Month",
          "`/vote` — add or remove your vote on a nominated book",
          "`/nominations` — the shortlist with vote counts",
          "`/leaderboard` — most read and most reviewed",
          "`/members` — everyone's stats; `user:@someone` for one profile",
          "`/stats` — club-wide numbers, top rated, spiciest, most active reader",
        ].join("\n"),
        inline: false,
      },
      {
        name:  "🎮 Daily games",
        value: [
          "`/dialed score:` — submit your daily Dialed.gg score",
          "`/dialed leaderboard` — today's Dialed.gg standings",
          "`/krillion score:` — paste your Krillion share (or just the number); add `user:` to log it for someone else",
          "`/krillion leaderboard` — today's Krillion standings",
        ].join("\n"),
        inline: false,
      },
      {
        name:  "👤 Your profile",
        value: "Your profile shows your reading stats, all your reviews (filterable by star rating), and your full progress list with any DNF notes. Edit your display name, bio, and colour theme any time.",
        inline: false,
      },
      {
        name:  "📱 Install as an app",
        value: "Open the site in **Safari on iOS** or **Chrome on Android** → Add to Home Screen for a native app experience.",
        inline: false,
      },
    ],
  );

  return res.json({ type:4, data:{ embeds:[embed1, embed2], flags:64 } }); // ephemeral
}

// ── Router ────────────────────────────────────────────────────────────────────
// Handlers call res.json(payload); this collects that payload instead of sending it, so the
// router can decide between answering now or deferring.
function collector() {
  const c = { payload: null, json(p) { c.payload = p; return c; }, status() { return c; } };
  return c;
}

async function runCommand(name, options, discordId, guild_id, res) {
  switch (name) {
    case "shelf":        return await handleShelf(res);
    case "botm":         return await handleBotm(res);
    case "stats":        return await handleStats(res);
    case "search":       return await handleSearch(res, options);
    case "review":       return await handleReview(res, options, discordId);
    case "reading":      return await handleReading(res, options, discordId);
    case "myshelf":      return await handleMyShelf(res, options, discordId);
    case "nominations":  return await handleNominations(res);
    case "leaderboard":      return await handleLeaderboard(res);
    case "members":          return await handleMembers(res, options);
    case "getting-started":  return handleGettingStarted(res);
    case "spicy":            return await handleSpicy(res);
    case "nominate":         return await handleNominate(res, options, discordId);
    case "vote":             return await handleVote(res, options, discordId);
    case "goal":             return await handleGoal(res, options, discordId);
    case "pick":             return await handlePick(res, options, discordId);
    case "dialed":           return await handleDialed(res, options, discordId, guild_id);
    case "krillion":         return await handleKrillion(res, options, discordId);
    default:                 return res.json(err("Unknown command."));
  }
}

// /dialed score and /krillion score reply privately; the "thinking…" placeholder has to be private too, because
// a message can't change from public to private after it's been sent.
const isPrivateReply = (name, options) => ((name === "dialed" || name === "krillion") && options?.[0]?.name === "score") || ["vote", "goal", "pick"].includes(name);

router.post("/", verify, async (req, res) => {
  const { type, data, member, user, guild_id, token, application_id } = req.interaction;
  const discordId = (member?.user || user)?.id;

  if (type === 1) return res.json({ type:1 });
  // Autocomplete: suggestions as you type in a "title" box. Must answer fast, so it isn't deferred.
  if (type === 4) {
    try {
      const focused = (data.options || []).find(o => o.focused);
      const choices = focused?.name === "title" ? await bookChoices(focused.value) : [];
      return res.json({ type: 8, data: { choices } });
    } catch (e) { console.error("Autocomplete error:", e.message); return res.json({ type: 8, data: { choices: [] } }); }
  }
  if (type !== 2) return res.status(400).json({ error: "Unsupported interaction" });   // used to hang with no answer

  const { name, options = [] } = data;
  const c = collector();
  const work = runCommand(name, options, discordId, guild_id, c)
    .then(() => c.payload || err("Something went wrong — try again."))
    .catch(e => { console.error("Interaction error:", e); return err("Something went wrong — try again."); });

  if (!DEFER_AFTER_MS) return res.json(await work);

  const SLOW = Symbol("slow");
  const first = await Promise.race([work, sleep(DEFER_AFTER_MS).then(() => SLOW)]);
  if (first !== SLOW) return res.json(first);

  // Still running: acknowledge now, finish in the background, then replace the placeholder
  res.json({ type:5, data:{ flags: isPrivateReply(name, options) ? 64 : 0 } });
  keepAlive(
    work
      .then(payload => interactionFollowup(application_id, token, payload.data))
      .catch(e => console.error("Slash command follow-up failed:", e.message))
  );
});

module.exports = router;
