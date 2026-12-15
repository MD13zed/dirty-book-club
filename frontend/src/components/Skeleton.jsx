import useIsMobile from "../hooks/useIsMobile";

// Grey shimmering placeholders shown while data loads (instead of a bare "Loading…").
export function BookGridSkeleton({ count = 8 }) {
  const isMobile = useIsMobile();
  return (
    <div aria-busy="true" aria-label="Loading books" style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(2,1fr)" : "repeat(auto-fill,minmax(200px,1fr))", gap: isMobile ? 10 : 14 }}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton" style={{ height: 330, borderRadius: 4, opacity: 1 - i * 0.04 }} />
      ))}
    </div>
  );
}

export function ListSkeleton({ rows = 4, height = 90 }) {
  return (
    <div aria-busy="true" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton" style={{ height, borderRadius: 6 }} />)}
    </div>
  );
}
