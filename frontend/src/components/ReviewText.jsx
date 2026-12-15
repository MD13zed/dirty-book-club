import { useState } from "react";
import { splitSpoilers } from "../lib/spoilers";

function Spoiler({ children }) {
  const [shown, setShown] = useState(false);
  return (
    <button type="button" className="spoiler" aria-pressed={shown}
      aria-label={shown ? "Spoiler (shown) — tap to hide" : "Spoiler hidden — tap to show"}
      onClick={(e) => { e.stopPropagation(); setShown(s => !s); }}>
      {children}
    </button>
  );
}

// Renders review text with ||spoilers|| hidden until tapped.
export default function ReviewText({ text, style }) {
  return (
    <span style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", ...style }}>
      {splitSpoilers(text).map((p, i) => p.spoiler ? <Spoiler key={i}>{p.text}</Spoiler> : <span key={i}>{p.text}</span>)}
    </span>
  );
}
