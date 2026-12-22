import { useEffect, useRef, useState } from "react";
import { Copy, Check, Image as ImageIcon, Download, Share2 } from "lucide-react";
import { useTheme } from "../App";
import { buildWrappedPost } from "../lib/wrappedPost";
import { renderWrappedImage } from "../lib/wrappedImage";

// "Share your Wrapped": a ready-made Discord post you can tweak, then copy with one tap.
export default function WrappedShare({ w, card, eyebrow }) {
  const { C } = useTheme();
  const link = `${window.location.origin}/wrapped/${w.member.id}?year=${w.year}`;
  const [text, setText] = useState(() => buildWrappedPost(w, link));
  const [state, setState] = useState("idle");        // idle | copied | manual
  const ref = useRef(null);

  // ── the picture version
  const [img, setImg] = useState(null);                // { blob, url }
  const [imgBusy, setImgBusy] = useState(false);
  const [imgMsg, setImgMsg] = useState("");
  const fileName = `spicy-shelf-${w.year}-wrapped.png`;
  useEffect(() => () => { if (img?.url) URL.revokeObjectURL(img.url); }, [img]);

  const makeImage = async () => {
    setImgBusy(true); setImgMsg("");
    try {
      const blob = await renderWrappedImage(w, C);
      if (!blob) throw new Error("no image");
      setImg({ blob, url: URL.createObjectURL(blob) });
    } catch { setImgMsg("Couldn’t make the picture on this device — the text version above still works."); }
    setImgBusy(false);
  };
  const canShareFile = () => { try { return !!navigator.canShare?.({ files: [new File([img.blob], fileName, { type: "image/png" })] }); } catch { return false; } };
  const shareImage = async () => {
    try { await navigator.share({ files: [new File([img.blob], fileName, { type: "image/png" })], title: `My ${w.year} in books`, text: `My ${w.year} in books on The Spicy Shelf` }); }
    catch (e) { if (e?.name !== "AbortError") setImgMsg("Sharing didn’t work here — use Save image instead."); }
  };
  const copyImage = async () => {
    try { await navigator.clipboard.write([new ClipboardItem({ "image/png": img.blob })]); setImgMsg("Image copied — paste it into Discord."); }
    catch { setImgMsg("This browser won’t copy images — use Save image instead."); }
    setTimeout(() => setImgMsg(""), 4000);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      // Clipboard blocked (older browser / insecure page): select the text so the person can copy it themselves
      ref.current?.focus(); ref.current?.select();
      setState("manual");
    }
    setTimeout(() => setState("idle"), 3500);
  };

  return (
    <section style={card} aria-label="Share your Wrapped in Discord">
      <div style={eyebrow}>Share it in the server</div>
      <p style={{ fontFamily: "var(--font-body)", fontSize: 16, color: C.muted, marginBottom: 12, lineHeight: 1.5 }}>
        A ready-made post for Discord. Edit anything you like, then copy it and paste it into the server.
      </p>
      <textarea ref={ref} value={text} onChange={e => setText(e.target.value)} rows={Math.min(16, text.split("\n").length + 1)} maxLength={2000}
        aria-label="Your Wrapped post" spellCheck={false}
        style={{ width: "100%", background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8, color: C.text, fontFamily: "var(--font-ui)", fontSize: 14, lineHeight: 1.55, padding: "12px 14px", resize: "vertical", boxSizing: "border-box" }} />
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 12, flexWrap: "wrap" }}>
        <button type="button" className="btn btn-primary" onClick={copy}>
          {state === "copied" ? <><Check size={15} aria-hidden="true" /> Copied!</> : <><Copy size={15} aria-hidden="true" /> Copy for Discord</>}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setText(buildWrappedPost(w, link))}>Reset</button>
        <span role="status" style={{ fontFamily: "var(--font-ui)", fontSize: 12.5, color: state === "manual" ? "#d09040" : C.dim }}>
          {state === "manual" ? "Selected — press Ctrl+C (or long-press → Copy)" : `${text.length} / 2000 characters`}
        </span>
      </div>

      <div style={{ marginTop: 22, paddingTop: 18, borderTop: `1px solid ${C.border}` }}>
        <div style={eyebrow}>Or share it as a picture</div>
        {!img ? (
          <button type="button" className="btn btn-ghost" onClick={makeImage} disabled={imgBusy}>
            <ImageIcon size={15} aria-hidden="true" /> {imgBusy ? "Drawing…" : "Make a picture"}
          </button>
        ) : (
          <>
            <img src={img.url} alt={`Your ${w.year} Wrapped card`} style={{ display: "block", width: "100%", maxWidth: 380, borderRadius: 12, border: `1px solid ${C.border}`, boxShadow: "0 10px 24px -8px #000c" }} />
            <div style={{ display: "flex", gap: 10, marginTop: 12, flexWrap: "wrap" }}>
              <a className="btn btn-primary" href={img.url} download={fileName} style={{ textDecoration: "none" }}><Download size={15} aria-hidden="true" /> Save image</a>
              {canShareFile() && <button type="button" className="btn btn-ghost" onClick={shareImage}><Share2 size={15} aria-hidden="true" /> Share…</button>}
              {typeof ClipboardItem !== "undefined" && navigator.clipboard?.write && <button type="button" className="btn btn-ghost" onClick={copyImage}><Copy size={15} aria-hidden="true" /> Copy image</button>}
              <button type="button" className="btn btn-ghost" onClick={makeImage} disabled={imgBusy}>{imgBusy ? "Drawing…" : "Redraw"}</button>
            </div>
          </>
        )}
        {imgMsg && <div role="status" style={{ fontFamily: "var(--font-ui)", fontSize: 12.5, color: C.muted, marginTop: 10 }}>{imgMsg}</div>}
      </div>
    </section>
  );
}
