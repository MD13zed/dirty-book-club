const router  = require("express").Router();
const crypto  = require("crypto");
const axios   = require("axios");
const jwt     = require("jsonwebtoken");
const pool    = require("../db/pool");
const { discordRequest } = require("../discord");
const { fail } = require("../http");

const DISCORD_API = "https://discord.com/api/v10";

// ── OAuth "state" — stops login CSRF (someone tricking your browser into finishing THEIR login) ──
// A random value goes into a short-lived cookie AND the Discord URL; when Discord sends the
// browser back, the two must match. The cookie is set and read on the backend's own domain.
const STATE_COOKIE = "dbc_oauth_state";
const cookieOpts = () => ({
  httpOnly: true,
  secure:   process.env.NODE_ENV === "production",
  sameSite: "lax",          // lax (not strict) so the cookie survives the redirect back from Discord
  path:     "/auth",
});
function readCookie(req, name) {
  const hit = (req.headers.cookie || "").split(/;\s*/).find(c => c.startsWith(name + "="));
  if (!hit) return "";
  try { return decodeURIComponent(hit.slice(name.length + 1)); } catch { return ""; }
}
function sameSecret(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y);
}

// Only people who are in the club's Discord server may log in. Asks Discord
// (using the bot, which is already in the server) whether this user is a member.
// Fails CLOSED in production if it can't be checked.
async function isGuildMember(discordId) {
  const guildId = process.env.DISCORD_GUILD_ID;
  if (!guildId || !process.env.DISCORD_BOT_TOKEN) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("DISCORD_GUILD_ID / DISCORD_BOT_TOKEN not configured — refusing login");
    }
    console.warn("Guild membership check skipped (DISCORD_GUILD_ID / DISCORD_BOT_TOKEN not set, non-production)");
    return true;
  }
  const { status, data } = await discordRequest("GET", `/guilds/${guildId}/members/${discordId}`);
  if (status === 200) return true;
  if (status === 404 && data?.code === 10007) return false;   // "Unknown Member" → not in the server
  throw new Error(`Guild membership check failed: HTTP ${status} ${JSON.stringify(data)}`);
}

router.get("/discord", (req, res) => {
  const state = crypto.randomBytes(24).toString("hex");
  res.cookie(STATE_COOKIE, state, { ...cookieOpts(), maxAge: 10 * 60 * 1000 });
  const params = new URLSearchParams({
    client_id:     process.env.DISCORD_CLIENT_ID,
    redirect_uri:  process.env.DISCORD_REDIRECT_URI,
    response_type: "code",
    scope:         "identify",
    state,
  });
  res.redirect(`https://discord.com/api/oauth2/authorize?${params}`);
});

router.get("/discord/callback", async (req, res) => {
  const { code, state } = req.query;
  const expectedState = readCookie(req, STATE_COOKIE);
  res.clearCookie(STATE_COOKIE, cookieOpts());   // single use, win or lose
  if (!code) return res.redirect(`${process.env.FRONTEND_URL}?error=no_code`);
  if (!sameSecret(state || "", expectedState)) {
    console.warn("OAuth state mismatch — login rejected");
    return res.redirect(`${process.env.FRONTEND_URL}?error=oauth_failed`);
  }

  try {
    const tokenRes = await axios.post(
      `${DISCORD_API}/oauth2/token`,
      new URLSearchParams({
        client_id:     process.env.DISCORD_CLIENT_ID,
        client_secret: process.env.DISCORD_CLIENT_SECRET,
        grant_type:    "authorization_code",
        code,
        redirect_uri:  process.env.DISCORD_REDIRECT_URI,
      }),
      { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
    );

    const userRes = await axios.get(`${DISCORD_API}/users/@me`, {
      headers: { Authorization: `Bearer ${tokenRes.data.access_token}` },
    });
    const { id: discordId, username, global_name, avatar } = userRes.data;

    // Gate BEFORE touching the members table so outsiders never get an account.
    if (!(await isGuildMember(discordId))) {
      console.warn(`Login blocked — ${discordId} is not in the Discord server`);
      return res.redirect(`${process.env.FRONTEND_URL}?error=not_in_server`);
    }

    const displayName = global_name || username;
    const avatarUrl   = avatar
      ? `https://cdn.discordapp.com/avatars/${discordId}/${avatar}.png`
      : `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(discordId) >> 22n) % 6n)}.png`;

    await pool.query(
      `INSERT INTO members (discord_id, username, display_name, avatar_url)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (discord_id) DO UPDATE SET
         username     = EXCLUDED.username,
         display_name = COALESCE(members.display_name, EXCLUDED.display_name),   -- keep a name edited on the profile page
         avatar_url   = EXCLUDED.avatar_url,
         last_seen    = CURRENT_TIMESTAMP`,
      [discordId, username, displayName, avatarUrl]
    );

    const { rows } = await pool.query(
      "SELECT id, is_admin, theme FROM members WHERE discord_id = $1",
      [discordId]
    );
    const member = rows[0];

    const token = jwt.sign(
      { id: member.id, discordId, username: displayName, is_admin: member.is_admin },
      process.env.JWT_SECRET,
      { expiresIn: "30d" }
    );

    // Token goes in the URL *fragment* (#…), which browsers never send to servers,
    // so it stays out of server logs and the service-worker cache.
    res.redirect(`${process.env.FRONTEND_URL}/login-success#token=${token}`);
  } catch (err) {
    console.error("Discord OAuth error:", err.response?.data || err.message);
    res.redirect(`${process.env.FRONTEND_URL}?error=oauth_failed`);
  }
});

router.get("/me", require("../middleware/auth").auth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, discord_id, username, display_name, avatar_url, bio, is_admin, theme, joined_at
       FROM members WHERE id = $1`,
      [req.user.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Not found" });
    res.json(rows[0]);
  } catch (e) { fail(res, e); }
});

module.exports = router;
