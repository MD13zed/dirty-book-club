// Props that make a clickable <div> usable from the keyboard (focusable, Enter/Space activates).
// Prefer a real <button> where the layout allows; use this for card-style rows.
//   <div {...clickable(() => open(book), "Open " + book.title)} style={…}>
export function clickable(handler, label) {
  return {
    role: "button",
    tabIndex: 0,
    ...(label ? { "aria-label": label } : {}),
    onClick: handler,
    onKeyDown: (e) => {
      if (e.target !== e.currentTarget) return;          // ignore keys pressed on buttons inside
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handler(e); }
    },
  };
}
