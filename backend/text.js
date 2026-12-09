// Text helpers for anything that goes into Discord messages or SQL LIKE patterns.

// Member names and book titles are typed by users. Without this, a display name like
// "**[click](https://evil.example)**" would render as bold text with a live link in
// our Discord embeds. Backslash-escapes Discord's markdown characters so the text
// shows exactly as typed.
function md(text) {
  return String(text ?? "").replace(/([\\*_~`|>\[\]])/g, "\\$1");
}

// For ILIKE / LIKE: make %, _ and \ in what someone typed match literally instead of acting as wildcards.
function likeEscape(text) {
  return String(text ?? "").replace(/[\\%_]/g, "\\$&");
}

// Rank label for a leaderboard row: medals for the top 3, keycap numbers up to 10, then plain "11." etc.
const RANK_LABELS = ["🥇", "🥈", "🥉", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣", "🔟"];
function rankLabel(index) {
  return RANK_LABELS[index] || `**${index + 1}.**`;
}

// Discord rejects messages over 2000 characters. These keep long leaderboards under that
// (limit left a little under 2000 as headroom), always cutting between lines.
const DISCORD_SAFE_LENGTH = 1900;

// Split into several messages, each ending on a line break.
function splitForDiscord(content, max = DISCORD_SAFE_LENGTH) {
  const chunks = [];
  let current = "";
  for (const line of String(content).split("\n")) {
    const piece = line.length > max ? line.slice(0, max) : line;   // a single line should never be this long
    if (current && current.length + 1 + piece.length > max) { chunks.push(current); current = piece; }
    else current = current ? current + "\n" + piece : piece;
  }
  if (current) chunks.push(current);
  return chunks;
}

// For replies that can only be one message (slash-command responses): cut the list short and say so.
function clipForDiscord(content, max = DISCORD_SAFE_LENGTH) {
  const text = String(content);
  if (text.length <= max) return text;
  const note = "\n*…list too long to show here*";
  const cut = text.slice(0, max - note.length);
  return cut.slice(0, cut.lastIndexOf("\n")) + note;
}

module.exports = { md, likeEscape, rankLabel, splitForDiscord, clipForDiscord, DISCORD_SAFE_LENGTH };
