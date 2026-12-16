import { useEffect, useMemo, useState } from "react";
import { Activity, BookOpen, Clapperboard, Film, Headphones, Lightbulb, Plus, Search, Settings, Youtube, Languages, X, Pencil, Trash2, Save } from "lucide-react";

type Story = { id: number; title: string; language: string; status: string; date: string; script: string; updatedAt: number };
const STORAGE_KEY = "noshaabstudio.stories.v1";
const labels = {
  en: { dashboard:"Dashboard", ideas:"Story Ideas", stories:"Story Library", voice:"Voice Studio", videos:"Video Studio", publisher:"Publisher", analytics:"Analytics", settings:"Settings", welcome:"Turn original stories into videos.", sub:"Plan, write, produce and publish English and Urdu stories from one place.", create:"New story", search:"Search stories…", pipeline:"Production pipeline", quick:"Quick actions", recent:"Recent stories", empty:"No stories yet. Create your first story.", title:"Story title", language:"Language", cancel:"Cancel", save:"Save draft", draft:"Draft", preview:"Phase 1 preview · Local browser storage" },
  ur: { dashboard:"ڈیش بورڈ", ideas:"کہانی کے خیالات", stories:"کہانیوں کی لائبریری", voice:"وائس اسٹوڈیو", videos:"ویڈیو اسٹوڈیو", publisher:"پبلشر", analytics:"تجزیات", settings:"ترتیبات", welcome:"اپنی کہانیوں کو ویڈیوز میں بدلیں۔", sub:"ایک جگہ سے اردو اور انگریزی کہانیاں لکھیں، تیار کریں اور شائع کریں۔", create:"نئی کہانی", search:"کہانیاں تلاش کریں…", pipeline:"پروڈکشن پائپ لائن", quick:"فوری اقدامات", recent:"حالیہ کہانیاں", empty:"ابھی کوئی کہانی نہیں۔ پہلی کہانی بنائیں۔", title:"کہانی کا عنوان", language:"زبان", cancel:"منسوخ", save:"ڈرافٹ محفوظ کریں", draft:"ڈرافٹ", preview:"فیز ۱ پیش نظارہ · مقامی براؤزر اسٹوریج" }
};
const nav = [
  ["dashboard", Activity], ["ideas", Lightbulb], ["stories", BookOpen], ["voice", Headphones],
  ["videos", Film], ["publisher", Youtube], ["analytics", Activity], ["settings", Settings]
] as const;
function loadStories(): Story[] {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (!value) return [];
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item): item is Story =>
      !!item && typeof item.id === "number" && typeof item.title === "string" &&
      typeof item.language === "string" && typeof item.script === "string"
    ) : [];
  } catch { return []; }
}
export default function App() {
  const [lang,setLang] = useState<"en"|"ur">("en");
  const [active,setActive] = useState("dashboard");
  const [stories,setStories] = useState<Story[]>(loadStories);
  const [query,setQuery] = useState("");
  const [modal,setModal] = useState(false);
  const [title,setTitle] = useState("");
  const [script,setScript] = useState("");
  const [storyLang,setStoryLang] = useState("English");
  const [editingId,setEditingId] = useState<number|null>(null);
  const t = labels[lang];
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(stories)); }
    catch { /* Browser storage may be disabled or full; the current session remains usable. */ }
  }, [stories]);
  const filtered = useMemo(()=>stories.filter(s=>(s.title+" "+s.script).toLowerCase().includes(query.toLowerCase())),[stories,query]);
  const openNew = () => { setEditingId(null); setTitle(""); setScript(""); setStoryLang("English"); setModal(true); };
  const openEdit = (story: Story) => { setEditingId(story.id); setTitle(story.title); setScript(story.script); setStoryLang(story.language); setModal(true); };
  const saveStory = () => {
    if (!title.trim()) return;
    const now = Date.now();
    if (editingId !== null) {
      setStories(current => current.map(s => s.id === editingId ? {...s,title:title.trim(),script,language:storyLang,updatedAt:now} : s));
    } else {
      setStories(current => [{id:now,title:title.trim(),script,language:storyLang,status:"Draft",date:new Date().toLocaleDateString(),updatedAt:now},...current]);
    }
    setTitle(""); setScript(""); setEditingId(null); setModal(false); setActive("stories");
  };
  const deleteStory = (id:number) => setStories(current=>current.filter(s=>s.id!==id));
  const current = nav.find(([key])=>key===active);
  const titleText = current ? t[current[0] as keyof typeof t] : t.dashboard;
  return <div className={lang==="ur"?"app rtl":"app"}>
    <aside className="sidebar">
      <div className="brand"><div className="brand-icon"><Clapperboard size={21}/></div><div><b>NOSHAABSTUDIO</b><small>STORIES AUTOMATION</small></div></div>
      <div className="workspace">CREATOR WORKSPACE</div>
      <nav>{nav.map(([key,Icon])=><button key={key} className={active===key?"nav-item active":"nav-item"} onClick={()=>setActive(key)}><Icon size={18}/><span>{t[key]}</span></button>)}</nav>
      <div className="side-bottom"><span className="online-dot"/> Local-first workspace <small>Drafts saved on this device</small></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><span className="muted">WORKSPACE</span><b> / {titleText}</b></div><div className="top-actions"><button className="lang-btn" onClick={()=>setLang(lang==="en"?"ur":"en")}><Languages size={16}/>{lang==="en"?"اردو":"English"}</button><div className="avatar">NS</div></div></header>
      <div className="content">
        {active==="dashboard" ? <>
          <section className="hero"><div className="hero-copy"><div className="eyebrow"><span className="spark"/> CREATOR WORKSPACE</div><h1>{t.welcome}</h1><p>{t.sub}</p><div className="hero-buttons"><button className="primary" onClick={openNew}><Plus size={17}/>{t.create}</button><button className="secondary" onClick={()=>setActive("publisher")}><Youtube size={17}/>Connect YouTube</button></div></div><div className="hero-art"><div className="glow"/><div className="art-tile"><Clapperboard size={38}/><small>ORIGINAL</small><b>STORY → VIDEO</b></div></div></section>
          <div className="preview"><span>LOCAL DRAFTS ENABLED</span> Stories are saved in this browser. Neon sync and YouTube are not connected yet.</div>
          <section className="stats"><Stat icon={BookOpen} label="Stories" value={String(stories.length)} note="Saved on this device"/><Stat icon={Activity} label="Drafts" value={String(stories.filter(s=>s.status==="Draft").length)} note="Ready for script development"/><Stat icon={Film} label="Ready to produce" value="0" note="Rendering engine not connected"/><Stat icon={Youtube} label="Published" value="0" note="YouTube not connected"/></section>
          <div className="section-heading"><div><h2>{t.pipeline}</h2><p>Your story-to-video workflow</p></div><span className="muted">5 STAGES</span></div>
          <section className="pipeline">{[["01","Story idea","Choose a theme and audience",Lightbulb],["02","Script","Build scenes and dialogue",BookOpen],["03","AI narration","Generate voice locally",Headphones],["04","Video render","Assemble visuals and captions",Film],["05","Publish","Review and schedule",Youtube]].map(([n,name,desc,Icon]:any)=><div className="stage" key={n}><div className="stage-top"><span className="stage-icon"><Icon size={18}/></span><small>{n}</small></div><b>{name}</b><p>{desc}</p><span className="planned">Planned</span></div>)}</section>
          <section className="bottom-grid"><div className="panel"><div className="panel-head"><div><h2>{t.quick}</h2><p>Start your production workflow</p></div></div><div className="quick-grid"><Quick icon={Lightbulb} title="Find a story idea" onClick={()=>setActive("ideas")}/><Quick icon={BookOpen} title="Write a script" onClick={openNew}/><Quick icon={Headphones} title="Create narration" onClick={()=>setActive("voice")}/><Quick icon={Film} title="Prepare a video" onClick={()=>setActive("videos")}/></div></div><div className="panel"><div className="panel-head"><div><h2>Getting started</h2><p>Next setup tasks</p></div></div><p className="task">01 <b>Create and save a story draft</b></p><p className="task">02 <b>Connect the Neon database</b></p><p className="task">03 <b>Configure YouTube publishing</b></p></div></section>
        </> : active==="stories" ? <><div className="page-head"><div><div className="eyebrow">YOUR CONTENT</div><h1>{t.stories}</h1></div><button className="primary" onClick={openNew}><Plus size={17}/>{t.create}</button></div><div className="toolbar"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={t.search}/></div>{filtered.length? <div className="story-list">{filtered.map(s=><div className="story-row" key={s.id}><BookOpen/><div className="story-info"><b>{s.title}</b><small>{s.language} · {s.date} · {s.script.trim()?s.script.trim().split(/\s+/).length+" words":"No script yet"}</small>{s.script.trim()&&<p className="story-excerpt">{s.script.slice(0,180)}{s.script.length>180?"…":""}</p>}</div><span className="planned">{s.status}</span><button className="story-action" title="Edit story" onClick={()=>openEdit(s)}><Pencil size={15}/></button><button className="story-action danger" title="Delete story" onClick={()=>deleteStory(s.id)}><Trash2 size={15}/></button></div>)}</div>:<div className="empty"><BookOpen size={38}/><b>{t.empty}</b><button className="secondary" onClick={openNew}>{t.create}</button></div>}</> :
        <div className="module"><div className="eyebrow">NOSHAABSTUDIO MODULE</div><h1>{titleText}</h1><p>This section is scaffolded for a later milestone. Story drafts and scripts can now be created, edited, searched and saved locally.</p><div className="preview">STORY LIBRARY WORKING · EXTERNAL INTEGRATIONS PENDING</div><p>Authentication, Neon cloud sync, AI voice generation, Seedance video production and YouTube publishing are not connected in this preview.</p></div>}
        <footer>NOSHAABSTUDIO · YOUTUBE STORIES WORKSPACE <span>v0.2.0 · LOCAL STORY LIBRARY</span></footer>
      </div>
    </main>
    {modal&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(false)}}><div className="modal story-modal"><div className="modal-head"><div><small>STORY LIBRARY</small><h2>{editingId===null?t.create:"Edit story"}</h2></div><button className="icon-btn" onClick={()=>setModal(false)}><X/></button></div><label>{t.title}</label><input className="field" value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. The Lantern in the Rain" maxLength={160}/><label>{t.language}</label><select className="field" value={storyLang} onChange={e=>setStoryLang(e.target.value)}><option>English</option><option>Urdu</option><option>English + Urdu</option></select><label>Story script / notes</label><textarea className="field script-field" value={script} onChange={e=>setScript(e.target.value)} placeholder="Write your story, scene outline, narration or notes here…"/><div className="modal-actions"><button className="secondary" onClick={()=>setModal(false)}>{t.cancel}</button><button className="primary" onClick={saveStory} disabled={!title.trim()}><Save size={16}/>{t.save}</button></div><small className="modal-note">Saved in this browser using local storage. It is not yet synced to Neon or another device.</small></div></div>}
  </div>;
}
function Stat({icon:Icon,label,value,note}:any){return <div className="stat-card"><div className="stat-top"><span>{label}</span><Icon size={18}/></div><strong>{value}</strong><small>{note}</small></div>}
function Quick({icon:Icon,title,onClick}:any){return <button className="quick" onClick={onClick}><span><Icon size={18}/></span><b>{title}</b><Plus size={15}/></button>}
