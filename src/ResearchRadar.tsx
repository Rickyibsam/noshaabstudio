import { useEffect, useState } from "react";
import { Search, TrendingUp, Eye, ThumbsUp, MessageCircle, ExternalLink, RefreshCw } from "lucide-react";
import { apiRequest, getConnectedAccounts, type ConnectedAccount } from "./storyApi";

type ResearchVideo = {
  id: string; title: string; channelTitle: string; publishedAt: string; thumbnail: string | null;
  views: number; likes: number; comments: number; duration: string; viewsPerDay: number; url: string;
};

export default function ResearchRadar() {
  const [accounts,setAccounts] = useState<ConnectedAccount[]>([]);
  const [integrationId,setIntegrationId] = useState("");
  const [query,setQuery] = useState("popular YouTube topics");
  const [videos,setVideos] = useState<ResearchVideo[]>([]);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState("");
  const [searched,setSearched] = useState(false);

  useEffect(() => {
    void getConnectedAccounts().then(items => {
      const youtube = items.filter(item => item.provider === "youtube" && item.status === "connected");
      setAccounts(youtube);
      if (youtube[0]) setIntegrationId(youtube[0].id);
    }).catch(e => setError(e instanceof Error ? e.message : "Could not load connected YouTube channels."));
  }, []);

  const search = async () => {
    if (!integrationId) { setError("Connect a YouTube channel first."); return; }
    if (!query.trim()) { setError("Enter a topic or keyword."); return; }
    setLoading(true); setError(""); setSearched(true);
    try {
      const params = new URLSearchParams({ integration_id: integrationId, q: query.trim().slice(0,100) });
      const result = await apiRequest<{videos:ResearchVideo[]}>("research/youtube?"+params.toString());
      setVideos(result.videos || []);
    } catch(e) { setError(e instanceof Error ? e.message : "YouTube research failed."); }
    finally { setLoading(false); }
  };

  return <section className="space-y-6">
    <div>
      <h2 className="text-2xl font-semibold">Research Radar</h2>
      <p className="mt-1 text-sm text-slate-500">Discover high-view YouTube videos and topic signals. Research is inspiration only — it does not grant permission to reuse another creator's video.</p>
    </div>
    <div className="rounded-xl border bg-white p-4">
      <div className="grid gap-3 md:grid-cols-[1fr_2fr_auto]">
        <select className="rounded-lg border p-3 text-sm" value={integrationId} onChange={e=>setIntegrationId(e.target.value)}>
          <option value="">Choose connected YouTube channel</option>
          {accounts.map(account=><option key={account.id} value={account.id}>{account.channel_title || account.account_name || account.username || "YouTube channel"}</option>)}
        </select>
        <input className="rounded-lg border p-3 text-sm" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Enter") void search();}} placeholder="Search a topic, niche or keyword"/>
        <button className="rounded-lg bg-slate-900 px-4 py-3 text-sm font-medium text-white disabled:opacity-50" onClick={()=>void search()} disabled={loading || !integrationId}><Search size={16} className="mr-2 inline"/>{loading?"Searching…":"Find videos"}</button>
      </div>
      <p className="mt-3 text-xs text-slate-500">Uses the connected channel's read-only YouTube access. Results are public videos, ranked by views, generally from the last 90 days.</p>
    </div>
    {error && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {loading && <p className="text-sm text-slate-500"><RefreshCw size={15} className="mr-2 inline animate-spin"/>Fetching public YouTube trends…</p>}
    {!loading && searched && videos.length===0 && !error && <p className="rounded-xl border p-5 text-sm text-slate-500">No videos found. Try a broader keyword.</p>}
    <div className="grid gap-4">
      {videos.map(video=><article key={video.id} className="grid gap-3 rounded-xl border bg-white p-3 sm:grid-cols-[190px_1fr]">
        {video.thumbnail ? <img src={video.thumbnail} alt="" className="aspect-video w-full rounded-lg object-cover"/> : <div className="aspect-video rounded-lg bg-slate-100"/>}
        <div className="min-w-0">
          <h3 className="font-semibold leading-snug">{video.title}</h3>
          <p className="mt-1 text-xs text-slate-500">{video.channelTitle} · {new Date(video.publishedAt).toLocaleDateString()}</p>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600">
            <span><Eye size={14} className="mr-1 inline"/>{video.views.toLocaleString()} views</span>
            <span><TrendingUp size={14} className="mr-1 inline"/>{video.viewsPerDay.toLocaleString()} views/day</span>
            <span><ThumbsUp size={14} className="mr-1 inline"/>{video.likes.toLocaleString()}</span>
            <span><MessageCircle size={14} className="mr-1 inline"/>{video.comments.toLocaleString()}</span>
            <span>{video.duration}</span>
          </div>
          <a className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-blue-700" href={video.url} target="_blank" rel="noreferrer">Open on YouTube <ExternalLink size={13}/></a>
        </div>
      </article>)}
    </div>
    <div className="rounded-xl bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">Safe workflow: use these results to spot topics, titles, formats and audience questions. Create a new script and original edit, or use your own / permission-cleared source footage. Do not download, crop or re-upload someone else's video without rights.</div>
  </section>;
}
