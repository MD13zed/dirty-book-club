// Trigger warnings on a book that are on the logged-in member's personal "avoid" list.
export function avoidHits(book, user) {
  const avoid = user?.avoid_tw;
  if (!avoid?.length) return [];
  return (book.trigger_warnings || []).filter(t => avoid.includes(t));
}
