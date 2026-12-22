import { useMemo, useState } from "react";
import { createStory, createProductionJob, generateScript, getProductionJobs, type ProductionJob } from "./storyApi";
import { AudioLines, BookOpen, Clapperboard, Download, Film, Image, LoaderCircle, Music2, Play, Sparkles, WandSparkles } from "lucide-react";

type Scene = { number: number; lyric: string; visual: string; action: string; camera: string };
const starterTopics = ["Johnny Johnny Yes Papa","Five Little Ducks","Twinkle Twinkle Little Star","Wheels on the Bus","Original ABC Adventure","Colors and Shapes Song"];
const sceneDirections = [
  "Introduce the main child character and the colorful nursery room.",
  "Show the child reacting with a playful expression; keep the character design consistent.",
  "Cut to a friendly parent character responding warmly.",
  "Show a gentle playful action with clear facial expressions and safe movement.",
  "Use a wide colorful group shot with simple dance movements.",
  "End with a cheerful wave, a clear learning moment and a soft fade."
];
function makeScenes(script: string): Scene[] {
  const lines = script.split(/\n+/).map(line => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim()).filter(line => line.length > 2 && !/^(verse|chorus|scene|title|notes?)\b/i.test(line));
  const chosen = (lines.length ? lines : ["A cheerful hello in a bright nursery.", "A playful question and a friendly answer.", "A happy sing-along with family and friends."]).slice(0, 12);
  return chosen.map((lyric, index) => ({
    number: index + 1,
    lyric,
    visual: ["Wide establishing shot of a bright pastel nursery with soft morning light.","Medium shot of the same adorable 3D animated toddler, expressive eyes and consistent outfit.","Friendly parent character enters the frame, smiling and waving.","Close-up of expressive faces, gentle gestures and colorful toy props.","Two characters perform a simple, age-appropriate dance in the nursery.","Wide finale with the same characters, playful confetti and a warm happy ending."][index % 6],
    action: sceneDirections[index % sceneDirections.length],
    camera: index % 3 === 0 ? "Wide shot with a slow gentle push-in" : index % 3 === 1 ? "Medium shot with soft side-to-side motion" : "Close-up with a subtle dolly movement"
  }));
}
export default function KidsStudio() {
  const [topic,setTopic] = useState(starterTopics[0]);
  const [customTopic,setCustomTopic] = useState("");
  const [language,setLanguage] = useState("English");
  const [age,setAge] = useState("2–4 years");
  const [duration,setDuration] = useState("60 seconds");
  const [style,setStyle] = useState("High-quality 3D nursery animation");
  const [script,setScript] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [savedStoryId,setSavedStoryId] = useState("");
  const [jobs,setJobs] = useState<ProductionJob[]>([]);
  const [queueBusy,setQueueBusy] = useState(false);
  const [voiceText,setVoiceText] = useState("");
  const [voiceStatus,setVoiceStatus] = useState("Browser voice preview only · not a downloadable voice track");
  const finalTopic = customTopic.trim() || topic;
  const scenes = useMemo(() => makeScenes(script),[script]);
  const generate = async () => {
    if (!finalTopic.trim()) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const premise = [
        "Create an original, age-appropriate nursery rhyme / preschool sing-along about: "+finalTopic+".",
        "Audience: "+age+". Language: "+language+". Target duration: "+duration+". Visual style: "+style+".",
        "Write completely original lyrics and dialogue. Do not reproduce or closely imitate the lyrics, melody, arrangement, recordings, or distinctive wording of any existing copyrighted nursery-rhyme recording.",
        "Use a simple repeating chorus, short easy-to-sing lines, call-and-response, positive learning or kindness, and a clear ending.",
        "Return: TITLE, ORIGINAL LYRICS with VERSE and CHORUS labels, CHARACTER BIBLE (fixed character appearance), MUSIC BRIEF (tempo, mood, instruments; no existing song melody), and a numbered SCENE PLAN with one visual prompt per scene.",
        "Keep the visual prompts consistent: same toddler and parent design, colorful safe nursery, friendly 3D animated look, no logos, no text rendered inside images."
      ].join("\n");
      const result = await generateScript({title:finalTopic,premise,genre:"Kids Poems",language,scenes:8,format:"Nursery rhyme"});
      setScript(result.script);
      setVoiceText(result.script);
      setNotice("Original nursery-rhyme script generated using the configured free script service.");
    } catch (e) { setError(e instanceof Error ? e.message : "Script generation failed."); }
    finally { setBusy(false); }
  };
  const saveAndQueue = async () => {
    if (!script.trim()) return;
    setQueueBusy(true); setError(""); setNotice("");
    try {
      const story = await createStory({title:finalTopic,language,script});
      if (!story?.id) throw new Error("Cloud story save is unavailable. Your script remains on this screen; no jobs were queued.");
      setSavedStoryId(story.id);
      const types: ProductionJob["job_type"][] = ["visuals","voice","long_video","thumbnail"];
      const created: ProductionJob[] = [];
      for (const type of types) created.push(await createProductionJob(story.id,type));
      const latest = await getProductionJobs();
      setJobs(latest);
      setNotice("Saved to the cloud library and queued visuals, voice, final video and thumbnail. A compatible GPU worker must be online to complete these jobs.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save and queue the production package."); }
    finally { setQueueBusy(false); }
  };
  const refreshJobs = async () => {
    setQueueBusy(true); setError("");
    try { setJobs(await getProductionJobs()); }
    catch(e) { setError(e instanceof Error ? e.message : "Could not refresh production queue."); }
    finally { setQueueBusy(false); }
  };
  const previewVoice = () => {
    if (!("speechSynthesis" in window) || !voiceText.trim()) { setVoiceStatus("Browser speech synthesis is not available."); return; }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(voiceText.slice(0,3500));
    utterance.lang = language === "Urdu" ? "ur-PK" : "en-US";
    utterance.rate = 0.9; utterance.pitch = 1.2;
    utterance.onend = () => setVoiceStatus("Preview finished · this is not saved as a voice file.");
    utterance.onerror = () => setVoiceStatus("Browser voice preview failed.");
    window.speechSynthesis.speak(utterance);
    setVoiceStatus("Playing browser voice preview…");
  };
  const downloadPlan = () => {
    const blob = new Blob([JSON.stringify({topic:finalTopic,language,age,duration,style,script,scenes},null,2)],{type:"application/json"});
    const url = URL.createObjectURL(blob); const anchor = document.createElement("a");
    anchor.href=url; anchor.download="noshaab-kids-production-plan.json"; anchor.click(); URL.revokeObjectURL(url);
  };
  return <section className="kids-studio">
    <div className="kids-hero">
      <div><div className="kids-eyebrow"><Sparkles size={15}/> NOSHAAB ORIGINAL KIDS PRODUCTION</div><h1>Kids & Nursery Rhymes Studio</h1><p>Choose a topic. The studio prepares the original song script, character bible, storyboard and production jobs in one guided workflow.</p></div>
      <div className="kids-hero-art"><Clapperboard size={52}/><span>IDEA → CARTOON</span></div>
    </div>
    <div className="kids-grid">
      <section className="panel kids-brief">
        <div className="kids-section-title"><WandSparkles size={19}/><div><h2>1 · Start with your topic</h2><p>You choose the subject; AI handles the creative brief.</p></div></div>
        <label>Topic</label><select className="field" value={topic} onChange={e=>{setTopic(e.target.value);setCustomTopic("");}}>{starterTopics.map(item=><option key={item}>{item}</option>)}</select>
        <label>Or enter your own topic</label><input className="field" value={customTopic} onChange={e=>setCustomTopic(e.target.value)} placeholder="Type any baby poem or learning topic"/>
        <div className="kids-form-row"><div><label>Language</label><select className="field" value={language} onChange={e=>setLanguage(e.target.value)}><option>English</option><option>Urdu</option><option>English + Urdu</option></select></div><div><label>Age group</label><select className="field" value={age} onChange={e=>setAge(e.target.value)}><option>1–2 years</option><option>2–4 years</option><option>4–6 years</option></select></div></div>
        <label>Target duration</label><select className="field" value={duration} onChange={e=>setDuration(e.target.value)}><option>30 seconds</option><option>60 seconds</option><option>2 minutes</option><option>3 minutes</option></select>
        <label>Animation style</label><select className="field" value={style} onChange={e=>setStyle(e.target.value)}><option>High-quality 3D nursery animation</option><option>2D storybook cartoon</option><option>Soft clay animation</option><option>Colorful educational motion graphics</option></select>
        <button className="primary kids-primary" onClick={generate} disabled={busy||!finalTopic.trim()}>{busy?<><LoaderCircle className="spin" size={17}/> Creating…</>:<><Sparkles size={17}/> Generate original script & storyboard</>}</button>
        <small className="modal-note">Uses the existing configured script-generation route. No new paid AI provider or credits are introduced.</small>
      </section>
      <section className="panel kids-overview">
        <div className="kids-section-title"><Film size={19}/><div><h2>Production pipeline</h2><p>One project, separate specialist engines.</p></div></div>
        {[
          ["Script & lyrics","Configured free AI script service","AI text"],
          ["Storyboard & character bible","Generated from the approved script","Local planner"],
          ["Scene images","Open image model on a free GPU session","ComfyUI / Stable Diffusion"],
          ["Animated scenes","Open video model when GPU is available","Wan 2.1"],
          ["Voice & singing","TTS narration; singing needs a separate open model","Piper / Kokoro + music engine"],
          ["Edit & export","Combine scenes, voice, music and captions","FFmpeg"],
          ["Thumbnail & SEO","Generate metadata and thumbnail assets","AI text + image engine"],
          ["Publish","Owner approval before upload","YouTube API"]
        ].map((item,index)=><div className="kids-pipeline-row" key={item[0]}><span className="kids-step">{String(index+1).padStart(2,"0")}</span><div><b>{item[0]}</b><small>{item[1]}</small></div><span className="kids-engine">{item[2]}</span></div>)}
      </section>
    </div>
    {error&&<div className="writer-error" role="alert">{error}</div>}
    {notice&&<div className="preview"><span>WORKFLOW STATUS</span>{notice}</div>}
    {script&&<section className="panel kids-output">
      <div className="kids-output-head"><div><div className="kids-eyebrow"><BookOpen size={15}/> CREATIVE PACKAGE</div><h2>{finalTopic}</h2><p>Review the script and scene plan before sending it to the production queue.</p></div><button className="secondary" onClick={downloadPlan}><Download size={15}/> Export plan</button></div>
      <div className="kids-output-grid"><div><label>Original script & music brief</label><textarea className="field kids-script" value={script} onChange={e=>{setScript(e.target.value);setVoiceText(e.target.value);}}/><div className="kids-voice"><div><b><AudioLines size={15}/> Voice preview</b><small>{voiceStatus}</small></div><button className="secondary" onClick={previewVoice}><Play size={14}/> Preview voice</button></div></div>
      <div><label>Scene-by-scene storyboard · {scenes.length} scenes</label><div className="kids-scenes">{scenes.map(scene=><article className="kids-scene" key={scene.number}><div><span>SCENE {String(scene.number).padStart(2,"0")}</span><b>{scene.lyric}</b></div><p>{scene.visual}</p><small>{scene.action} · {scene.camera}</small></article>)}</div></div></div>
      <div className="kids-output-actions"><button className="primary" onClick={saveAndQueue} disabled={queueBusy||!script.trim()}>{queueBusy?<><LoaderCircle size={16} className="spin"/> Queueing…</>:<><Clapperboard size={16}/> Save project & queue production</>}</button><button className="secondary" onClick={refreshJobs} disabled={queueBusy}>Refresh job status</button></div>
      {savedStoryId&&<small className="modal-note">Saved story ID: {savedStoryId}</small>}
      {jobs.length>0&&<div className="kids-jobs">{jobs.filter(job=>job.story_id===savedStoryId).map(job=><div key={job.id}><span>{job.job_type.replace("_"," ")}</span><b>{job.status}</b><small>{job.progress}%</small></div>)}</div>}
      <div className="kids-disclaimer"><Image size={17}/><span>Important: storyboard prompts are ready, but real scene image/video generation and downloadable narration depend on an active compatible worker. This screen does not pretend that a queued job is a finished video.</span><Music2 size={17}/><span>Browser voice is preview only. Full nursery singing, original melody and character vocals need a separate working audio-generation engine.</span></div>
    </section>}
  </section>;
}
