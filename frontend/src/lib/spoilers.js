// Reviews can hide plot details with ||double bars|| — the same syntax Discord uses, so a review
// posted to the club's Discord channel stays hidden there too.

// Split text into [{ text, spoiler }] parts. An unmatched "||" is left as ordinary text.
export function splitSpoilers(text) {
  const parts = [];
  const re = /\|\|([\s\S]+?)\|\|/g;
  let last = 0, m;
  while ((m = re.exec(text || ""))) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index), spoiler: false });
    parts.push({ text: m[1], spoiler: true });
    last = m.index + m[0].length;
  }
  if (last < (text || "").length) parts.push({ text: text.slice(last), spoiler: false });
  return parts;
}

// Wrap the selected part of a textarea in ||…||. Returns { value, selectionStart, selectionEnd }.
export function wrapSelectionAsSpoiler(value, start, end) {
  if (start === end) {
    const v = value.slice(0, start) + "||spoiler||" + value.slice(end);
    return { value: v, selectionStart: start + 2, selectionEnd: start + 9 };
  }
  const v = value.slice(0, start) + "||" + value.slice(start, end) + "||" + value.slice(end);
  return { value: v, selectionStart: start + 2, selectionEnd: end + 2 };
}
