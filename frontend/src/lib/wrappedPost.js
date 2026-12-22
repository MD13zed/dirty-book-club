const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const LIMIT = 1900;                       // Discord allows 2000 characters per message

// Stop book titles from turning into Discord formatting (*italic*, ||spoiler||, links…)
const esc = (t) => String(t ?? "").replace(/([\\*_~`|>[\]])/g, "\\$1");

// Turns a Wrapped result (from /api/wrapped) into a post ready to paste into Discord.
// Optional lines are dropped from the bottom up if the post would be too long.
export function buildWrappedPost(w, link) {
  const head = [`📚 **My ${w.year} in books** — The Spicy Shelf`, ""];
  const optional = [];
  head.push(`📖 **${w.finished}** ${w.finished === 1 ? "book" : "books"} finished${w.pages > 0 ? ` · **${w.pages.toLocaleString("en-US")}** pages` : ""}`);
  if (w.busiest_month) optional.push(`📅 Busiest month: **${MONTHS[w.busiest_month.month - 1]}** (${w.busiest_month.finished} ${w.busiest_month.finished === 1 ? "book" : "books"})`);
  if (w.top_genres?.length) optional.push(`🎭 Most read: ${w.top_genres.map(g => `${esc(g.genre)} (${g.count})`).join(", ")}`);
  if (w.spiciest) optional.push(`🌶️ Spiciest read: **${esc(w.spiciest.title)}** ${"🌶️".repeat(w.spiciest.spice)}`);
  if (w.longest) optional.push(`📏 Longest: **${esc(w.longest.title)}** (${w.longest.pages.toLocaleString("en-US")} pages)`);
  const extras = [];
  if (w.reviews_written) extras.push(`${w.reviews_written} ${w.reviews_written === 1 ? "review" : "reviews"}`);
  if (w.avg_rating != null) extras.push(`${w.avg_rating.toFixed(1)}⭐ average`);
  if (w.botm_read) extras.push(`${w.botm_read} Book${w.botm_read === 1 ? "" : "s"} of the Month`);
  if (w.dnf) extras.push(`${w.dnf} set down`);
  if (extras.length) optional.push(`💬 ${extras.join(" · ")}`);
  if (w.top_rated?.length) {
    optional.push("", "⭐ **Top rated**", ...w.top_rated.map(b => `> **${esc(b.title)}**${b.author ? ` — ${esc(b.author)}` : ""} ${"⭐".repeat(b.rating)}`));
  }
  const tail = ["", `See mine: ${link}`];

  let lines = [...head, ...optional, ...tail];
  while (lines.join("\n").length > LIMIT && optional.length) { optional.pop(); lines = [...head, ...optional, ...tail]; }
  return lines.join("\n");
}
