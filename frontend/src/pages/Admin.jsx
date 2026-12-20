import { useState, useEffect } from "react";
import { useTheme } from "../App";
import { api } from "../api";
import { Avatar } from "../components/ui";
import useIsMobile from "../hooks/useIsMobile";
import ConfirmDialog from "../components/ConfirmDialog";
import { ErrorState } from "../components/StateMessage";
import DuplicatesPanel from "../components/DuplicatesPanel";
import { CheckCircle2, AlertTriangle, XCircle } from "lucide-react";

// One-line result message with an icon and a colour that matches its type.
const STATUS_STYLE = { ok:["#60a080", CheckCircle2], warn:["#d09040", AlertTriangle], error:["#c05070", XCircle] };
function StatusLine({ status, dim }) {
  const [color, Icon] = STATUS_STYLE[status.type] || [dim, null];
  return (
    <div role={status.type === "error" ? "alert" : "status"} style={{ fontFamily:"var(--font-ui)", fontSize:12, color, display:"flex", alignItems:"flex-start", gap:6 }}>
      {Icon && <Icon size={14} aria-hidden="true" style={{ flexShrink:0, marginTop:1 }} />}<span>{status.text}</span>
    </div>
  );
}

export default function Admin() {
  const { C } = useTheme();
  const isMobile = useIsMobile();
  const [stats,   setStats]   = useState(null);
  const [members, setMembers] = useState([]);
  const [books,   setBooks]   = useState([]);
  const [noms,    setNoms]    = useState([]);
  const [tab,     setTab]     = useState("stats");

  const [botmBookId,        setBotmBookId]        = useState("");
  const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const [botmMonthIdx,      setBotmMonthIdx]       = useState(new Date().getMonth());
  const [botmYear,          setBotmYear]           = useState(new Date().getFullYear());
  const botmMonth = `${MONTH_NAMES[botmMonthIdx]} ${botmYear}`;   // always "October 2026" — what the server and digest expect
  const [botmStatus,        setBotmStatus]         = useState(null);   // { type: "info"|"ok"|"warn"|"error", text }
  const [announceToDiscord, setAnnounceToDiscord]  = useState(true);

  const [pollSelected,  setPollSelected]  = useState([]);
  const [pollDuration,  setPollDuration]  = useState(48);
  const [pollStatus,    setPollStatus]    = useState(null);

  const [botmDue, setBotmDue] = useState("");
  const [botmQuestions, setBotmQuestions] = useState("");
  const [confirmMember, setConfirmMember] = useState(null);   // member awaiting "remove?" confirmation
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(false);

  const loadAll = async () => {
    setLoading(true); setLoadError("");
    const results = await Promise.allSettled([api.getAdminStats(), api.getAdminMembers(), api.getBooks(), api.getNominations()]);
    const [s, m, b, n] = results;
    if (s.status === "fulfilled") setStats(s.value);
    if (m.status === "fulfilled") setMembers(m.value);
    if (b.status === "fulfilled") setBooks(b.value);
    if (n.status === "fulfilled") setNoms(n.value);
    const failed = results.find(r => r.status === "rejected");
    if (failed) setLoadError(failed.reason?.message || "Some admin data didn't load.");
    setLoading(false);
  };
  useEffect(() => { loadAll(); }, []);

  const toggleAdmin = async (id, current) => {
    await api.toggleAdmin(id, !current);
    setMembers(m => m.map(x => x.id===id ? {...x, is_admin:!current} : x));
  };

  const removeMember = async (id) => {
    try {
      await api.adminDeleteMember(id);
      setMembers(m => m.filter(x => x.id!==id));
    } catch (e) { setLoadError(e.message || "Couldn't remove that member."); }
    setConfirmMember(null);
  };

  const announceBotm = async () => {
    if (!botmBookId) { setBotmStatus({ type:"warn", text:"Please select a book." }); return; }
    try {
      setBotmStatus({ type:"info", text: announceToDiscord ? "Announcing…" : "Saving…" });
      const r = await api.setBookOfTheMonth(botmBookId, botmMonth.trim(), announceToDiscord, { due_date: botmDue || null, questions: botmQuestions });
      if (!announceToDiscord)    setBotmStatus({ type:"ok", text:"Saved." });
      else if (!r?.announced)    setBotmStatus({ type:"warn", text:"Saved, but the Discord announcement failed" + (r?.warning ? ": " + r.warning : "") + ". Nothing was posted." });
      else if (!r?.thread)       setBotmStatus({ type:"warn", text:"Announced in Discord, but the discussion thread couldn't be created." });
      else                       setBotmStatus({ type:"ok", text:"Announced and thread created in Discord." });
      setBotmBookId(""); setBotmDue(""); setBotmQuestions("");
      api.getBooks().then(setBooks);
    } catch (e) { setBotmStatus({ type:"error", text:"Error: " + e.message }); }
  };

  const postPoll = async () => {
    if (pollSelected.length < 2) { setPollStatus({ type:"warn", text:"Select at least 2 books." }); return; }
    try {
      setPollStatus({ type:"info", text:"Posting poll…" });
      await api.postTbrPoll(pollSelected, pollDuration);
      setPollStatus({ type:"ok", text:"Poll posted to Discord." });
      setPollSelected([]);
    } catch (e) { setPollStatus({ type:"error", text:"Error: " + e.message }); }
  };

  const togglePollBook = (id) => {
    setPollSelected(prev =>
      prev.includes(id) ? prev.filter(x=>x!==id) : prev.length < 10 ? [...prev, id] : prev
    );
  };

  const removeNom = async (id) => {
    const updated = await api.deleteNomination(id);
    setNoms(updated);
  };

  const tabStyle = (t) => ({
    fontFamily:"var(--font-ui)", fontSize:12, padding:"8px 14px 10px", cursor:"pointer", border:"none", flexShrink:0,
    background:tab===t ? C.accent2+"22" : "transparent",
    color:tab===t ? C.accent2 : C.dim,
    borderBottom: tab===t ? `2px solid ${C.accent2}` : "2px solid transparent",
    borderRadius:0,
    whiteSpace:"nowrap",
  });

  const Stat = ({ label, value, color }) => (
    <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:6, padding:"20px 24px", textAlign:"center", overflow:"hidden" }}>
      <div style={{ fontFamily:"'Playfair Display',serif", fontSize: String(value).length > 10 ? 18 : 36, fontWeight:900, color:color||C.accent, wordBreak:"break-word" }}>{value ?? "—"}</div>
      <div style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer, marginTop:4 }}>{label}</div>
    </div>
  );

  return (
    <main id="main" style={{ maxWidth:900, margin:"0 auto", padding: isMobile ? "16px 12px" : "32px 24px" }}>
      {loadError && <ErrorState message={loadError} onRetry={loadAll} retrying={loading} />}
      {confirmMember && (
        <ConfirmDialog title="Remove this member?" danger confirmLabel="Remove member"
          message={`${confirmMember.display_name || confirmMember.username} — all their reviews and reading progress will be deleted. This can't be undone.`}
          onCancel={() => setConfirmMember(null)} onConfirm={() => removeMember(confirmMember.id)} />
      )}
      <div style={{ fontFamily:"'Playfair Display',serif", fontSize: isMobile ? 22 : 26, fontWeight:900, color:C.accent, fontStyle:"italic", marginBottom: isMobile ? 16 : 24 }}>Admin Dashboard</div>

      <div style={{ display:"flex", gap:4, marginBottom: isMobile ? 16 : 24, borderBottom:`1px solid ${C.border}`, paddingBottom:0, overflowX: isMobile ? "auto" : "visible", flexWrap: isMobile ? "nowrap" : "wrap", scrollbarWidth:"none", WebkitOverflowScrolling:"touch" }}>
        <button style={tabStyle("stats")}    onClick={()=>setTab("stats")}>Stats</button>
        <button style={tabStyle("members")}  onClick={()=>setTab("members")}>{isMobile ? `Members` : `Members (${members.length})`}</button>
        <button style={tabStyle("activity")} onClick={()=>setTab("activity")}>Activity</button>
        <button style={tabStyle("botm")}     onClick={()=>setTab("botm")}>{isMobile ? "BOTM" : "Book of the Month"}</button>
        <button style={tabStyle("noms")}     onClick={()=>setTab("noms")}>{isMobile ? `Noms` : `Nominations (${noms.length})`}</button>
        <button style={tabStyle("dupes")}    onClick={()=>setTab("dupes")}>Duplicates</button>
      </div>

      {/* ── STATS ── */}
      {tab==="stats" && stats && (
        <div style={{ display:"flex", flexDirection:"column", gap:20 }}>
          <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(auto-fill,minmax(150px,1fr))", gap:12 }}>
            <Stat label="Total Books"   value={stats.total_books} />
            <Stat label="Total Reviews" value={stats.total_reviews} color={C.accent2} />
            <Stat label="Members"       value={stats.total_members} color="#60a080" />
            <Stat label="Avg Rating"    value={stats.avg_rating?`${stats.avg_rating}★`:"—"} color="#c07040" />
            <Stat label="Pages Read"    value={stats.total_pages?.toLocaleString()||"—"} color="#9060d0" />
            {stats.top_rated && (
              <Stat label="Top Rated" value={`${stats.top_rated.avg}★ — ${stats.top_rated.title.length > 20 ? stats.top_rated.title.slice(0, 20) + "…" : stats.top_rated.title}`} color="#ffd700" />
            )}
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:16 }}>
            <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:6, padding:"18px 20px" }}>
              <div style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer, letterSpacing:1, marginBottom:14 }}>TOP RATED BOOKS</div>
              <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
                {stats.top_books.map((b,i) => (
                  <div key={i} style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                    <div>
                      <div style={{ fontFamily:"'Playfair Display',serif", fontSize:14, color:C.text }}>{b.title}</div>
                      <div style={{ fontFamily:"'EB Garamond',serif", fontSize:12, color:C.muted, fontStyle:"italic" }}>{b.author}</div>
                    </div>
                    <div style={{ fontFamily:"var(--font-ui)", fontSize:13, color:C.accent, textAlign:"right" }}>
                      {b.avg}★<br/><span style={{ fontSize:10, color:C.dimmer }}>{b.reviews} reviews</span>
                    </div>
                  </div>
                ))}
                {stats.top_books.length===0 && <div style={{ color:C.dimmer, fontStyle:"italic", fontSize:14 }}>No reviews yet</div>}
              </div>
            </div>
            <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:6, padding:"18px 20px" }}>
              <div style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer, letterSpacing:1, marginBottom:14 }}>GENRE BREAKDOWN</div>
              <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                {stats.genre_counts.slice(0,8).map(g => {
                  const pct   = stats.total_books ? Math.round((g.count/stats.total_books)*100) : 0;
                  const color = {"Dark Romance":"#c06090","Smut":"#d060a0","Romantasy":"#a060d0"}[g.genre]||"#7a54c8";
                  return (
                    <div key={g.genre}>
                      <div style={{ display:"flex", justifyContent:"space-between", marginBottom:2 }}>
                        <span style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.muted }}>{g.genre}</span>
                        <span style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer }}>{g.count}</span>
                      </div>
                      <div style={{ height:4, background:C.vdark, borderRadius:2 }}>
                        <div style={{ height:"100%", width:`${pct}%`, background:color, borderRadius:2 }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MEMBERS ── */}
      {tab==="members" && (
        <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
          {members.map(m => (
            <div key={m.id} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:6, padding: isMobile ? "12px" : "14px 18px", display:"flex", flexDirection: isMobile ? "column" : "row", alignItems: isMobile ? "stretch" : "center", gap: isMobile ? 10 : 14 }}>
              <div style={{ flex:1, minWidth:0, display:"flex", gap:12, alignItems:"center" }}>
                <Avatar name={m.display_name||m.username} size={36} />
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontFamily:"'Playfair Display',serif", fontSize:15, color:C.text, display:"flex", alignItems:"center", gap:8 }}>
                    {m.display_name||m.username}
                    {m.is_admin && <span style={{ fontFamily:"var(--font-ui)", fontSize:10, color:C.accent, background:C.accent+"22", padding:"1px 6px", borderRadius:10 }}>✦ admin</span>}
                  </div>
                  <div style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer }}>@{m.username} · {m.reviews} reviews · joined {new Date(m.joined_at).toLocaleDateString()}</div>
                </div>
              </div>
              <div style={{ display:"flex", gap:8, alignItems:"center" }}>
                <button onClick={()=>toggleAdmin(m.id,m.is_admin)} style={{ background:"transparent", border:`1px solid ${C.border}`, borderRadius:4, color:C.dim, fontFamily:"var(--font-ui)", fontSize:11, padding: isMobile ? "8px 0" : "4px 10px", cursor:"pointer", flex: isMobile ? 1 : "none" }}>
                  {m.is_admin?"Revoke admin":"Make admin"}
                </button>
                <button onClick={()=>setConfirmMember(m)} style={{ background:"transparent", border:"1px solid #5a1a30", borderRadius:4, color:"#c05070", fontFamily:"var(--font-ui)", fontSize:11, padding: isMobile ? "8px 0" : "4px 10px", cursor:"pointer", flex: isMobile ? 1 : "none" }}>
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── ACTIVITY ── */}
      {tab==="activity" && stats && (
        <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
          <div style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer, letterSpacing:1, marginBottom:8 }}>RECENT REVIEWS</div>
          {stats.recent_activity.map((a,i) => (
            <div key={i} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:6, padding:"12px 16px", display:"flex", justifyContent:"space-between" }}>
              <div>
                <span style={{ fontFamily:"var(--font-ui)", fontSize:12, color:C.accent }}>{a.member}</span>
                <span style={{ fontFamily:"'EB Garamond',serif", fontSize:14, color:C.muted }}> reviewed </span>
                <span style={{ fontFamily:"'Playfair Display',serif", fontSize:14, color:C.text }}>{a.book}</span>
              </div>
              <span style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer }}>{new Date(a.ts).toLocaleDateString()}</span>
            </div>
          ))}
        </div>
      )}

      {/* ── BOTM ── */}
      {tab==="botm" && (
        <div style={{ display:"flex", flexDirection:"column", gap:20 }}>
          <div style={{ background:C.card, border:`1px solid #d4af3755`, borderRadius:6, padding: isMobile ? "16px" : "24px 28px" }}>
            <div style={{ fontFamily:"var(--font-ui)", fontSize:11, color:"#d4af37", letterSpacing:1, marginBottom:18 }}>SET BOOK OF THE MONTH</div>
            <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
              <div>
                <label style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer, display:"block", marginBottom:6 }}>MONTH</label>
                <div style={{ display:"flex", gap:8 }}>
                  <select value={botmMonthIdx} onChange={e=>setBotmMonthIdx(Number(e.target.value))}
                    style={{ background:C.bg, border:`1px solid ${C.border}`, borderRadius:4, color:C.text, fontFamily:"var(--font-ui)", fontSize:13, padding:"9px 12px", flex:2, boxSizing:"border-box" }}>
                    {MONTH_NAMES.map((m,i)=><option key={m} value={i}>{m}</option>)}
                  </select>
                  <select value={botmYear} onChange={e=>setBotmYear(Number(e.target.value))}
                    style={{ background:C.bg, border:`1px solid ${C.border}`, borderRadius:4, color:C.text, fontFamily:"var(--font-ui)", fontSize:13, padding:"9px 12px", flex:1, boxSizing:"border-box" }}>
                    {Array.from({length:5},(_,i)=>new Date().getFullYear()-3+i).map(y=><option key={y} value={y}>{y}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer, display:"block", marginBottom:6 }}>SELECT BOOK</label>
                <select value={botmBookId} onChange={e=>setBotmBookId(e.target.value)}
                  style={{ background:C.bg, border:`1px solid ${C.border}`, borderRadius:4, color:C.text, fontFamily:"var(--font-ui)", fontSize:13, padding:"9px 12px", width:"100%", boxSizing:"border-box" }}>
                  <option value="">— Choose a book —</option>
                  {books.map(b=><option key={b.id} value={b.id}>{b.title}{b.author?` — ${b.author}`:""}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="botm-due" style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer, display:"block", marginBottom:6 }}>FINISH BY (optional — shows a countdown on the library page)</label>
                <input id="botm-due" type="date" value={botmDue} onChange={e=>setBotmDue(e.target.value)}
                  style={{ background:C.bg, border:`1px solid ${C.border}`, borderRadius:4, color:C.text, fontFamily:"var(--font-ui)", fontSize:13, padding:"9px 12px", colorScheme:"dark" }} />
              </div>
              <div>
                <label htmlFor="botm-questions" style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer, display:"block", marginBottom:6 }}>DISCUSSION QUESTIONS (optional — one per line; shown on the site and posted in the thread)</label>
                <textarea id="botm-questions" value={botmQuestions} onChange={e=>setBotmQuestions(e.target.value)} rows={4} maxLength={3000}
                  placeholder={"Who was your favourite character?\nDid the ending work for you?"}
                  style={{ background:C.bg, border:`1px solid ${C.border}`, borderRadius:4, color:C.text, fontFamily:"'EB Garamond',serif", fontSize:15, padding:"9px 12px", width:"100%", boxSizing:"border-box", resize:"vertical" }} />
              </div>
              {botmBookId && botmMonth && (() => {
                const b = books.find(x=>x.id===botmBookId);
                return b ? (
                  <div style={{ background:C.bg, border:`1px solid #d4af3744`, borderRadius:4, padding:"12px 16px" }}>
                    <div style={{ fontFamily:"var(--font-ui)", fontSize:10, color:"#d4af37", marginBottom:6 }}>
                      {announceToDiscord ? "THREAD WILL BE CREATED:" : "WILL BE SAVED AS BOTM:"}
                    </div>
                    <div style={{ fontFamily:"var(--font-ui)", fontSize:12, color:C.text }}>📔 {botmMonth} 📖 {b.title}</div>
                  </div>
                ) : null;
              })()}
              <label style={{ display:"flex", alignItems:"center", gap:8, cursor:"pointer" }}>
                <input type="checkbox" checked={announceToDiscord} onChange={e=>setAnnounceToDiscord(e.target.checked)}
                  style={{ width:14, height:14, accentColor:"#d4af37", cursor:"pointer" }} />
                <span style={{ fontFamily:"var(--font-ui)", fontSize:12, color:C.dimmer }}>Post announcement to Discord</span>
              </label>
              <button onClick={announceBotm}
                style={{ background:"linear-gradient(90deg,#b8860b,#d4af37)", border:"none", borderRadius:4, color:"#1a1000", fontFamily:"var(--font-ui)", fontSize:13, fontWeight:700, padding:"12px 24px", cursor:"pointer", letterSpacing:1 }}>
                {announceToDiscord ? "ANNOUNCE & CREATE THREAD" : "SAVE BOOK OF THE MONTH"}
              </button>
              {botmStatus && <StatusLine status={botmStatus} dim={C.dimmer} />}
            </div>
          </div>
          <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:6, padding:"18px 20px" }}>
            <div style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer, letterSpacing:1, marginBottom:14 }}>PREVIOUS BOOKS OF THE MONTH</div>
            <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
              {books.filter(b=>b.botm_month).length===0 && <div style={{ color:C.dimmer, fontStyle:"italic", fontSize:14 }}>None set yet</div>}
              {books.filter(b=>b.botm_month).sort((a,b)=>{ const p=s=>{ const [m,y]=s.split(" "); return new Date(`${y}-${["January","February","March","April","May","June","July","August","September","October","November","December"].indexOf(m)+1}-01`); }; return p(b.botm_month)-p(a.botm_month); }).map(b=>(
                <div key={b.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                  <div style={{ fontFamily:"'Playfair Display',serif", fontSize:14, color:C.text }}>{b.title}</div>
                  <div style={{ fontFamily:"var(--font-ui)", fontSize:11, color:"#d4af37" }}>{b.botm_month}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── NOMINATIONS ── */}
      {tab==="dupes" && <DuplicatesPanel onMerged={loadAll} />}

      {tab==="noms" && (
        <div style={{ display:"flex", flexDirection:"column", gap:20 }}>
          <div style={{ background:C.card, border:`1px solid ${C.accent2}44`, borderRadius:6, padding: isMobile ? "16px" : "24px 28px" }}>
            <div style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.accent2, letterSpacing:1, marginBottom:6 }}>POST TBR POLL TO DISCORD</div>
            <div style={{ fontFamily:"'EB Garamond',serif", fontSize:14, color:C.dimmer, fontStyle:"italic", marginBottom:16 }}>
              Select books below to include in a Discord poll — members vote for what to read next.
            </div>
            <div style={{ display:"flex", gap:10, alignItems:"center", marginBottom:14, flexWrap:"wrap" }}>
              <label style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer }}>POLL DURATION</label>
              <select value={pollDuration} onChange={e=>setPollDuration(Number(e.target.value))}
                style={{ background:C.bg, border:`1px solid ${C.border}`, borderRadius:3, color:C.text, fontFamily:"var(--font-ui)", fontSize:12, padding:"5px 10px", outline:"none" }}>
                <option value={24}>24 hours</option>
                <option value={48}>48 hours</option>
                <option value={72}>72 hours</option>
              </select>
              <span style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer }}>{pollSelected.length}/10 selected</span>
            </div>
            <div style={{ display:"flex", flexDirection:"column", gap:8, marginBottom:16 }}>
              {noms.length===0 && <div style={{ color:C.dimmer, fontStyle:"italic", fontSize:14 }}>No nominations yet</div>}
              {noms.map(n => (
                <div key={n.id} onClick={()=>togglePollBook(n.book_id)}
                  style={{ display:"flex", gap:12, alignItems:"center", padding:"10px 14px", borderRadius:4, border:`1px solid ${pollSelected.includes(n.book_id)?C.accent2:C.border}`, background:pollSelected.includes(n.book_id)?C.accent2+"22":"transparent", cursor:"pointer", transition:"all 0.15s" }}>
                  <div style={{ width:16, height:16, borderRadius:3, border:`2px solid ${pollSelected.includes(n.book_id)?C.accent2:C.border}`, background:pollSelected.includes(n.book_id)?C.accent2:"transparent", flexShrink:0 }} />
                  <div style={{ flex:1 }}>
                    <div style={{ fontFamily:"'Playfair Display',serif", fontSize:14, color:C.text }}>{n.title}</div>
                    {n.author && <div style={{ fontFamily:"'EB Garamond',serif", fontSize:12, color:C.muted, fontStyle:"italic" }}>by {n.author}</div>}
                  </div>
                  <div style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.accent2 }}>▲ {n.vote_count}</div>
                </div>
              ))}
            </div>
            <button onClick={postPoll}
              style={{ background:`linear-gradient(135deg,${C.accent},${C.accent2})`, border:"none", borderRadius:4, color:C.bg, fontFamily:"var(--font-ui)", fontSize:13, fontWeight:700, padding:"10px 20px", cursor:"pointer" }}>
              Post Poll to Discord
            </button>
            {pollStatus && <div style={{ marginTop:10 }}><StatusLine status={pollStatus} dim={C.dimmer} /></div>}
          </div>

          <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:6, padding:"18px 20px" }}>
            <div style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer, letterSpacing:1, marginBottom:14 }}>ALL NOMINATIONS</div>
            {noms.length===0 && <div style={{ color:C.dimmer, fontStyle:"italic", fontSize:14 }}>No nominations yet</div>}
            <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
              {noms.map(n => (
                <div key={n.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                  <div>
                    <div style={{ fontFamily:"'Playfair Display',serif", fontSize:14, color:C.text }}>{n.title}</div>
                    <div style={{ fontFamily:"var(--font-ui)", fontSize:11, color:C.dimmer }}>by {n.nominated_by_name} · ▲ {n.vote_count} votes</div>
                  </div>
                  <button onClick={()=>removeNom(n.id)} style={{ background:"transparent", border:"1px solid #5a1a30", borderRadius:3, color:"#c05070", fontFamily:"var(--font-ui)", fontSize:11, padding:"3px 8px", cursor:"pointer" }}>
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
