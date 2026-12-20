// Run this ONCE to register slash commands with Discord
// Usage: node register-commands.js
// Run from the backend/ directory with your .env filled in

require("dotenv").config();
const https = require("https");

const APP_ID  = process.env.DISCORD_CLIENT_ID;
const TOKEN   = process.env.DISCORD_BOT_TOKEN;
const GUILD   = process.env.DISCORD_GUILD_ID; // optional — set for instant registration

if (!APP_ID || !TOKEN) {
  console.error("❌ DISCORD_CLIENT_ID and DISCORD_BOT_TOKEN must be set in .env");
  process.exit(1);
}

const commands = [
  {
    name:        "shelf",
    description: "Show the 5 most recently added books 📚",
  },
  {
    name:        "botm",
    description: "Show the current Book of the Month 🏆",
  },
  {
    name:        "stats",
    description: "Show Spicy Shelf club statistics 📊",
  },
  {
    name:        "search",
    description: "Search for a book on the shelf 🔍",
    options: [{
      name:        "title",
      description: "Book title to search for",
      type:        3,
      required:    true,
      autocomplete: true,
    }],
  },
  {
    name:        "review",
    description: "Submit or update your review for a book ✍️",
    options: [
      { name: "title",  description: "Book title (start typing to pick one)", type: 3, required: true, autocomplete: true },
      { name: "rating", description: "Star rating (1–5)",            type: 4, required: true, min_value: 1, max_value: 5 },
      { name: "notes",  description: "Your thoughts (optional)",     type: 3, required: false },
      { name: "spice",  description: "Spice level (1–5 peppers, optional)", type: 4, required: false, min_value: 1, max_value: 5 },
    ],
  },
  {
    name:        "reading",
    description: "Update your reading progress for a book 📖",
    options: [
      { name: "title", description: "Book title (start typing to pick one)", type: 3, required: true, autocomplete: true },
      {
        name:        "status",
        description: "Your reading status",
        type:        3,
        required:    true,
        choices: [
          { name: "📚 Want to read",     value: "want_to_read" },
          { name: "📖 Currently reading", value: "reading"      },
          { name: "✅ Finished",          value: "finished"     },
          { name: "💀 Did not finish",    value: "dnf"          },
        ],
      },
      { name: "page", description: "Current page number", type: 4, required: false, min_value: 0 },
    ],
  },
  {
    name:        "myshelf",
    description: "See your reading list — finished, DNF, want to read 📖",
    options: [{
      name:        "status",
      description: "Filter by status (leave blank to see all)",
      type:        3,
      required:    false,
      choices: [
        { name: "📚 Want to read",      value: "want_to_read" },
        { name: "📖 Currently reading", value: "reading"      },
        { name: "✅ Finished",           value: "finished"     },
        { name: "💀 Did not finish",     value: "dnf"          },
      ],
    }],
  },
  {
    name:        "nominations",
    description: "See the current book nominations shortlist 🗳",
  },
  {
    name:        "leaderboard",
    description: "See who has read the most books and left the most reviews 🏅",
  },
  {
    name:        "members",
    description: "See everyone in the club and their reading stats 👥",
    options: [
      {
        name:        "user",
        description: "Look up a specific member",
        type:        6,       // USER type
        required:    false,
      },
    ],
  },
  {
    name:        "spicy",
    description: "The club's spiciest books by pepper rating 🌶️",
  },
  {
    name:        "nominate",
    description: "Nominate a book for Book of the Month 🗳",
    options: [{ name: "title", description: "Book title (start typing to pick one)", type: 3, required: true, autocomplete: true }],
  },
  {
    name:        "vote",
    description: "Vote (or un-vote) on a nominated book 🗳",
    options: [{ name: "title", description: "Nominated book (start typing to pick one)", type: 3, required: true, autocomplete: true }],
  },
  {
    name:        "goal",
    description: "See your books-this-year goal, or set one 🎯",
    options: [{ name: "books", description: "Set your goal for this year (leave empty to just see it)", type: 4, required: false, min_value: 1, max_value: 1000 }],
  },
  {
    name:        "pick",
    description: "Get a random book you haven't started 🎲",
    options: [{ name: "genre", description: "Only pick from this genre (optional, e.g. Romantasy)", type: 3, required: false }],
  },
  {
    name:        "getting-started",
    description: "A full guide to everything you can do on The Spicy Shelf 🔥",
  },
  {
    name:        "dialed",
    description: "Dialed.gg daily score tracking 🎨",
    options: [
      {
        name:        "score",
        description: "Submit your daily Dialed.gg score 🎨",
        type:        1,       // SUB_COMMAND
        options: [
          {
            name:        "score",
            description: "Score out of 50 (e.g. 44.75)",
            type:        10,    // NUMBER
            required:    true,
            min_value:   0,
            max_value:   50,
          },
          {
            name:        "user",
            description: "Member to record the score for (admins only)",
            type:        6,     // USER
            required:    false,
          },
        ],
      },
      {
        name:        "leaderboard",
        description: "Pull today's Dialed.gg leaderboard 🏆",
        type:        1,       // SUB_COMMAND
      },
    ],
  },
  {
    name:        "krillion",
    description: "Krillion (krillion.io) daily score tracking 🦐",
    options: [
      {
        name:        "score",
        description: "Log a Krillion score 🦐",
        type:        1,       // SUB_COMMAND
        options: [
          {
            name:        "score",
            description: "Paste the whole Krillion share, or just the score number (e.g. 420)",
            type:        3,   // STRING
            required:    true,
            max_length:  500,
          },
          {
            name:        "user",
            description: "Member to log the score for (leave empty for yourself)",
            type:        6,   // USER
            required:    false,
          },
        ],
      },
      {
        name:        "leaderboard",
        description: "Pull today's Krillion leaderboard 🏆",
        type:        1,       // SUB_COMMAND
      },
    ],
  },
];

const path = GUILD
  ? `/api/v10/applications/${APP_ID}/guilds/${GUILD}/commands`
  : `/api/v10/applications/${APP_ID}/commands`;

const body = JSON.stringify(commands);

const reqOpts = {
  hostname: "discord.com",
  path,
  method:  "PUT",
  headers: {
    "Content-Type":   "application/json",
    "Content-Length": Buffer.byteLength(body),
    "Authorization":  `Bot ${TOKEN}`,
  },
};

console.log(`Registering ${commands.length} commands ${GUILD ? `to guild ${GUILD}` : "globally"}...`);

const req = https.request(reqOpts, res => {
  let data = "";
  res.on("data", d => data += d);
  res.on("end", () => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      const cmds = JSON.parse(data);
      console.log(`✓ Registered ${cmds.length} commands:`);
      cmds.forEach(c => console.log(`  /${c.name} — ${c.description}`));
      if (!GUILD) console.log("\n⚠  Global commands take up to 1 hour to appear. Set DISCORD_GUILD_ID for instant.");
    } else {
      console.error("❌ Failed:", res.statusCode, data);
    }
  });
});

req.on("error", e => console.error("Request error:", e.message));
req.write(body);
req.end();
