import useIsMobile from "../hooks/useIsMobile";

// Grey shimmering placeholders shown while data loads (instead of a bare "Loading…").
export function BookGridSkeleton({ count = 8 }) {
  const isMobile = useIsMobile();
  return (
    <div aria-busy="true" aria-label="Loading books" className="shelf-grid" style={{ "--shelf-gap": isMobile ? "16px" : "28px", gridTemplateColumns: isMobile ? "repeat(2,1fr)" : undefined }}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} style={{ opacity: 1 - i * 0.05 }}>
          <div className="skeleton" style={{ aspectRatio: "2 / 3", borderRadius: 4 }} />
          <div className="skeleton" style={{ height: 14, width: "80%", marginTop: 16 }} />
          <div className="skeleton" style={{ height: 11, width: "55%", marginTop: 8 }} />
        </div>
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
