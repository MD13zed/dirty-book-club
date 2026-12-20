const jwt  = require("jsonwebtoken");
const pool = require("../db/pool");
const { isGuildMember } = require("../guild");

const RECHECK_MS = 60 * 60 * 1000;     // ask Discord again at most once an hour per member
const inflight = new Map();            // member id → pending check, so a page that fires 5 requests asks Discord once

function readToken(req) {
  const header = req.headers.authorization || "";
  return header.startsWith("Bearer ") ? header.slice(7) : null;
}

// Is this member still in the Discord server? Remembered for an hour (members.guild_checked_at).
// Fails OPEN: if Discord can't be reached, or the bot isn't configured, they stay logged in — a Discord
// hiccup must never lock the whole club out. Only a definite "not in the server" answer blocks.
async function stillInServer(m) {
  if (m.guild_checked_at && Date.now() - new Date(m.guild_checked_at).getTime() < RECHECK_MS) return true;
  if (inflight.has(m.id)) return inflight.get(m.id);
  const p = (async () => {
    try {
      const ok = await isGuildMember(m.discord_id);
      if (ok) await pool.query("UPDATE members SET guild_checked_at = CURRENT_TIMESTAMP WHERE id = $1", [m.id]);
      return ok;
    } catch (e) {
      console.warn("Membership re-check skipped:", e.message);
      return true;
    }
  })().finally(() => inflight.delete(m.id));
  inflight.set(m.id, p);
  return p;
}

// Verifies the login token AND that the member still exists and is still in the Discord server.
// Tokens last 30 days, so without these lookups a removed (or departed) member could keep using the
// library until theirs expired. (Admin status is deliberately not trusted from the token — see requireAdmin.js.)
async function auth(req, res, next) {
  const token = readToken(req);
  if (!token) return res.status(401).json({ error: "No token" });

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
  } catch {
    return res.status(401).json({ error: "Invalid token" });
  }

  try {
    const { rows: [m] } = await pool.query("SELECT id, discord_id, guild_checked_at FROM members WHERE id = $1", [payload.id]);
    if (!m) return res.status(401).json({ error: "Account not found" });
    if (!(await stillInServer(m))) return res.status(401).json({ error: "not_in_server" });
    req.user = payload;
    next();
  } catch (e) {
    next(e);
  }
}

function optionalAuth(req, res, next) {
  const token = readToken(req);
  if (token) {
    try { req.user = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] }); } catch { /* anonymous */ }
  }
  next();
}

module.exports = { auth, optionalAuth };
