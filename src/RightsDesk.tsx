import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, ShieldAlert, Plus, RefreshCw } from "lucide-react";
import { apiRequest } from "./storyApi";

type RightsAsset = {
  id: string; title: string; source_url: string | null; source_channel: string | null;
  rights_status: string; licence_name: string | null; licence_url: string | null;
  permission_evidence_url: string | null; attribution_text: string | null;
  allowed_platforms: string[]; valid_until: string | null; rights_notes: string | null;
  clearance: { cleared: boolean; reason: string };
};

const initialForm = { title: "", source_url: "", source_channel: "", rights_status: "unknown", licence_name: "", licence_url: "", permission_evidence_url: "", attribution_text: "", allowed_platforms: ["youtube"], valid_until: "", rights_notes: "" };

export default function RightsDesk() {
  const [assets,setAssets] = useState<RightsAsset[]>([]);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState("");
  const [form,setForm] = useState(initialForm);
  const [saving,setSaving] = useState(false);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { const result = await apiRequest<{assets:RightsAsset[]}>("/rights/assets"); setAssets(result.assets); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load the Rights Desk."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const save = async () => {
    setSaving(true); setError("");
    try {
      await apiRequest("/rights/assets", { method: "POST", body: JSON.stringify({ ...form, valid_until: form.valid_until || null }) });
      setForm(initialForm); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save the rights record."); }
    finally { setSaving(false); }
  };
  const updateStatus = async (asset:RightsAsset, rights_status:string) => {
    setError("");
    try { await apiRequest("/rights/assets/"+asset.id, { method:"PATCH", body:JSON.stringify({ ...asset, rights_status }) }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not update rights status."); }
  };
  return <section className="space-y-6">
    <div className="flex items-center justify-between gap-3">
      <div><h2 className="text-2xl font-semibold">Rights Desk</h2><p className="mt-1 text-sm text-slate-500">Track licences and permissions before any video is exported or published.</p></div>
      <button className="rounded-lg border px-3 py-2 text-sm" onClick={() => void load()} disabled={loading}><RefreshCw size={16} className="mr-2 inline"/>Refresh</button>
    </div>
    {error && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.8fr)]">
      <div className="rounded-xl border bg-white p-4">
        <h3 className="font-semibold">Register source / media rights</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <input className="rounded-lg border p-2 text-sm sm:col-span-2" placeholder="Asset title *" value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/>
          <input className="rounded-lg border p-2 text-sm sm:col-span-2" placeholder="Source URL (HTTPS)" value={form.source_url} onChange={e=>setForm({...form,source_url:e.target.value})}/>
          <input className="rounded-lg border p-2 text-sm" placeholder="Creator / channel" value={form.source_channel} onChange={e=>setForm({...form,source_channel:e.target.value})}/>
          <select className="rounded-lg border p-2 text-sm" value={form.rights_status} onChange={e=>setForm({...form,rights_status:e.target.value})}>
            {["unknown","original","public_domain","creative_commons","permission_granted","licensed","blocked"].map(v=><option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}
          </select>
          <input className="rounded-lg border p-2 text-sm" placeholder="Licence name (e.g. CC BY 4.0)" value={form.licence_name} onChange={e=>setForm({...form,licence_name:e.target.value})}/>
          <input className="rounded-lg border p-2 text-sm" placeholder="Licence URL (HTTPS)" value={form.licence_url} onChange={e=>setForm({...form,licence_url:e.target.value})}/>
          <input className="rounded-lg border p-2 text-sm sm:col-span-2" placeholder="Permission evidence URL (HTTPS)" value={form.permission_evidence_url} onChange={e=>setForm({...form,permission_evidence_url:e.target.value})}/>
          <textarea className="rounded-lg border p-2 text-sm sm:col-span-2" placeholder="Attribution required by the licence" value={form.attribution_text} onChange={e=>setForm({...form,attribution_text:e.target.value})}/>
          <input className="rounded-lg border p-2 text-sm" type="date" value={form.valid_until} onChange={e=>setForm({...form,valid_until:e.target.value})}/>
          <input className="rounded-lg border p-2 text-sm" placeholder="Rights notes / restrictions" value={form.rights_notes} onChange={e=>setForm({...form,rights_notes:e.target.value})}/>
        </div>
        <button className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50" onClick={()=>void save()} disabled={saving || !form.title.trim()}><Plus size={16} className="mr-2 inline"/>{saving?"Saving…":"Save rights record"}</button>
      </div>
      <div className="rounded-xl border bg-white p-4">
        <h3 className="font-semibold">Clearance rules</h3>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600">
          <li>Unknown or blocked rights are never cleared.</li>
          <li>Creative Commons requires the exact licence and its official link.</li>
          <li>Permission or paid licensing requires a verifiable evidence link.</li>
          <li>Expired rights or an unapproved platform block publishing.</li>
          <li>Discovering a popular video does not grant permission to reuse it.</li>
        </ul>
      </div>
    </div>
    <div className="rounded-xl border bg-white">
      <div className="flex items-center justify-between border-b p-4"><h3 className="font-semibold">Registered assets</h3><span className="text-xs text-slate-500">{assets.length} records</span></div>
      {loading ? <p className="p-5 text-sm text-slate-500">Loading rights records…</p> : assets.length === 0 ? <p className="p-5 text-sm text-slate-500">No rights records yet. Register your original or licensed assets above.</p> : <div className="divide-y">{assets.map(asset=><article key={asset.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0"><p className="font-medium">{asset.title}</p><p className="mt-1 truncate text-xs text-slate-500">{asset.source_channel || asset.source_url || "Original / internal asset"}</p><p className="mt-1 text-xs text-slate-500">{asset.rights_status.replaceAll("_"," ")}</p></div>
        <div className="flex items-center gap-3">{asset.clearance.cleared ? <span className="text-xs font-medium text-emerald-700"><ShieldCheck size={15} className="mr-1 inline"/>Clearance passed</span> : <span title={asset.clearance.reason} className="text-xs font-medium text-amber-700"><ShieldAlert size={15} className="mr-1 inline"/>Blocked: {asset.clearance.reason}</span>}
          <select className="rounded-lg border p-2 text-xs" value={asset.rights_status} onChange={e=>void updateStatus(asset,e.target.value)} aria-label={"Change rights status for "+asset.title}>{["unknown","original","public_domain","creative_commons","permission_granted","licensed","blocked"].map(v=><option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}</select>
        </div>
      </article>)}</div>}
    </div>
  </section>;
}
