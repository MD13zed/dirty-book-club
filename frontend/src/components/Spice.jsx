import { useState } from "react";
import { useTheme } from "../App";

// Peppers are always red-orange, whatever theme is active — a purple pepper just reads wrong.
export const SPICE_COLOR = "#e8512f";

function Pepper({ on, size, color, offColor }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ display: "block", flexShrink: 0, fill: on ? color : offColor, transition: "fill .15s" }}>
      <path d="M6.5 9.5C9 7 14 7.2 17 10.2c2.4 2.4 3.6 5.6 3.5 9.8-5.2.2-10.2-1.3-13.2-5-1.6-2-1.8-3.8-.8-5.5z" />
      <path d="M7 9c-.4-2.4.5-4.2 2.8-5.5l1 1.7C9.400 6.100 8.900 7.200 9 8.600z" />
    </svg>
  );
}

// Spice rating, 1–5 peppers. Read-only when there is no onChange (value may be fractional — it's rounded
// for display); editable otherwise, where tapping the current value again clears it.
export default function SpiceRating({ value = 0, onChange, size = 15, emptyLabel = "No spice rating yet" }) {
  const { C } = useTheme();
  const [hover, setHover] = useState(0);
  const shown = Math.round(value || 0);
  const off = C.border;

  if (!onChange) {
    return (
      <div role="img" aria-label={shown ? `Spice level ${shown} out of 5` : emptyLabel} style={{ display: "flex", gap: 2 }}>
        {[1, 2, 3, 4, 5].map(i => <Pepper key={i} on={i <= shown} size={size} color={SPICE_COLOR} offColor={off} />)}
      </div>
    );
  }
  return (
    <div role="group" aria-label="Your spice rating" style={{ display: "flex", gap: 4 }}>
      {[1, 2, 3, 4, 5].map(i => (
        <button key={i} type="button" aria-label={`${i} ${i === 1 ? "pepper" : "peppers"}`} aria-pressed={value === i}
          onClick={() => onChange(value === i ? 0 : i)} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(0)}
          style={{ background: "none", border: "none", padding: 2 }}>
          <Pepper on={i <= (hover || value)} size={size} color={SPICE_COLOR} offColor={off} />
        </button>
      ))}
    </div>
  );
}

export const spiceAverage = (reviews = []) => {
  const rated = reviews.filter(r => r.spice > 0);
  return rated.length ? rated.reduce((s, r) => s + r.spice, 0) / rated.length : 0;
};
