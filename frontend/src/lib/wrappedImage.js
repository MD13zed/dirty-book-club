import { coverSrc } from "../api";

// Draws a member's Wrapped as a shareable picture (PNG, 1080 px wide) using the colours of their own theme.
// Everything is drawn in the browser on a <canvas> — nothing is uploaded, and it costs the server nothing.

const W = 1080, PAD = 80;
const SERIF = '"Playfair Display", Georgia, serif';
const SANS  = 'Inter, system-ui, sans-serif';
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const SPICE = "#e8512f";
// Same pepper shape as the site's SpiceRating (24×24 viewBox)
const PEPPER = ["M6.5 9.5C9 7 14 7.2 17 10.2c2.4 2.4 3.6 5.6 3.5 9.8-5.2.2-10.2-1.3-13.2-5-1.6-2-1.8-3.8-.8-5.5z", "M7 9c-.4-2.4.5-4.2 2.8-5.5l1 1.7C9.4 6.1 8.9 7.2 9 8.6z"];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function fit(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = String(text);
  while (t.length > 1 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
  return t.trimEnd() + "…";
}
function wrap(ctx, text, maxW, maxLines) {
  const words = String(text).split(/\s+/), lines = [];
  let cur = "";
  for (const word of words) {
    const test = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(test).width <= maxW || !cur) cur = test; else { lines.push(cur); cur = word; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = fit(ctx, lines[maxLines - 1] + "…", maxW); }
  return lines;
}
function drawPepper(ctx, x, y, size, filled, off) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 24, size / 24);
  ctx.fillStyle = filled ? SPICE : off;
  PEPPER.forEach(d => ctx.fill(new Path2D(d)));
  ctx.restore();
}
// Fill a rectangle with an image, cropping to cover it (like CSS object-fit: cover)
function drawCover(ctx, img, x, y, w, h) {
  const s = Math.max(w / img.width, h / img.height), sw = w / s, sh = h / s;
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}

const browserEnv = () => ({
  createCanvas: (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; },
  loadImage: (src) => new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = "anonymous";                 // needed so the finished picture can be saved; a cover that refuses is simply skipped
    const t = setTimeout(() => resolve(null), 8000);
    img.onload = () => { clearTimeout(t); resolve(img); };
    img.onerror = () => { clearTimeout(t); resolve(null); };
    img.src = src;
  }),
  toBlob: (canvas) => new Promise(resolve => canvas.toBlob(resolve, "image/png")),
  loadFonts: () => Promise.all([
    document.fonts.load(`italic 700 40px ${SERIF}`), document.fonts.load(`900 40px ${SERIF}`),
    document.fonts.load(`600 30px ${SERIF}`), document.fonts.load(`600 24px ${SANS}`), document.fonts.load(`400 24px ${SANS}`),
  ]).catch(() => {}),
  coverUrl: coverSrc,
});

// `env` can be swapped (the tests draw with node-canvas); in the browser the defaults are used.
export async function renderWrappedImage(w, C, env = browserEnv()) {
  await env.loadFonts();
  const tops = (w.top_rated || []).slice(0, 3);
  const [badge, ...covers] = await Promise.all([env.loadImage("/icon-512.png"), ...tops.map(b => (b.cover_url ? env.loadImage(env.coverUrl(b.cover_url)) : null))]);

  const rows = [];
  if (w.busiest_month) rows.push({ label: "BUSIEST MONTH", value: `${MONTHS[w.busiest_month.month - 1]} · ${w.busiest_month.finished} ${w.busiest_month.finished === 1 ? "book" : "books"}` });
  if (w.top_genres?.length) rows.push({ label: "MOST READ", value: w.top_genres.map(g => g.genre).join("  ·  ") });
  if (w.spiciest) rows.push({ label: "SPICIEST READ", value: w.spiciest.title, spice: w.spiciest.spice });
  if (w.longest) rows.push({ label: "LONGEST READ", value: `${w.longest.title} · ${w.longest.pages.toLocaleString("en-US")} pages` });
  const extras = [];
  if (w.reviews_written) extras.push(`${w.reviews_written} ${w.reviews_written === 1 ? "review" : "reviews"}`);
  if (w.avg_rating != null) extras.push(`${w.avg_rating.toFixed(1)}★ average`);
  if (w.botm_read) extras.push(`${w.botm_read} Book${w.botm_read === 1 ? "" : "s"} of the Month`);
  if (extras.length) rows.push({ label: "ALSO", value: extras.join("  ·  ") });

  // One pass measures the height, the second draws — so a short year gives a shorter picture instead of an empty one
  const paint = (ctx, draw) => {
    let y = 76;
    if (draw) {
      const bg = ctx.createLinearGradient(0, 0, 0, ctx.canvas.height);
      bg.addColorStop(0, C.bg2 || C.bg); bg.addColorStop(1, C.bg);
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, ctx.canvas.height);
      const glow = ctx.createRadialGradient(W - 120, 120, 10, W - 120, 120, 620);
      glow.addColorStop(0, C.accent + "38"); glow.addColorStop(1, C.accent + "00");
      ctx.fillStyle = glow; ctx.fillRect(0, 0, W, ctx.canvas.height);
      ctx.strokeStyle = C.border; ctx.lineWidth = 3; roundRect(ctx, 22, 22, W - 44, ctx.canvas.height - 44, 40); ctx.stroke();
    }
    // header: badge + site name
    if (draw) {
      if (badge) { ctx.save(); ctx.beginPath(); ctx.arc(PAD + 48, y + 48, 48, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(badge, PAD, y, 96, 96); ctx.restore(); }
      ctx.fillStyle = C.accent; ctx.font = `italic 700 46px ${SERIF}`; ctx.textBaseline = "alphabetic";
      ctx.fillText("The Spicy Shelf", PAD + 120, y + 62);
    }
    y += 96 + 56;
    // title
    ctx.font = `italic 700 66px ${SERIF}`;
    const titleLines = wrap(ctx, `${w.member.name}’s ${w.year} in books`, W - PAD * 2, 2);
    titleLines.forEach((line, i) => { if (draw) { ctx.fillStyle = C.text; ctx.font = `italic 700 66px ${SERIF}`; ctx.fillText(line, PAD, y + 56 + i * 78); } });
    y += titleLines.length * 78 + 44;
    // big numbers
    const colW = (W - PAD * 2) / (w.pages > 0 ? 2 : 1);
    const big = [[String(w.finished), w.finished === 1 ? "BOOK FINISHED" : "BOOKS FINISHED"]];
    if (w.pages > 0) big.push([w.pages.toLocaleString("en-US"), "PAGES READ"]);
    big.forEach(([num, label], i) => {
      if (!draw) return;
      const x = PAD + i * colW;
      // shrink the number until it fits its column (a 5-digit page count is wide)
      // (Inter, not the headline serif: Playfair's numerals are old-style, so digits bob up and down at this size)
      let size = 150; ctx.font = `700 ${size}px ${SANS}`;
      while (size > 72 && ctx.measureText(num).width > colW - 36) { size -= 6; ctx.font = `700 ${size}px ${SANS}`; }
      ctx.fillStyle = C.accent; ctx.fillText(num, x - 4, y + 136);
      ctx.fillStyle = C.muted; ctx.font = `600 28px ${SANS}`; ctx.fillText(label, x + 4, y + 190);
    });
    y += 190 + 70;
    // top rated covers
    if (tops.length) {
      if (draw) { ctx.fillStyle = C.dim; ctx.font = `600 24px ${SANS}`; ctx.fillText("TOP RATED", PAD, y + 8); }
      y += 40;
      const cw = 280, ch = 420, gap = 40, total = tops.length * cw + (tops.length - 1) * gap, x0 = (W - total) / 2;
      tops.forEach((b, i) => {
        if (!draw) return;
        const x = x0 + i * (cw + gap);
        ctx.save(); ctx.shadowColor = "#000a"; ctx.shadowBlur = 28; ctx.shadowOffsetY = 12;
        roundRect(ctx, x, y, cw, ch, 10); ctx.fillStyle = C.card; ctx.fill(); ctx.restore();
        ctx.save(); roundRect(ctx, x, y, cw, ch, 10); ctx.clip();
        if (covers[i]) drawCover(ctx, covers[i], x, y, cw, ch);
        else { ctx.fillStyle = C.card2 || C.card; ctx.fillRect(x, y, cw, ch); ctx.fillStyle = C.muted; ctx.font = `italic 600 30px ${SERIF}`; ctx.textAlign = "center";
               wrap(ctx, b.title, cw - 50, 5).forEach((l, k) => ctx.fillText(l, x + cw / 2, y + 120 + k * 42)); ctx.textAlign = "left"; }
        ctx.restore();
        ctx.fillStyle = C.accent; ctx.font = `600 38px ${SANS}`; ctx.textAlign = "center";
        ctx.fillText("★".repeat(b.rating), x + cw / 2, y + ch + 52); ctx.textAlign = "left";
      });
      y += 420 + 52 + 60;
    }
    // facts
    rows.forEach(row => {
      if (draw) {
        ctx.fillStyle = C.dim; ctx.font = `600 22px ${SANS}`; ctx.fillText(row.label, PAD, y + 4);
        ctx.fillStyle = C.text;
        const room = W - PAD * 2 - (row.spice ? 5 * 46 + 24 : 0);
        let size = 36; ctx.font = `600 ${size}px ${SERIF}`;
        while (size > 26 && ctx.measureText(row.value).width > room) { size -= 2; ctx.font = `600 ${size}px ${SERIF}`; }   // long line? use smaller type before cutting it off
        const text = fit(ctx, row.value, room);
        ctx.fillText(text, PAD, y + 48);
        if (row.spice) { const tx = PAD + ctx.measureText(text).width + 24; for (let i = 0; i < 5; i++) drawPepper(ctx, tx + i * 46, y + 14, 40, i < row.spice, C.border); }
      }
      y += 104;
    });
    // footer
    y += 8;
    if (draw) {
      ctx.fillStyle = C.border; ctx.fillRect(PAD, y, W - PAD * 2, 2);
      ctx.fillStyle = C.muted; ctx.font = `500 26px ${SANS}`; ctx.textAlign = "center";
      ctx.fillText("thespicyshelf.vercel.app", W / 2, y + 62); ctx.textAlign = "left";
    }
    return y + 62 + 64;
  };

  const height = Math.round(paint(env.createCanvas(W, 10).getContext("2d"), false));
  const canvas = env.createCanvas(W, height);
  paint(canvas.getContext("2d"), true);
  return env.toBlob(canvas);
}
