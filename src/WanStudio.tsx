import { useEffect, useState } from "react";
import { Activity, Clapperboard, Film, RefreshCw, Sparkles } from "lucide-react";
import { createStory, createProductionJob, getProductionJobs, type ProductionJob } from "./storyApi";

export default function WanStudio() {
  const [title,setTitle]=useState("");
  const [prompt,setPrompt]=useState("");
  const [language,setLanguage]=useState("English");
  const [format,setFormat]=useState<"shorts"|"long_video">("shorts");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [jobs,setJobs]=useState<ProductionJob[]>([]);
  const [loading,setLoading]=useState(false);

  const refresh=async()=>{
    setLoading(true);setError("");
    try{setJobs(await getProductionJobs());}
    catch(e){setError(e instanceof Error?e.message:"Could not load production jobs.");}
    finally{setLoading(false);}
  };
  useEffect(()=>{void refresh();},[]);

  const submit=async()=>{
    if(!title.trim()||!prompt.trim())return;
    setBusy(true);setError("");setMessage("");
    try{
      const story=await createStory({title:title.trim(),language,script:prompt.trim()});
      if(!story?.id)throw new Error("Story was saved but the production job could not be started. Refresh Story Library before retrying.");
      const job=await createProductionJob(String(story.id),format);
      setMessage("Job queued successfully. Keep the Kaggle worker notebook running to process it.");
      setTitle("");setPrompt("");
      setJobs(current=>[job,...current.filter(item=>item.id!==job.id)]);
      await refresh();
    }catch(e){setError(e instanceof Error?e.message:"Unable to queue Wan video job.");}
    finally{setBusy(false);}
  };

  const statusColor=(status:string)=>status==="completed"?"#16845b":status==="failed"?"#c34e4e":status==="running"?"#356bd6":"#8a8f98";
  return <div className="wan-studio">
    <div className="page-head"><div><div className="eyebrow">OPEN VIDEO MODEL · KAGGLE GPU WORKER</div><h1>Wan 2.2 Studio</h1><p className="page-subtitle">Create original video jobs from text prompts. Your Kaggle notebook supplies temporary GPU compute; generated files return to your private Media Library.</p></div><button className="secondary" onClick={()=>void refresh()} disabled={loading}><RefreshCw size={15}/>{loading?"Refreshing…":"Refresh jobs"}</button></div>
    <section className="stats">
      <div className="stat-card"><div className="stat-top"><span>Model target</span><Sparkles size={18}/></div><strong>Wan 2.2</strong><small>TI2V-5B Diffusers checkpoint</small></div>
      <div className="stat-card"><div className="stat-top"><span>Compute</span><Activity size={18}/></div><strong>Free Kaggle</strong><small>Subject to GPU quota and availability</small></div>
      <div className="stat-card"><div className="stat-top"><span>Queue</span><Film size={18}/></div><strong>{jobs.filter(j=>j.status==="queued"||j.status==="running").length}</strong><small>Queued or running jobs</small></div>
    </section>
    <section className="panel">
      <div className="panel-head"><div><h2>Text to video</h2><p>Write an original scene prompt. The worker turns the saved brief into a storyboard and renders shots.</p></div><Clapperboard size={22}/></div>
      <label>Video title</label><input className="field" maxLength={160} value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. The Light in the Darkness"/>
      <label>Prompt / scene direction</label><textarea className="field" rows={7} maxLength={12000} value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="Describe the subject, action, setting, camera movement, lighting, visual style and mood. Use original characters and assets you have rights to."/>
      <div className="studio-actions" style={{flexWrap:"wrap"}}>
        <label style={{flex:1,minWidth:160}}>Narration language<select className="field" value={language} onChange={e=>setLanguage(e.target.value)}><option>English</option><option>Urdu</option><option>English + Urdu</option></select></label>
        <label style={{flex:1,minWidth:160}}>Video format<select className="field" value={format} onChange={e=>setFormat(e.target.value as "shorts"|"long_video")}><option value="shorts">YouTube Shorts · vertical</option><option value="long_video">Long-form · landscape</option></select></label>
      </div>
      {error&&<div className="writer-error" role="alert">{error}</div>}
      {message&&<div className="preview"><span>QUEUE STATUS</span>{message}</div>}
      <div className="studio-actions"><button className="primary" onClick={()=>void submit()} disabled={busy||!title.trim()||!prompt.trim()}><Sparkles size={16}/>{busy?"Queueing…":"Create Wan video job"}</button></div>
      <small className="modal-note">Rendering starts only when the Kaggle worker is online and authenticated. The first run downloads model weights and may take considerable time. A free T4 may not have enough memory for the 5B checkpoint; no automatic paid fallback is used.</small>
    </section>
    <section className="panel" style={{marginTop:18}}>
      <div className="panel-head"><div><h2>Production queue</h2><p>Live status from the Studio API.</p></div><button className="secondary" onClick={()=>void refresh()} disabled={loading}>Refresh</button></div>
      {jobs.length? <div className="story-list">{jobs.map(job=><div className="story-row" key={job.id}>
        <div className="story-info"><b>{job.story_title||job.job_type.replace("_"," ")}</b><small>{job.job_type.replace("_"," ").toUpperCase()} · {new Date(job.created_at).toLocaleString()}</small><small>{job.error_message||job.status.toUpperCase()}</small><div style={{height:7,background:"#e8ebf0",borderRadius:8,overflow:"hidden",maxWidth:420,marginTop:8}}><div style={{height:"100%",width:Math.max(0,Math.min(100,job.progress))+"%",background:statusColor(job.status),transition:"width .25s"}}/></div></div>
        <b style={{color:statusColor(job.status)}}>{job.progress}% · {job.status}</b>
      </div>)}</div>:<div className="empty"><Film size={30}/><b>No production jobs yet.</b><small>Create a video job above. Keep the Kaggle notebook worker running.</small></div>}
    </section>
    <section className="panel" style={{marginTop:18}}>
      <div className="panel-head"><div><h2>Image to video</h2><p>Planned next stage</p></div></div>
      <div className="preview"><span>NOT YET ENABLED</span> Image upload, secure source-file transfer and Wan image-to-video pipeline are not wired to the production queue yet. This control stays disabled until those steps are implemented and tested.</div>
    </section>
  </div>;
}
