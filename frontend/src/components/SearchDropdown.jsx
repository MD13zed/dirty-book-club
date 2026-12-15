import { coverSrc } from "../api";

// Results list under the "search to pre-fill" box.
export default function SearchDropdown({ results, onPick, C, inline = false }) {
  if (!results.length) return null;
  // inline (mobile): render in normal flow so the bottom sheet's overflow:auto
  // can't clip it, and there's no nested scroll container to swallow the tap.
  // overlay (desktop): absolute dropdown that floats over the fields.
  const wrapStyle = inline
    ? { position:"relative", marginTop:6, background:C.card, border:`1px solid ${C.border}`, borderRadius:4, boxShadow:"0 8px 24px #0008", overflow:"hidden" }
    : { position:"absolute", top:"100%", left:0, right:0, background:C.card, border:`1px solid ${C.border}`, borderRadius:4, zIndex:200, boxShadow:"0 8px 24px #0008", overflow:"hidden", maxHeight:280, overflowY:"auto" };
  return (
    <div style={wrapStyle}>
      {results.map((r, i) => (
        <div key={i}
          onPointerDown={e => { e.preventDefault(); onPick(r); }}
          style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 12px", borderBottom: i < results.length-1 ? `1px solid ${C.border2}` : "none", cursor:"pointer", background:"transparent", touchAction:"manipulation" }}
          onMouseEnter={e => e.currentTarget.style.background = C.bg2}
          onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
          {r.cover_url
            ? <img src={coverSrc(r.cover_url)} alt="" style={{ width:28, height:40, objectFit:"cover", borderRadius:2, flexShrink:0 }} />
            : <div style={{ width:28, height:40, background:C.border, borderRadius:2, flexShrink:0 }} />
          }
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ fontFamily:"'EB Garamond',serif", fontSize:14, color:C.text, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{r.title}</div>
            <div style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer }}>{r.author}{r.total_pages ? ` · ${r.total_pages}pp` : ""}</div>
          </div>
          {r.alreadyInLibrary && (
            <span style={{ fontFamily:"var(--font-ui)", fontSize:10, color:C.accent2, border:`1px solid ${C.accent2}55`, borderRadius:3, padding:"2px 6px", flexShrink:0 }}>In library</span>
          )}
        </div>
      ))}
    </div>
  );
}
