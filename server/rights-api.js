import { evaluateAssetRights } from "./rights.js";

const RIGHTS_STATUSES = new Set(["original", "public_domain", "creative_commons", "permission_granted", "licensed", "blocked", "unknown"]);
const ASSET_KINDS = new Set(["video", "audio", "image", "music", "script", "other"]);
const PLATFORMS = new Set(["youtube", "facebook", "instagram", "tiktok", "bilibili"]);

function cleanText(value, max = 500) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function optionalUrl(value) {
  const raw = cleanText(value, 2000);
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch { return null; }
}
function validateAsset(body, { creating = false } = {}) {
  const title = cleanText(body.title, 200);
  const rightsStatus = cleanText(body.rights_status || (creating ? "unknown" : ""), 40);
  const assetKind = cleanText(body.asset_kind || (creating ? "video" : ""), 20);
  const allowedPlatforms = Array.isArray(body.allowed_platforms)
    ? [...new Set(body.allowed_platforms.filter(value => PLATFORMS.has(value)))]
    : creating ? ["youtube"] : null;
  if (creating && !title) return { error: "Asset title is required." };
  if (rightsStatus && !RIGHTS_STATUSES.has(rightsStatus)) return { error: "Unsupported rights status." };
  if (assetKind && !ASSET_KINDS.has(assetKind)) return { error: "Unsupported asset kind." };
  if (Array.isArray(body.allowed_platforms) && allowedPlatforms.length !== body.allowed_platforms.length) return { error: "One or more platforms are unsupported." };
  const validUntil = body.valid_until ? new Date(body.valid_until) : null;
  if (body.valid_until && (!Number.isFinite(validUntil.getTime()))) return { error: "Rights expiry must be a valid date." };
  const sourceUrl = body.source_url ? optionalUrl(body.source_url) : null;
  const licenceUrl = body.licence_url ? optionalUrl(body.licence_url) : null;
  const permissionEvidenceUrl = body.permission_evidence_url ? optionalUrl(body.permission_evidence_url) : null;
  if ((body.source_url && !sourceUrl) || (body.licence_url && !licenceUrl) || (body.permission_evidence_url && !permissionEvidenceUrl)) return { error: "Source, licence and permission evidence links must use HTTPS." };
  return { value: {
    title: title || undefined,
    source_url: sourceUrl,
    source_channel: cleanText(body.source_channel, 200) || null,
    asset_kind: assetKind || undefined,
    rights_status: rightsStatus || undefined,
    licence_name: cleanText(body.licence_name, 200) || null,
    licence_url: licenceUrl,
    permission_evidence_url: permissionEvidenceUrl,
    attribution_text: cleanText(body.attribution_text, 2000) || null,
    allowed_platforms: allowedPlatforms,
    territory: cleanText(body.territory, 120) || null,
    valid_until: validUntil,
    rights_notes: cleanText(body.rights_notes, 4000) || null
  }};
}

export async function handleRightsApi({ req, res, url, pool, workspace, userId, send }) {
  if (url.pathname === "/rights/assets" && req.method === "GET") {
    const result = await pool.query(
      "SELECT id,title,source_url,source_channel,asset_kind,rights_status,licence_name,licence_url,permission_evidence_url,attribution_text,allowed_platforms,territory,valid_until,rights_notes,created_by,created_at,updated_at FROM public.source_assets WHERE workspace_id=$1 ORDER BY updated_at DESC LIMIT 300",
      [workspace.id]
    );
    return send(res, 200, { assets: result.rows.map(asset => ({ ...asset, clearance: evaluateAssetRights(asset, "youtube") })) });
  }
  if (url.pathname === "/rights/assets" && req.method === "POST") {
    const body = await readJson(req);
    const checked = validateAsset(body, { creating: true });
    if (checked.error) return send(res, 400, { error: checked.error });
    const asset = checked.value;
    const result = await pool.query(
      `INSERT INTO public.source_assets(workspace_id,title,source_url,source_channel,asset_kind,rights_status,licence_name,licence_url,permission_evidence_url,attribution_text,allowed_platforms,territory,valid_until,rights_notes,created_by)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
       RETURNING id,title,source_url,source_channel,asset_kind,rights_status,licence_name,licence_url,permission_evidence_url,attribution_text,allowed_platforms,territory,valid_until,rights_notes,created_by,created_at,updated_at`,
      [workspace.id,asset.title,asset.source_url,asset.source_channel,asset.asset_kind,asset.rights_status,asset.licence_name,asset.licence_url,asset.permission_evidence_url,asset.attribution_text,asset.allowed_platforms,asset.territory,asset.valid_until,asset.rights_notes,userId]
    );
    const created = result.rows[0];
    await pool.query(
      "INSERT INTO public.asset_rights_events(workspace_id,source_asset_id,event_type,actor_user_id,details) VALUES($1,$2,'created',$3,$4::jsonb)",
      [workspace.id,created.id,userId,JSON.stringify({ rights_status: created.rights_status })]
    );
    return send(res, 201, { asset: { ...created, clearance: evaluateAssetRights(created, "youtube") } });
  }
  const match = url.pathname.match(/^\/rights\/assets\/([0-9a-f-]{36})$/i);
  if (match && req.method === "PATCH") {
    const body = await readJson(req);
    const checked = validateAsset(body);
    if (checked.error) return send(res, 400, { error: checked.error });
    const patch = checked.value;
    const current = await pool.query("SELECT * FROM public.source_assets WHERE id=$1 AND workspace_id=$2", [match[1],workspace.id]);
    if (!current.rowCount) return send(res, 404, { error: "Rights asset not found." });
    const before = current.rows[0];
    const next = {
      title: patch.title ?? before.title, source_url: patch.source_url, source_channel: patch.source_channel,
      asset_kind: patch.asset_kind ?? before.asset_kind, rights_status: patch.rights_status ?? before.rights_status,
      licence_name: patch.licence_name, licence_url: patch.licence_url, permission_evidence_url: patch.permission_evidence_url,
      attribution_text: patch.attribution_text, allowed_platforms: patch.allowed_platforms ?? before.allowed_platforms,
      territory: patch.territory, valid_until: patch.valid_until, rights_notes: patch.rights_notes
    };
    const updated = await pool.query(
      `UPDATE public.source_assets SET title=$3,source_url=$4,source_channel=$5,asset_kind=$6,rights_status=$7,licence_name=$8,licence_url=$9,permission_evidence_url=$10,attribution_text=$11,allowed_platforms=$12,territory=$13,valid_until=$14,rights_notes=$15,updated_at=now()
       WHERE id=$1 AND workspace_id=$2
       RETURNING id,title,source_url,source_channel,asset_kind,rights_status,licence_name,licence_url,permission_evidence_url,attribution_text,allowed_platforms,territory,valid_until,rights_notes,created_by,created_at,updated_at`,
      [match[1],workspace.id,next.title,next.source_url,next.source_channel,next.asset_kind,next.rights_status,next.licence_name,next.licence_url,next.permission_evidence_url,next.attribution_text,next.allowed_platforms,next.territory,next.valid_until,next.rights_notes]
    );
    const changed = updated.rows[0];
    const eventType = changed.rights_status === "blocked" ? "blocked" : changed.rights_status !== before.rights_status ? "rights_changed" : "rights_reviewed";
    await pool.query(
      "INSERT INTO public.asset_rights_events(workspace_id,source_asset_id,event_type,actor_user_id,details) VALUES($1,$2,$3,$4,$5::jsonb)",
      [workspace.id,changed.id,eventType,userId,JSON.stringify({ previous_status: before.rights_status, rights_status: changed.rights_status })]
    );
    return send(res, 200, { asset: { ...changed, clearance: evaluateAssetRights(changed, "youtube") } });
  }
  const eventsMatch = url.pathname.match(/^\/rights\/assets\/([0-9a-f-]{36})\/events$/i);
  if (eventsMatch && req.method === "GET") {
    const result = await pool.query(
      "SELECT e.id,e.event_type,e.actor_user_id,e.details,e.created_at FROM public.asset_rights_events e JOIN public.source_assets a ON a.id=e.source_asset_id AND a.workspace_id=e.workspace_id WHERE e.source_asset_id=$1 AND e.workspace_id=$2 ORDER BY e.created_at DESC LIMIT 100",
      [eventsMatch[1],workspace.id]
    );
    return send(res, 200, { events: result.rows });
  }
  return null;
}

async function readJson(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1_000_000) throw new Error("Request body is too large.");
  }
  return raw ? JSON.parse(raw) : {};
}
