const { discordRequest } = require("./discord");

// Asks Discord (using the bot, which is already in the server) whether this user is a member.
// true / false when Discord answers; THROWS if it can't be checked (not configured, Discord down, bad token …)
// — callers decide whether that means "refuse" (login) or "carry on" (the hourly re-check).
async function isGuildMember(discordId) {
  const guildId = process.env.DISCORD_GUILD_ID;
  if (!guildId || !process.env.DISCORD_BOT_TOKEN) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("DISCORD_GUILD_ID / DISCORD_BOT_TOKEN not configured — cannot check server membership");
    }
    console.warn("Guild membership check skipped (DISCORD_GUILD_ID / DISCORD_BOT_TOKEN not set, non-production)");
    return true;
  }
  const { status, data } = await discordRequest("GET", `/guilds/${guildId}/members/${discordId}`);
  if (status === 200) return true;
  if (status === 404 && data?.code === 10007) return false;   // "Unknown Member" → not in the server
  throw new Error(`Guild membership check failed: HTTP ${status} ${JSON.stringify(data)}`);
}

module.exports = { isGuildMember };
