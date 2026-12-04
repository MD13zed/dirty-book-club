// Krillion (krillion.io) daily score tracking — share-text parsing, tier names and the daily leaderboard.
// The game gives 7 prompts a day; the total ("420") is the score and also the depth (4,200 m).
const pool = require("./db/pool");
const { md } = require("./text");

const KRILLION_URL = "https://krillion.io";

// Krillion's real maximum isn't published (the results chart runs 0–700), so this is only a
// sanity limit to catch typos — not a rule of the game. Raise it if anyone ever beats it.
const MAX_SCORE = 1000;

const MEDALS = ["🥇", "🥈", "🥉", "4️⃣", "5️⃣"];

// "The Bearing" table from the results screen
const TIERS = [
  { min: 450, name: "Trench dweller" },
  { min: 351, name: "Deep cut" },
  { min: 251, name: "Rare" },
  { min: 151, name: "Schooler" },
  { min: 0,   name: "Plankton" },
];

function tierName(score) {
  return (TIERS.find(t => score >= t.min) || TIERS[TIERS.length - 1]).name;
}

// Accepts either the whole pasted share:
//     Krillion #141 🦐
//     420
//     🦑🦑🦑🦑🦑🦑🦑
// or just the number ("420"). Returns { score, dive } or { error }.
// Line breaks are optional — Discord's slash-command box often flattens them to spaces.
function parseShare(input) {
  const text = String(input ?? "").trim();
  if (!text) return { error: "Paste your Krillion share (or just your score)." };

  let score, dive = null;

  if (/^\d{1,4}$/.test(text)) {
    score = Number(text);
  } else {
    const header = text.match(/krillion\s*#\s*(\d+)/i);
    if (!header) return { error: "I couldn't read that. Paste the whole Krillion share (it starts with `Krillion #123`) or just your score number." };
    dive = Number(header[1]);
    const after = text.slice(header.index + header[0].length);
    const num = after.match(/(?<![\d,.])(\d{1,4})(?![\d,.])/);
    if (!num) return { error: "I found the Krillion header but no score number after it." };
    score = Number(num[1]);
  }

  if (score > MAX_SCORE) return { error: `That score looks too high (limit ${MAX_SCORE}). Check the number and try again.` };
  return { score, dive };
}

async function getTodayLeaderboard(todayStr) {
  const { rows } = await pool.query(`
    SELECT m.discord_id, m.display_name, m.username, ks.score
    FROM krillion_scores ks JOIN members m ON m.id = ks.member_id
    WHERE ks.play_date = $1::date
    ORDER BY ks.score DESC, ks.submitted_at ASC, m.id
    LIMIT 5
  `, [todayStr]);
  return rows;
}

// Lines for the Krillion section of a post. `final` = end-of-day wording.
function buildSection({ today, final = false }) {
  const lines = [];
  lines.push(final
    ? `🦐 **[KRILLION](${KRILLION_URL}) — FINAL RESULTS**`
    : `🦐 **[KRILLION](${KRILLION_URL}) — TODAY'S LEADERBOARD**`);
  if (!today.length) {
    lines.push(final ? "🌊 *Nobody dove today — see you tomorrow!*" : "🌊 *Nobody has dived yet — be the first!*");
    return lines;
  }
  today.forEach((entry, i) => {
    const name = md(entry.display_name || entry.username);
    lines.push(`${MEDALS[i]} **${name}** — \`${entry.score}\` · ${tierName(entry.score)}`);
  });
  lines.push(final
    ? `🎉 **Deepest Dive:** <@${today[0].discord_id}>  —  **${today[0].score}** 🎉`
    : `🔥 **Deepest so far:** <@${today[0].discord_id}>  —  **${today[0].score}**`);
  return lines;
}

module.exports = { KRILLION_URL, MAX_SCORE, parseShare, tierName, getTodayLeaderboard, buildSection };
