import { useMemo, useState } from "react";
import { Activity, BookOpen, Clapperboard, Film, Headphones, Lightbulb, Menu, Plus, Search, Settings, Youtube, Languages, X } from "lucide-react";

type Story = { id: number; title: string; language: string; status: string; date: string };
const labels = {
  en: { dashboard:"Dashboard", ideas:"Story Ideas", stories:"Story Library", voice:"Voice Studio", videos:"Video Studio", publisher:"Publisher", analytics:"Analytics", settings:"Settings", welcome:"Turn original stories into videos.", sub:"Plan, write, produce and publish English and Urdu stories from one place.", create:"New story", search:"Search stories…", pipeline:"Production pipeline", quick:"Quick actions", recent:"Recent stories", empty:"No stories yet. Create your first story.", title:"Story title", language:"Language", cancel:"Cancel", save:"Create draft", draft:"Draft", preview:"Phase 1 preview · Local browser session" },
  ur: { dashboard:"ڈیش بورڈ", ideas:"کہانی کے خیالات", stories:"کہانیوں کی لائبریری", voice:"وائس اسٹوڈیو", videos:"ویڈیو اسٹوڈیو", publisher:"پبلشر", analytics:"تجزیات", settings:"ترتیبات", welcome:"اپنی کہانیوں کو ویڈیوز میں بدلیں۔", sub:"ایک جگہ سے اردو اور انگریزی کہانیاں لکھیں، تیار کریں اور شائع کریں۔", create:"نئی کہانی", search:"کہانیاں تلاش کریں…", pipeline:"پروڈکشن پائپ لائن", quick:"فوری اقدامات", recent:"حالیہ کہانیاں", empty:"ابھی کوئی کہانی نہیں۔ پہلی کہانی بنائیں۔", title:"کہانی کا عنوان", language:"زبان", cancel:"منسوخ", save:"ڈرافٹ بنائیں", draft:"ڈرافٹ", preview:"فیز ۱ پیش نظارہ · براؤزر سیشن" }
};
const nav = [
  ["dashboard", Activity], ["ideas", Lightbulb], ["stories", BookOpen], ["voice", Headphones],
  ["videos", Film], ["publisher", Youtube], ["analytics", Activity], ["settings", Settings]
] as const;
export default function App() {
  const [lang,setLang] = useState<"en"|"ur">("en");
  const [active,setActive] = useState("dashboard");
  const [stories,setStories] = useState<Story[]>([]);
  const [query,setQuery] = useState("");
  const [modal,setModal] = useState(false);
  const [title,setTitle] = useState("");
  const [storyLang,setStoryLang] = useState("English");
  const t = labels[lang];
  const filtered = useMemo(()=>stories.filter(s=>s.title.toLowerCase().includes(query.toLowerCase())),[stories,query]);
  const create = () => { if (!title.trim()) return; setStories([{id:Date.now(),title:title.trim(),language:storyLang,status:t.draft,date:new Date().toLocaleDateString()},...stories]); setTitle(""); setModal(false); setActive("stories"); };
  const current = nav.find(([key])=>key===active);
  const titleText = current ? t[current[0] as keyof typeof t] : t.dashboard;
  return <div className={lang==="ur"?"app rtl":"app"}>
    <aside className="sidebar">
      <div className="brand"><div className="brand-icon"><Clapperboard size={21}/></div><div><b>NOSHAABSTUDIO</b><small>STORIES AUTOMATION</small></div></div>
      <div className="workspace">CREATOR WORKSPACE</div>
      <nav>{nav.map(([key,Icon])=><button key={key} className={active===key?"nav-item active":"nav-item"} onClick={()=>setActive(key)}><Icon size={18}/><span>{t[key]}</span></button>)}</nav>
      <div className="side-bottom"><span className="online-dot"/> Local-first preview <small>Creator workspace</small></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><span className="muted">WORKSPACE</span><b> / {titleText}</b></div><div className="top-actions"><button className="lang-btn" onClick={()=>setLang(lang==="en"?"ur":"en")}><Languages size={16}/>{lang==="en"?"اردو":"English"}</button><div className="avatar">NS</div></div></header>
      <div className="content">
        {active==="dashboard" ? <>
          <section className="hero"><div className="hero-copy"><div className="eyebrow"><span className="spark"/> CREATOR WORKSPACE</div><h1>{t.welcome}</h1><p>{t.sub}</p><div className="hero-buttons"><button className="primary" onClick={()=>setModal(true)}><Plus size={17}/>{t.create}</button><button className="secondary" onClick={()=>setActive("publisher")}><Youtube size={17}/>Connect YouTube</button></div></div><div className="hero-art"><div className="glow"/><div className="art-tile"><Clapperboard size={38}/><small>ORIGINAL</small><b>STORY → VIDEO</b></div></div></section>
          <div className="preview"><span>PHASE 1 PREVIEW</span> Sample workspace · not connected to YouTube or database yet.</div>
          <section className="stats"><Stat icon={BookOpen} label="Stories" value={String(stories.length)} note="Created in this browser session"/><Stat icon={Activity} label="Drafts" value={String(stories.length)} note="Local preview only"/><Stat icon={Film} label="Ready to produce" value="0" note="Rendering engine not connected"/><Stat icon={Youtube} label="Published" value="0" note="YouTube not connected"/></section>
          <div className="section-heading"><div><h2>{t.pipeline}</h2><p>Your story-to-video workflow</p></div><span className="muted">5 STAGES</span></div>
          <section className="pipeline">{[["01","Story idea","Choose a theme and audience",Lightbulb],["02","Script","Build scenes and dialogue",BookOpen],["03","AI narration","Generate voice locally",Headphones],["04","Video render","Assemble visuals and captions",Film],["05","Publish","Review and schedule",Youtube]].map(([n,name,desc,Icon]:any)=><div className="stage" key={n}><div className="stage-top"><span className="stage-icon"><Icon size={18}/></span><small>{n}</small></div><b>{name}</b><p>{desc}</p><span className="planned">Planned</span></div>)}</section>
          <section className="bottom-grid"><div className="panel"><div className="panel-head"><div><h2>{t.quick}</h2><p>Start your production workflow</p></div></div><div className="quick-grid"><Quick icon={Lightbulb} title="Find a story idea" onClick={()=>setActive("ideas")}/><Quick icon={BookOpen} title="Write a script" onClick={()=>setModal(true)}/><Quick icon={Headphones} title="Create narration" onClick={()=>setActive("voice")}/><Quick icon={Film} title="Prepare a video" onClick={()=>setActive("videos")}/></div></div><div className="panel"><div className="panel-head"><div><h2>Getting started</h2><p>Next setup tasks</p></div></div><p className="task">01 <b>Create your first story</b></p><p className="task">02 <b>Connect the Neon database</b></p><p className="task">03 <b>Configure YouTube publishing</b></p></div></section>
        </> : active==="stories" ? <><div className="page-head"><div><div className="eyebrow">YOUR CONTENT</div><h1>{t.stories}</h1></div><button className="primary" onClick={()=>setModal(true)}><Plus size={17}/>{t.create}</button></div><div className="toolbar"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={t.search}/></div>{filtered.length? <div className="story-list">{filtered.map(s=><div className="story-row" key={s.id}><BookOpen/><div className="story-info"><b>{s.title}</b><small>{s.language} · {s.date}</small></div><span className="planned">{s.status}</span></div>)}</div>:<div className="empty"><BookOpen size={38}/><b>{t.empty}</b><button className="secondary" onClick={()=>setModal(true)}>{t.create}</button></div>}</> :
        <div className="module"><div className="eyebrow">NOSHAABSTUDIO MODULE</div><h1>{titleText}</h1><p>This Phase 1 section is scaffolded. Its working features will be delivered in the next development milestones.</p><div className="preview">FOUNDATION READY · INTEGRATION PENDING</div><p>Authentication, Neon persistence, voice generation, video rendering and YouTube publishing are not connected in this preview.</p></div>}
        <footer>NOSHAABSTUDIO · YOUTUBE STORIES WORKSPACE <span>v0.1.0 · PHASE 1</span></footer>
      </div>
    </main>
    {modal&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(false)}}><div className="modal"><div className="modal-head"><div><small>STORY LIBRARY</small><h2>{t.create}</h2></div><button className="icon-btn" onClick={()=>setModal(false)}><X/></button></div><label>{t.title}</label><input className="field" value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. The Lantern in the Rain"/><label>{t.language}</label><select className="field" value={storyLang} onChange={e=>setStoryLang(e.target.value)}><option>English</option><option>Urdu</option><option>English + Urdu</option></select><div className="modal-actions"><button className="secondary" onClick={()=>setModal(false)}>{t.cancel}</button><button className="primary" onClick={create} disabled={!title.trim()}><Plus size={16}/>{t.save}</button></div><small className="modal-note">Preview only: drafts are held in browser memory and are not yet saved to Neon.</small></div></div>}
  </div>;
}
function Stat({icon:Icon,label,value,note}:any){return <div className="stat-card"><div className="stat-top"><span>{label}</span><Icon size={18}/></div><strong>{value}</strong><small>{note}</small></div>}
function Quick({icon:Icon,title,onClick}:any){return <button className="quick" onClick={onClick}><span><Icon size={18}/></span><b>{title}</b><Plus size={15}/></button>}
