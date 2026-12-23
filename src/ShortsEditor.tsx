import { useEffect, useRef, useState } from "react";
import { Download, Film, RefreshCw, Scissors, ShieldCheck } from "lucide-react";
import { downloadMediaAsset, getStudioMediaAssets, uploadShortExport, type StudioMediaAsset } from "./storyApi";

export default function ShortsEditor() {
  const [media,setMedia]=useState<StudioMediaAsset[]>([]);
  const [sourceId,setSourceId]=useState("");
  const [start,setStart]=useState(0);
  const [end,setEnd]=useState(30);
  const [hook,setHook]=useState("");
  const [captions,setCaptions]=useState("");
  const [duration,setDuration]=useState(0);
  const [loading,setLoading]=useState(false);
  const [rendering,setRendering]=useState(false);
  const [error,setError]=useState("");
  const [result,setResult]=useState<StudioMediaAsset|null>(null);
  const videoRef=useRef<HTMLVideoElement|null>(null);
  const canvasRef=useRef<HTMLCanvasElement|null>(null);
  const objectUrlRef=useRef<string|null>(null);

  const refresh=async()=>{
    setLoading(true);setError("");
    try{
      const items=await getStudioMediaAssets();
      setMedia(items);
      if(!sourceId && items.find(x=>x.rights_cleared && x.mime_type.startsWith("video/"))) setSourceId(items.find(x=>x.rights_cleared && x.mime_type.startsWith("video/"))!.id);
    }catch(e){setError(e instanceof Error?e.message:"Could not load the media library.");}
    finally{setLoading(false);}
  };
  useEffect(()=>{void refresh();return()=>{if(objectUrlRef.current)URL.revokeObjectURL(objectUrlRef.current);};},[]);
  const selected=media.find(x=>x.id===sourceId);
  const loadPreview=async()=>{
    if(!selected) return;
    setError("");setResult(null);
    try{
      const blob=await downloadMediaAsset(selected.id);
      if(objectUrlRef.current)URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current=URL.createObjectURL(blob);
      const video=videoRef.current;
      if(!video) return;
      video.src=objectUrlRef.current;
      await new Promise<void>((resolve,reject)=>{video.onloadedmetadata=()=>resolve();video.onerror=()=>reject(new Error("This video could not be decoded in your browser."));});
      setDuration(video.duration);
      setStart(0);setEnd(Math.min(30,Math.floor(video.duration)));
    }catch(e){setError(e instanceof Error?e.message:"Could not prepare the source video.");}
  };
  const renderShort=async()=>{
    const video=videoRef.current,canvas=canvasRef.current;
    if(!selected||!video||!canvas) return;
    if(!selected.rights_cleared){setError("The source does not have cleared YouTube rights.");return;}
    if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||end-start>180||end>duration){setError("Choose a valid clip between 1 and 180 seconds.");return;}
    setRendering(true);setError("");setResult(null);
    try{
      if(video.readyState<2) await new Promise<void>((resolve,reject)=>{video.onloadeddata=()=>resolve();video.onerror=()=>reject(new Error("Video preview is not ready."));});
      const sourceStream=(video as any).captureStream?.() as MediaStream|undefined;
      const audioTracks=sourceStream?.getAudioTracks()||[];
      if(!audioTracks.length) throw new Error("The source video has no audio track. Choose a video with voice or music.");
      canvas.width=1080;canvas.height=1920;
      const ctx=canvas.getContext("2d");
      if(!ctx) throw new Error("Browser canvas is unavailable.");
      const videoTracks=canvas.captureStream(30).getVideoTracks();
      const stream=new MediaStream([...videoTracks,...audioTracks]);
      const mimeType=["video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"].find(t=>MediaRecorder.isTypeSupported(t));
      if(!mimeType) throw new Error("This browser cannot record a WebM video. Use the latest Chrome or Edge.");
      const recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:6000000});
      const chunks:BlobPart[]=[];
      const finished=new Promise<Blob>((resolve,reject)=>{
        recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
        recorder.onerror=()=>reject(new Error("Browser video rendering failed."));
        recorder.onstop=()=>resolve(new Blob(chunks,{type:"video/webm"}));
      });
      const draw=()=>{
        if(video.paused||video.ended) return;
        const sw=video.videoWidth,sh=video.videoHeight;
        const cropWidth=Math.min(sw,sh*9/16);
        const cropHeight=Math.min(sh,sw*16/9);
        const sx=(sw-cropWidth)/2,sy=(sh-cropHeight)/2;
        ctx.drawImage(video,sx,sy,cropWidth,cropHeight,0,0,1080,1920);
        if(hook.trim()){
          ctx.save();ctx.fillStyle="rgba(0,0,0,.58)";ctx.fillRect(48,110,984,250);
          ctx.font="bold 68px Arial";ctx.textAlign="center";ctx.textBaseline="middle";ctx.lineWidth=7;ctx.strokeStyle="#000";
          const words=hook.trim().split(/\s+/);let line="",lines:string[]=[];
          for(const word of words){const next=line?line+" "+word:word;if(ctx.measureText(next).width>900&&line){lines.push(line);line=word;}else line=next;}
          if(line)lines.push(line);lines.slice(0,3).forEach((v,i)=>{const y=190+(i-(Math.min(lines.length,3)-1)/2)*78;ctx.strokeText(v,540,y);ctx.fillStyle="#fff";ctx.fillText(v,540,y);});
          ctx.restore();
        }
        if(captions.trim()){
          const lines=captions.split(/\n+/).map(v=>v.trim()).filter(Boolean);
          const index=Math.min(lines.length-1,Math.floor((video.currentTime-start)/Math.max(.1,(end-start)/lines.length)));
          const caption=lines[index]||"";
          if(caption){
            ctx.save();ctx.font="bold 54px Arial";ctx.textAlign="center";ctx.textBaseline="middle";
            const words=caption.split(/\s+/);let line="",wrapped:string[]=[];
            for(const word of words){const next=line?line+" "+word:word;if(ctx.measureText(next).width>900&&line){wrapped.push(line);line=word;}else line=next;}
            if(line)wrapped.push(line);
            const visible=wrapped.slice(0,2),height=visible.length*66+36,top=1700-height;
            ctx.fillStyle="rgba(0,0,0,.72)";ctx.fillRect(40,top,1000,height);
            ctx.fillStyle="#fff";visible.forEach((value,i)=>ctx.fillText(value,540,top+36+i*66));
            ctx.restore();
          }
        }
        if(video.currentTime>=end){video.pause();if(recorder.state!=="inactive")recorder.stop();return;}
        requestAnimationFrame(draw);
      };
      video.pause();
      if(Math.abs(video.currentTime-start)>0.05){video.currentTime=start;await new Promise<void>(resolve=>{video.onseeked=()=>resolve();});}
      recorder.start(250);
      await video.play();
      requestAnimationFrame(draw);
      const blob=await finished;
      video.pause();stream.getTracks().forEach(track=>track.stop());
      if(blob.size<1024) throw new Error("Rendered video was empty.");
      const seconds=Math.round((end-start)*100)/100;
      const uploaded=await uploadShortExport(selected.id,blob,{duration:seconds,width:1080,height:1920,has_audio:true});
      setResult(uploaded);
      await refresh();
    }catch(e){setError(e instanceof Error?e.message:"Could not render this Short.");}
    finally{setRendering(false);}
  };
  const eligible=media.filter(x=>x.rights_cleared&&x.mime_type.startsWith("video/"));
  return <section className="space-y-6">
    <div><h2 className="text-2xl font-semibold">Long video → Shorts</h2><p className="mt-1 text-sm text-slate-500">Create a vertical clip from your own or rights-cleared video. Rendering runs in your browser; no paid video-generation service is used.</p></div>
    <div className="rounded-xl border bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">Choose a cleared source video</h3><p className="mt-1 text-xs text-slate-500">{eligible.length} video(s) currently cleared for YouTube export</p></div><button className="rounded-lg border px-3 py-2 text-sm" onClick={()=>void refresh()} disabled={loading}><RefreshCw size={15} className="mr-2 inline"/>{loading?"Loading…":"Refresh library"}</button></div>
      <div className="mt-4 flex flex-wrap gap-3"><select className="min-w-64 flex-1 rounded-lg border p-3 text-sm" value={sourceId} onChange={e=>{setSourceId(e.target.value);setDuration(0);setResult(null);}}><option value="">Select source video</option>{eligible.map(x=><option key={x.id} value={x.id}>{x.file_name}</option>)}</select><button className="rounded-lg bg-slate-900 px-4 py-3 text-sm text-white disabled:opacity-50" disabled={!selected||loading} onClick={()=>void loadPreview()}><Film size={16} className="mr-2 inline"/>Load video</button></div>
      {eligible.length===0&&<p className="mt-3 text-sm text-amber-700">No eligible videos. Review your files in Rights Desk and confirm the creator/licence evidence first.</p>}
    </div>
    <video ref={videoRef} controls playsInline className="hidden" />
    <canvas ref={canvasRef} className="hidden"/>
    {duration>0&&<div className="grid gap-4 rounded-xl border bg-white p-4 md:grid-cols-[minmax(220px,0.7fr)_1fr]">
      <div className="flex items-center justify-center rounded-lg bg-slate-950 p-3"><div className="aspect-[9/16] w-40 overflow-hidden rounded-md bg-black"><video src={objectUrlRef.current||undefined} muted playsInline className="h-full w-full object-cover"/></div></div>
      <div className="space-y-4">
        <div><h3 className="font-semibold">Clip settings</h3><p className="mt-1 text-xs text-slate-500">Source duration: {Math.floor(duration)} seconds · Output: 1080 × 1920</p></div>
        <label className="block text-sm">Start time (seconds)<input className="mt-1 w-full rounded-lg border p-2" type="number" min="0" max={duration} value={start} onChange={e=>setStart(Number(e.target.value))}/></label>
        <label className="block text-sm">End time (seconds)<input className="mt-1 w-full rounded-lg border p-2" type="number" min={start+1} max={duration} value={end} onChange={e=>setEnd(Number(e.target.value))}/></label>
        <label className="block text-sm">Opening hook (optional)<input className="mt-1 w-full rounded-lg border p-2" maxLength={90} value={hook} onChange={e=>setHook(e.target.value)} placeholder="Add a short opening line"/></label>
        <label className="block text-sm">Manual captions (one line per beat, optional)<textarea className="mt-1 w-full rounded-lg border p-2" rows={3} value={captions} onChange={e=>setCaptions(e.target.value)} placeholder={"First caption line\nSecond caption line\nThird caption line"}/></label>
        <button className="rounded-lg bg-blue-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50" disabled={rendering||end<=start||end-start>180} onClick={()=>void renderShort()}><Scissors size={16} className="mr-2 inline"/>{rendering?"Rendering and saving…":"Render vertical Short"}</button>
        <p className="text-xs text-slate-500">The editor centre-crops to 9:16, keeps source audio, adds an optional opening hook, and can time your manual caption lines evenly across the clip. Automatic speech recognition and scene detection are not included.</p>
      </div>
    </div>}
    {error&&<p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {result&&<div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4"><p className="font-semibold text-emerald-900"><ShieldCheck size={17} className="mr-2 inline"/>Short saved with verified source rights</p><p className="mt-1 text-sm text-emerald-800">{result.file_name}</p>{result.download_url&&<a className="mt-3 inline-flex items-center rounded-lg border border-emerald-500 px-3 py-2 text-sm font-medium" href={result.download_url}><Download size={15} className="mr-2"/>Download Short</a>}</div>}
  </section>;
}
