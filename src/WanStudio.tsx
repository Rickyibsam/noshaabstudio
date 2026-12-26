import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, AudioLines, Film, ImagePlus, Mic2, RefreshCw, Scissors, Sparkles, Video, WandSparkles } from "lucide-react";
import ShortsEditor from "./ShortsEditor";
import { createStory, createProductionJob, getProductionJobs, type ProductionJob } from "./storyApi";

type Mode = "text" | "image";
type Panel = "create" | "voice" | "edit" | "queue";

async function compressImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Please select a JPG, PNG or WebP image.");
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 768 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser could not prepare this image.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("Image compression failed.")), "image/jpeg", 0.72));
  if (blob.size > 300_000) throw new Error("Image is still too large after compression. Please choose a smaller image.");
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read the selected image."));
    reader.readAsDataURL(blob);
  });
}

export default function WanStudio({ initialPanel = "create" }: { initialPanel?: Panel }) {
  const [panel, setPanel] = useState<Panel>(initialPanel);
  const [mode, setMode] = useState<Mode>("text");
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [language, setLanguage] = useState("English");
  const [format, setFormat] = useState<"shorts" | "long_video">("shorts");
  const [imageData, setImageData] = useState("");
  const [imageName, setImageName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [jobs, setJobs] = useState<ProductionJob[]>([]);
  const [loading, setLoading] = useState(false);
  const [voiceText, setVoiceText] = useState("");
  const [voiceTitle, setVoiceTitle] = useState("");
  const fileRef = useRef<HTMLInputElement|null>(null);

  useEffect(() => { setPanel(initialPanel); }, [initialPanel]);

  const refresh = async () => {
    setLoading(true);
    try { setJobs(await getProductionJobs()); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load production queue."); }
    finally { setLoading(false); }
  };
  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => { void getProductionJobs().then(setJobs).catch(() => undefined); }, 10000);
    return () => window.clearInterval(timer);
  }, []);

  const activeJobs = useMemo(() => jobs.filter(j => j.status === "queued" || j.status === "running").length, [jobs]);
  const chooseImage = async (file?: File) => {
    if (!file) return;
    setError(""); setNotice("");
    try {
      const encoded = await compressImage(file);
      setImageData(encoded); setImageName(file.name);
      setNotice("Reference image prepared. It will be sent securely with this story job.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not prepare image."); }
  };

  const createVideo = async () => {
    if (!title.trim() || !prompt.trim() || (mode === "image" && !imageData)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const payload = JSON.stringify({ noshaab_payload_version: 1, text: prompt.trim(), image_data: mode === "image" ? imageData : null, generation_mode: mode });
      const story = await createStory({ title: title.trim(), language, script: payload });
      if (!story?.id) throw new Error("Could not save the production brief.");
      const job = await createProductionJob(String(story.id), format);
      setNotice("Wan 2.2 job added to the secure queue. Keep the Kaggle GPU notebook running.");
      setJobs(current => [job, ...current.filter(item => item.id !== job.id)]);
      setTitle(""); setPrompt(""); setImageData(""); setImageName("");
      setPanel("queue");
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not create the video job."); }
    finally { setBusy(false); }
  };

  const createVoice = async () => {
    if (!voiceTitle.trim() || !voiceText.trim()) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const story = await createStory({ title: voiceTitle.trim(), language, script: voiceText.trim() });
      if (!story?.id) throw new Error("Could not save the narration script.");
      const job = await createProductionJob(String(story.id), "voice");
      setNotice("Voice job queued. The Kaggle worker will create narration audio.");
      setJobs(current => [job, ...current.filter(item => item.id !== job.id)]);
      setPanel("queue");
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not queue voice generation."); }
    finally { setBusy(false); }
  };

  const statusColor = (status: string) => status === "completed" ? "#16845b" : status === "failed" ? "#c34e4e" : status === "running" ? "#356bd6" : "#8a8f98";
  return <div className="wan-studio">
    <div className="page-head">
      <div><div className="eyebrow">OPEN-SOURCE VIDEO PRODUCTION · KAGGLE GPU</div><h1>Wan 2.2 Production Studio</h1><p className="page-subtitle">Generate original scenes, create narration, edit Shorts and manage every render from one workspace.</p></div>
      <button className="secondary" onClick={() => void refresh()} disabled={loading}><RefreshCw size={15}/>{loading ? "Refreshing…" : "Refresh"}</button>
    </div>
    <section className="stats">
      <div className="stat-card"><div className="stat-top"><span>Video model</span><Sparkles size={18}/></div><strong>Wan 2.2 · 5B</strong><small>TI2V · text and reference image</small></div>
      <div className="stat-card"><div className="stat-top"><span>GPU worker</span><Activity size={18}/></div><strong>Kaggle GPU</strong><small>Free quota and availability apply</small></div>
      <div className="stat-card"><div className="stat-top"><span>Active jobs</span><Film size={18}/></div><strong>{activeJobs}</strong><small>Queued or rendering</small></div>
    </section>
    <nav className="wan-tabs" aria-label="Production tools">
      {([["create","Generate",WandSparkles],["voice","Voice Studio",Mic2],["edit","Video Editor",Scissors],["queue","Jobs & renders",Activity]] as const).map(([id,label,Icon]) =>
        <button key={id} className={panel===id?"wan-tab active":"wan-tab"} onClick={()=>setPanel(id)}><Icon size={16}/>{label}</button>
      )}
    </nav>
    {error && <div className="writer-error" role="alert">{error}</div>}
    {notice && <div className="preview"><span>STUDIO</span>{notice}</div>}
    {panel === "create" && <section className="panel">
      <div className="panel-head"><div><h2>Create with Wan 2.2</h2><p>Choose text-to-video or image-to-video. The reference image is compressed in your browser before it enters your private story workspace.</p></div><Video size={22}/></div>
      <div className="wan-mode-switch">
        <button className={mode==="text"?"wan-mode active":"wan-mode"} onClick={()=>setMode("text")}><Sparkles size={17}/>Text to video</button>
        <button className={mode==="image"?"wan-mode active":"wan-mode"} onClick={()=>setMode("image")}><ImagePlus size={17}/>Image to video</button>
      </div>
      <label>Video title</label><input className="field" maxLength={160} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Give your video a title"/>
      <label>Prompt and scene direction</label><textarea className="field" rows={7} maxLength={10000} value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="Describe the characters, action, setting, camera movement, lighting, style, mood and motion. Use original or properly licensed material."/>
      {mode==="image" && <div className="wan-upload" onClick={()=>fileRef.current?.click()}>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e=>void chooseImage(e.target.files?.[0])}/>
        <ImagePlus size={25}/><b>{imageName || "Choose a starting image"}</b><small>JPG, PNG or WebP · compressed to a maximum 300 KB</small>
        {imageData && <img src={imageData} alt="Selected reference" className="wan-image-preview"/>}
      </div>}
      <div className="studio-actions" style={{flexWrap:"wrap"}}>
        <label style={{flex:1,minWidth:150}}>Narration language<select className="field" value={language} onChange={e=>setLanguage(e.target.value)}><option>English</option><option>Urdu</option><option>English + Urdu</option></select></label>
        <label style={{flex:1,minWidth:180}}>Output format<select className="field" value={format} onChange={e=>setFormat(e.target.value as "shorts"|"long_video")}><option value="shorts">Shorts · 9:16</option><option value="long_video">Long-form · 16:9</option></select></label>
      </div>
      <div className="studio-actions"><button className="primary" onClick={()=>void createVideo()} disabled={busy||!title.trim()||!prompt.trim()||(mode==="image"&&!imageData)}><Sparkles size={16}/>{busy?"Adding to queue…":mode==="image"?"Create image-to-video job":"Create Wan 2.2 video"}</button></div>
      <small className="modal-note">Wan 2.2 TI2V-5B officially targets GPUs with about 24 GB VRAM. Kaggle T4 may not be sufficient; the worker reports memory/model errors instead of using a paid fallback. First generation downloads the model weights.</small>
    </section>}
    {panel === "voice" && <section className="panel">
      <div className="panel-head"><div><h2>Voice Studio</h2><p>Generate narration separately or let long-video/Shorts jobs create voice and captions automatically.</p></div><AudioLines size={22}/></div>
      <label>Narration title</label><input className="field" value={voiceTitle} onChange={e=>setVoiceTitle(e.target.value)} placeholder="Narration title"/>
      <label>Text to speak</label><textarea className="field" rows={9} maxLength={30000} value={voiceText} onChange={e=>setVoiceText(e.target.value)} placeholder="Paste your English or Urdu narration script here…"/>
      <label>Voice language<select className="field" value={language} onChange={e=>setLanguage(e.target.value)}><option>English</option><option>Urdu</option><option>English + Urdu</option></select></label>
      <button className="primary" disabled={busy||!voiceTitle.trim()||!voiceText.trim()} onClick={()=>void createVoice()}><Mic2 size={16}/>{busy?"Queueing voice…":"Generate narration audio"}</button>
      <small className="modal-note">Uses the worker's free Edge TTS voice path with a local fallback where available. Voice availability depends on the language service and Kaggle session connectivity.</small>
    </section>}
    {panel === "edit" && <section className="panel"><ShortsEditor/></section>}
    {panel === "queue" && <section className="panel">
      <div className="panel-head"><div><h2>Jobs and renders</h2><p>Queue state refreshes automatically while this page is open.</p></div><button className="secondary" onClick={()=>void refresh()} disabled={loading}><RefreshCw size={15}/>Refresh</button></div>
      {jobs.length ? <div className="story-list">{jobs.map(job=><div className="story-row" key={job.id}>
        <div className="story-info"><b>{job.story_title||job.job_type.replace("_"," ")}</b><small>{job.job_type.replace("_"," ").toUpperCase()} · {new Date(job.created_at).toLocaleString()}</small><small>{job.error_message||job.status.toUpperCase()}</small><div style={{height:7,background:"#e8ebf0",borderRadius:8,overflow:"hidden",maxWidth:460,marginTop:8}}><div style={{height:"100%",width:Math.max(0,Math.min(100,job.progress))+"%",background:statusColor(job.status),transition:"width .25s"}}/></div></div>
        <b style={{color:statusColor(job.status)}}>{job.progress}% · {job.status}</b>
      </div>)}</div> : <div className="empty"><Film size={30}/><b>No production jobs yet.</b><small>Create a video or narration job to get started.</small></div>}
    </section>}
    <div className="wan-footnote">Generated files are stored in your private Media Library. Publishing remains behind the existing rights review and owner approval safeguards.</div>
  </div>;
}
