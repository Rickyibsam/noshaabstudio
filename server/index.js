import http from "node:http";
import { randomBytes, createHash, createCipheriv, createDecipheriv, timingSafeEqual } from "node:crypto";
import { Pool } from "pg";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { handleRightsApi } from "./rights-api.js";
import { assertAssetRightsCleared } from "./rights.js";

const PORT = Number(process.env.PORT || 10000);
const ORIGINS = new Set(["https://noshaabstudio.onrender.com", "http://localhost:5173"]);
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: true } : undefined
});
const jwksUrl = process.env.NEON_AUTH_JWKS_URL;
const issuer = process.env.NEON_AUTH_BASE_URL ? new URL(process.env.NEON_AUTH_BASE_URL).origin : "";
if (!process.env.DATABASE_URL || !jwksUrl || !issuer) throw new Error("DATABASE_URL, NEON_AUTH_JWKS_URL and NEON_AUTH_BASE_URL are required.");
const jwks = createRemoteJWKSet(new URL(jwksUrl));

function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}
function cors(req, res) {
  const origin = req.headers.origin || "";
  if (ORIGINS.has(origin)) res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization,Content-Type,X-Media-Metadata");
}
async function readBody(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1_000_000) throw new Error("Request body is too large.");
  }
  return raw ? JSON.parse(raw) : {};
}
async function readRawBody(req, maxBytes = 100 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw new Error("Media file exceeds the 100 MB upload limit.");
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks, total);
}
function workerAuthorized(req) {
  const configured = process.env.PRODUCTION_WORKER_TOKEN || "";
  const supplied = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!configured || !supplied) return false;
  const expected = Buffer.from(configured, "utf8");
  const actual = Buffer.from(supplied, "utf8");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

async function userFromRequest(req) {
  const value = req.headers.authorization || "";
  if (!value.toLowerCase().startsWith("bearer ")) return null;
  const token = value.slice(7).trim();
  const { payload } = await jwtVerify(token, jwks, { issuer });
  if (!payload.sub) return null;
  return String(payload.sub);
}
async function workspaceForUser(userId) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [userId]);
    let result = await client.query(
      "SELECT w.id, w.name, w.default_language FROM public.workspaces w JOIN public.workspace_members m ON m.workspace_id=w.id WHERE m.user_id=$1 ORDER BY w.created_at LIMIT 1",
      [userId]
    );
    if (!result.rowCount) {
      result = await client.query("INSERT INTO public.workspaces(name,default_language) VALUES($1,$2) RETURNING id,name,default_language", ["My Noshaabstudio Workspace", "en"]);
      await client.query("INSERT INTO public.workspace_members(workspace_id,user_id,role) VALUES($1,$2,'owner')", [result.rows[0].id, userId]);
    }
    await client.query("COMMIT");
    return result.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}

async function generateScript(body) {
  // OVHcloud AI Endpoints supports anonymous OpenAI-compatible inference.
  // Anonymous traffic is rate-limited; no API key, paid account, or billing
  // credential is used by this default provider.
  const endpoint = "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions";
  const model = "Qwen3.5-397B-A17B";
  const isBibleStory = String(body.genre || "").toLowerCase() === "bible story";
  const isKidsPoem = String(body.genre || "").toLowerCase() === "kids poems";
  const format = String(body.format || "Long-form").slice(0,40);
  const language = String(body.language || "English").slice(0,40);
  const prompt = [
    isBibleStory ? "Create a reverent, Scripture-faithful Protestant Bible story adaptation for a Christian audience. Do not invent or embellish biblical facts." : isKidsPoem ? "Create a completely original, delightful nursery rhyme or children’s poem for ages 2–8. Use simple age-appropriate vocabulary, clear rhythm, memorable end rhymes, repetition, a catchy chorus, playful actions, positive learning and a warm safe ending. Never imitate or reuse any known copyrighted nursery rhyme, melody, lyrics or character." : "Write an original, production-ready YouTube story script. Do not imitate living writers or reproduce copyrighted works.",
    "Return a complete, usable script with a compelling hook, character motivations, scene headings, visual direction, natural dialogue, narration, transitions and a satisfying ending.",
    "Title: " + String(body.title || "Untitled").slice(0,160),
    "Premise: " + String(body.premise || "").slice(0,6000),
    "Genre: " + String(body.genre || "Drama").slice(0,60),
    "Language: " + language + ". For English + Urdu, use fluent bilingual dialogue.",
    "Format: " + format,
    isKidsPoem ? "KIDS POEM PRODUCTION: Include 2–4 short verses, a repeatable chorus, optional call-and-response, suggested child-friendly actions, scene-by-scene visual prompts, narration timing, and an ORIGINAL background music brief (tempo, instruments, mood, intro/outro and sound effects). Keep it gentle, safe, educational and easy to sing. Do not include scary, violent or unsafe actions." : "",
    "Target scenes: " + Math.max(3,Math.min(12,Number(body.scenes)||5)),
    format.toLowerCase().includes("short") ? "Target 45–60 seconds with an immediate hook." : "Create a substantial long-form YouTube story with a complete beginning, middle and ending.",
    isBibleStory ? "STRICT BIBLE ACCURACY: Use only the supplied Protestant Bible book/chapter/verse passage. Preserve its sequence and meaning. Never invent events, characters, motives, dialogue, dates, places, miracles or quotations. Do not present paraphrase as a direct quotation. Clearly label imaginative visual staging. Mark uncertain or absent details [NOT STATED IN SCRIPTURE]. Add precise Scripture references and a final source checklist. Include a human-review warning." : "Use scene format: SCENE 01 — TITLE, VISUAL, NARRATION, DIALOGUE, AUDIO / TRANSITION."
  ].join("\n\n");
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: isBibleStory
          ? "You are a careful Protestant Bible story adaptation assistant. Biblical accuracy is more important than drama. Do not add anything unsupported by the cited passage."
          : "You are an expert original YouTube story writer and production script editor." },
        { role: "user", content: prompt }
      ],
      max_tokens: format.toLowerCase().includes("short") ? 1800 : 6500,
      temperature: isBibleStory ? 0.2 : 0.75
    }),
    signal: AbortSignal.timeout(120000)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 429) throw new Error("Free AI service is busy (rate limit). Please wait about one minute and try again.");
    throw new Error(result?.error?.message || result?.message || `Free AI script generation failed (${response.status}).`);
  }
  const script = result?.choices?.[0]?.message?.content;
  if (typeof script !== "string" || !script.trim()) throw new Error("Free AI service returned an empty script.");
  return { script: script.trim(), model: model + " (OVHcloud free anonymous endpoint)" };
}

async function generateYouTubeMetadata(body) {
  const endpoint = "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions";
  const model = "Qwen3.5-397B-A17B";
  const script = String(body.script || "").slice(0,30000);
  if (!script.trim()) throw new Error("A video script or transcript is required to generate YouTube metadata.");
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: "You are a YouTube SEO editor. Create accurate, compelling metadata for original content. Never invent facts, claims, sources, or chapter timestamps. Return valid JSON only." },
        { role: "user", content: [
          "Create YouTube metadata for this video.",
          "Language: " + String(body.language || "English").slice(0,40),
          "Video format: " + String(body.format || "Long-form").slice(0,40),
          "Current working title: " + String(body.title || "").slice(0,160),
          "Return JSON with exactly these keys: title (max 100 characters), description (max 5000 characters, useful summary and relevant credits/source note only if supported by script), tags (array of up to 30 concise tags, total 500 characters), hashtags (array of up to 5).",
          "Script/transcript:",
          script
        ].join("\n\n") }
      ],
      max_tokens: 1600,
      temperature: 0.45
    }),
    signal: AbortSignal.timeout(90000)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result?.error?.message || "Free AI metadata generation failed (" + response.status + ").");
  const raw = result?.choices?.[0]?.message?.content;
  if (typeof raw !== "string" || !raw.trim()) throw new Error("Free AI service returned empty metadata.");
  const cleaned = raw.trim().replace(/^\x60{3}(?:json)?\s*/i,"").replace(/\s*\x60{3}$/,"");
  let parsed;
  try { parsed = JSON.parse(cleaned); }
  catch { throw new Error("AI metadata was not valid JSON. Please retry generation."); }
  const title = String(parsed.title || "").trim().slice(0,100);
  const description = String(parsed.description || "").trim().slice(0,5000);
  const tags = Array.isArray(parsed.tags) ? parsed.tags.map(tag=>String(tag).trim()).filter(Boolean).slice(0,30) : [];
  const hashtags = Array.isArray(parsed.hashtags) ? parsed.hashtags.map(tag=>String(tag).trim()).filter(Boolean).slice(0,5) : [];
  if (!title) throw new Error("AI metadata did not include a valid video title.");
  if (tags.some(tag=>tag.length>100) || tags.reduce((sum,tag)=>sum+tag.length,0)>500) throw new Error("AI returned tags longer than YouTube supports. Please retry.");
  return { title, description, tags, hashtags, model };
}

function languageCode(value) {
  const v = String(value || "English").toLowerCase();
  return v.includes("urdu") && v.includes("english") ? "mixed" : v.includes("urdu") ? "ur" : "en";
}
function languageLabel(value) { return value === "ur" ? "Urdu" : value === "mixed" ? "English + Urdu" : "English"; }
function mapStory(row) {
  const script = typeof row.script_json === "string" ? row.script_json : (row.script_json?.text || "");
  return { id: row.id, title: row.title, language: languageLabel(row.language), status: String(row.status || "draft").replace(/^./, c => c.toUpperCase()), date: new Date(row.created_at).toLocaleDateString(), script, updatedAt: new Date(row.updated_at).getTime() };
}

const API_ORIGIN = process.env.PUBLIC_API_URL || "https://noshaabstudio-api.onrender.com";
const FRONTEND_ORIGIN = "https://noshaabstudio.onrender.com";
const TOKEN_KEY = process.env.TOKEN_ENCRYPTION_KEY || "";

function encryptCredentials(value) {
  if (!/^[a-f0-9]{64}$/i.test(TOKEN_KEY)) throw new Error("Token encryption is not configured.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(TOKEN_KEY, "hex"), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), encrypted.toString("base64url")].join(".");
}
function decryptCredentials(value) {
  if (!/^[a-f0-9]{64}$/i.test(TOKEN_KEY)) throw new Error("Token encryption is not configured.");
  const parts = String(value || "").split(".");
  if (parts.length !== 4 || parts[0] !== "v1") throw new Error("Stored account credentials have an unsupported format.");
  const decipher = createDecipheriv("aes-256-gcm", Buffer.from(TOKEN_KEY, "hex"), Buffer.from(parts[1], "base64url"));
  decipher.setAuthTag(Buffer.from(parts[2], "base64url"));
  const clear = Buffer.concat([decipher.update(Buffer.from(parts[3], "base64url")), decipher.final()]);
  return JSON.parse(clear.toString("utf8"));
}

async function youtubeAccessToken(integration) {
  const credentials = decryptCredentials(integration.credentials_encrypted);
  const expiresAt = integration.token_expires_at ? new Date(integration.token_expires_at).getTime() : 0;
  if (credentials.access_token && expiresAt > Date.now() + 60000) return credentials.access_token;
  if (!credentials.refresh_token) throw new Error("This YouTube account has no refresh token. Reconnect the account and grant offline access.");
  const cfg = oauthConfig("youtube");
  if (!cfg) throw new Error("YouTube OAuth credentials are not configured on the API service.");
  const response = await fetch(cfg.token, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      refresh_token: credentials.refresh_token,
      grant_type: "refresh_token"
    }),
    signal: AbortSignal.timeout(30000)
  });
  const tokens = await response.json().catch(() => ({}));
  if (!response.ok || !tokens.access_token) throw new Error(tokens.error_description || "YouTube access token refresh failed. Reconnect the channel.");
  const nextCredentials = { ...credentials, access_token: tokens.access_token, refresh_token: tokens.refresh_token || credentials.refresh_token };
  const expiresIn = Math.max(60, Number(tokens.expires_in) || 3600);
  await pool.query(
    "UPDATE public.integrations SET credentials_encrypted=$2,token_expires_at=$3,last_verified_at=now(),updated_at=now() WHERE id=$1",
    [integration.id, encryptCredentials(nextCredentials), new Date(Date.now() + expiresIn * 1000)]
  );
  return tokens.access_token;
}

async function uploadApprovedYouTubeReview(reviewId, workspaceId) {
  const result = await pool.query(
    `SELECT pr.*, ma.file_name, ma.mime_type, ma.file_size, ma.file_data,
            i.id AS integration_id, i.credentials_encrypted, i.token_expires_at
     FROM public.publish_reviews pr
     JOIN public.media_assets ma ON ma.id=pr.media_asset_id AND ma.workspace_id=pr.workspace_id
     JOIN public.integrations i ON i.id=pr.integration_id AND i.workspace_id=pr.workspace_id AND i.provider='youtube'
     WHERE pr.id=$1 AND pr.workspace_id=$2 AND pr.status='approved'`,
    [reviewId, workspaceId]
  );
  if (!result.rowCount) throw new Error("Approved publishing review, media asset, or YouTube account was not found.");
  const review = result.rows[0];
  if (!String(review.mime_type).startsWith("video/")) throw new Error("The selected media asset is not a video.");
  if (Number(review.file_size) < 1 || Number(review.file_size) > 100 * 1024 * 1024) throw new Error("YouTube upload asset must be between 1 byte and 100 MB for this publishing path.");
  const claim = await pool.query(
    "UPDATE public.publish_reviews SET status='uploading',upload_attempts=upload_attempts+1,updated_at=now(),failure_reason=NULL WHERE id=$1 AND workspace_id=$2 AND status='approved' RETURNING id",
    [reviewId, workspaceId]
  );
  if (!claim.rowCount) throw new Error("This publishing review is already being processed or is no longer approved.");
  try {
    const accessToken = await youtubeAccessToken({ id: review.integration_id, credentials_encrypted: review.credentials_encrypted, token_expires_at: review.token_expires_at });
    const bytes = Buffer.isBuffer(review.file_data) ? review.file_data : Buffer.from(review.file_data);
    const snippet = {
      title: review.title,
      description: review.description || "",
      tags: Array.isArray(review.tags) ? review.tags : [],
      ...(review.category_id ? { categoryId: review.category_id } : {})
    };
    const futureScheduled = review.scheduled_at && new Date(review.scheduled_at).getTime() > Date.now();
    const status = {
      privacyStatus: futureScheduled ? "private" : review.privacy_status,
      selfDeclaredMadeForKids: Boolean(review.made_for_kids),
      ...(futureScheduled ? { publishAt: new Date(review.scheduled_at).toISOString() } : {})
    };
    const init = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + accessToken,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": review.mime_type,
        "X-Upload-Content-Length": String(bytes.length)
      },
      body: JSON.stringify({ snippet, status }),
      signal: AbortSignal.timeout(30000)
    });
    const uploadUrl = init.headers.get("location");
    if (!init.ok || !uploadUrl) {
      const detail = await init.text().catch(() => "");
      throw new Error("YouTube upload session could not be created (" + init.status + "). " + detail.slice(0, 300));
    }
    const uploaded = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": review.mime_type, "Content-Length": String(bytes.length) },
      body: bytes,
      signal: AbortSignal.timeout(180000)
    });
    const uploadedData = await uploaded.json().catch(() => ({}));
    if (!uploaded.ok || !uploadedData.id) {
      const detail = uploadedData?.error?.message || "YouTube did not confirm the uploaded video.";
      throw new Error(detail);
    }
    const videoId = String(uploadedData.id);
    const publishedUrl = "https://www.youtube.com/watch?v=" + encodeURIComponent(videoId);
    const finalStatus = futureScheduled ? "scheduled" : "uploaded";
    await pool.query(
      "UPDATE public.publish_reviews SET status=$5,published_video_id=$3,published_url=$4,uploaded_at=now(),updated_at=now(),failure_reason=NULL WHERE id=$1 AND workspace_id=$2 AND status='uploading'",
      [reviewId, workspaceId, videoId, publishedUrl, finalStatus]
    );
    return { id: reviewId, status: finalStatus, published_video_id: videoId, published_url: publishedUrl };
  } catch (error) {
    const message = error instanceof Error ? error.message : "YouTube upload failed.";
    await pool.query(
      "UPDATE public.publish_reviews SET status='failed',failure_reason=$3,updated_at=now() WHERE id=$1 AND workspace_id=$2 AND status='uploading'",
      [reviewId, workspaceId, message.slice(0, 1000)]
    );
    throw error;
  }
}

function oauthConfig(provider) {
  if (provider === "youtube") {
    const clientId = process.env.YOUTUBE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.YOUTUBE_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET;
    return clientId && clientSecret ? {
    clientId, clientSecret,
    authorize: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token",
    redirect: API_ORIGIN + "/oauth/youtube/callback",
    scopes: ["https://www.googleapis.com/auth/youtube.readonly","https://www.googleapis.com/auth/youtube.upload","https://www.googleapis.com/auth/yt-analytics.readonly"]
    } : null;
  }
  if (provider === "tiktok") return process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET ? {
    clientId: process.env.TIKTOK_CLIENT_KEY, clientSecret: process.env.TIKTOK_CLIENT_SECRET,
    authorize: "https://www.tiktok.com/v2/auth/authorize/", token: "https://open.tiktokapis.com/v2/oauth/token/",
    redirect: API_ORIGIN + "/oauth/tiktok/callback", scopes: ["user.info.basic"]
  } : null;
  if (provider === "facebook" || provider === "instagram") return process.env.META_APP_ID && process.env.META_APP_SECRET ? {
    clientId: process.env.META_APP_ID, clientSecret: process.env.META_APP_SECRET,
    authorize: "https://www.facebook.com/" + (process.env.META_GRAPH_VERSION || "v24.0") + "/dialog/oauth",
    token: "https://graph.facebook.com/" + (process.env.META_GRAPH_VERSION || "v24.0") + "/oauth/access_token",
    redirect: API_ORIGIN + "/oauth/meta/callback",
    scopes: ["pages_show_list","pages_read_engagement","pages_manage_posts","instagram_basic","instagram_content_publish"]
  } : null;
  return null;
}
async function createOAuthState(userId, workspaceId, provider) {
  const state = randomBytes(32).toString("base64url");
  const hash = createHash("sha256").update(state).digest("hex");
  await pool.query(
    "INSERT INTO public.oauth_states(state_hash,user_id,workspace_id,provider,expires_at) VALUES($1,$2,$3,$4,now()+interval '10 minutes')",
    [hash,userId,workspaceId,provider]
  );
  return state;
}
async function consumeOAuthState(state, provider) {
  if (!state || state.length > 256) return null;
  const hash = createHash("sha256").update(state).digest("hex");
  const result = await pool.query(
    "UPDATE public.oauth_states SET consumed_at=now() WHERE state_hash=$1 AND provider=$2 AND consumed_at IS NULL AND expires_at>now() RETURNING user_id,workspace_id",
    [hash,provider]
  );
  return result.rows[0] || null;
}
async function saveConnectedAccount(workspaceId, provider, accountId, accountName, username, credentials, expiresIn, extra = {}) {
  const encrypted = encryptCredentials(credentials);
  const settings = { account_name: accountName || null, username: username || null, ...extra };
  await pool.query(
    "INSERT INTO public.integrations(workspace_id,provider,external_account_id,status,settings,credentials_encrypted,token_expires_at,last_verified_at,updated_at) VALUES($1,$2,$3,'connected',$4::jsonb,$5,$6,now(),now()) ON CONFLICT (workspace_id,provider,external_account_id) DO UPDATE SET status='connected',settings=EXCLUDED.settings,credentials_encrypted=EXCLUDED.credentials_encrypted,token_expires_at=EXCLUDED.token_expires_at,last_verified_at=now(),updated_at=now()",
    [workspaceId,provider,accountId,JSON.stringify(settings),encrypted,expiresIn ? new Date(Date.now()+Number(expiresIn)*1000) : null]
  );
}
async function handleYouTubeCallback(code, state) {
  const owner = await consumeOAuthState(state,"youtube");
  if (!owner) throw new Error("Authorization expired or invalid. Start the connection again.");
  const cfg = oauthConfig("youtube");
  if (!cfg) throw new Error("YouTube OAuth app credentials are not configured.");
  const tokenResponse = await fetch(cfg.token,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({code,client_id:cfg.clientId,client_secret:cfg.clientSecret,redirect_uri:cfg.redirect,grant_type:"authorization_code"})});
  const tokens = await tokenResponse.json().catch(()=>({}));
  if (!tokenResponse.ok || !tokens.access_token) throw new Error(tokens.error_description || "YouTube token exchange failed.");
  const channelResponse = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true",{headers:{Authorization:"Bearer "+tokens.access_token}});
  const channelData = await channelResponse.json().catch(()=>({}));
  if (!channelResponse.ok || !Array.isArray(channelData.items) || !channelData.items.length) throw new Error("No YouTube channel was returned for this Google account.");
  for (const channel of channelData.items) {
    let refreshToken = tokens.refresh_token || null;
    if (!refreshToken) {
      const existing = await pool.query(
        "SELECT credentials_encrypted FROM public.integrations WHERE workspace_id=$1 AND provider='youtube' AND external_account_id=$2",
        [owner.workspace_id,channel.id]
      );
      if (existing.rowCount) {
        try { refreshToken = decryptCredentials(existing.rows[0].credentials_encrypted).refresh_token || null; }
        catch { refreshToken = null; }
      }
    }
    await saveConnectedAccount(owner.workspace_id,"youtube",channel.id,channel.snippet?.title || "YouTube channel",channel.snippet?.customUrl || null,{access_token:tokens.access_token,refresh_token:refreshToken,scope:tokens.scope || cfg.scopes.join(" ")},tokens.expires_in,{channel_title:channel.snippet?.title || null});
  }
}
async function handleMetaCallback(code, state) {
  const owner = await consumeOAuthState(state,"facebook");
  if (!owner) throw new Error("Authorization expired or invalid. Start the connection again.");
  const cfg = oauthConfig("facebook");
  if (!cfg) throw new Error("Meta OAuth app credentials are not configured.");
  const tokenUrl = new URL(cfg.token);
  tokenUrl.search = new URLSearchParams({client_id:cfg.clientId,client_secret:cfg.clientSecret,redirect_uri:cfg.redirect,code}).toString();
  const shortResponse = await fetch(tokenUrl);
  const shortTokens = await shortResponse.json().catch(()=>({}));
  if (!shortResponse.ok || !shortTokens.access_token) throw new Error(shortTokens.error?.message || "Meta token exchange failed.");
  const longUrl = new URL(cfg.token);
  longUrl.search = new URLSearchParams({grant_type:"fb_exchange_token",client_id:cfg.clientId,client_secret:cfg.clientSecret,fb_exchange_token:shortTokens.access_token}).toString();
  const longResponse = await fetch(longUrl);
  const tokens = await longResponse.json().catch(()=>shortTokens);
  const accessToken = tokens.access_token || shortTokens.access_token;
  const graph = "https://graph.facebook.com/" + (process.env.META_GRAPH_VERSION || "v24.0");
  const pagesResponse = await fetch(graph+"/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}&access_token="+encodeURIComponent(accessToken));
  const pagesData = await pagesResponse.json().catch(()=>({}));
  if (!pagesResponse.ok || !Array.isArray(pagesData.data)) throw new Error(pagesData.error?.message || "Could not retrieve Facebook Pages. Check requested Meta permissions.");
  for (const page of pagesData.data) {
    if (page.access_token) await saveConnectedAccount(owner.workspace_id,"facebook",page.id,page.name || "Facebook Page",null,{access_token:page.access_token,user_access_token:accessToken},tokens.expires_in,{});
    const ig = page.instagram_business_account;
    if (ig?.id) await saveConnectedAccount(owner.workspace_id,"instagram",ig.id,ig.username || "Instagram Professional account",ig.username || null,{access_token:page.access_token || accessToken,user_access_token:accessToken,page_id:page.id},tokens.expires_in,{});
  }
  if (!pagesData.data.length) throw new Error("No managed Facebook Pages were found. Instagram must be a Professional account linked to a Facebook Page.");
}

async function handleTikTokCallback(code, state) {
  const owner = await consumeOAuthState(state,"tiktok");
  if (!owner) throw new Error("Authorization expired or invalid. Start the connection again.");
  const cfg = oauthConfig("tiktok");
  if (!cfg) throw new Error("TikTok Login Kit credentials are not configured.");
  const tokenResponse = await fetch(cfg.token,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_key:cfg.clientId,client_secret:cfg.clientSecret,code,grant_type:"authorization_code",redirect_uri:cfg.redirect})});
  const tokenData = await tokenResponse.json().catch(()=>({}));
  if (!tokenResponse.ok || tokenData?.error || !tokenData?.data?.access_token) throw new Error(tokenData?.error_description || tokenData?.data?.description || "TikTok token exchange failed.");
  const tokens = tokenData.data;
  const profileResponse = await fetch("https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url",{headers:{Authorization:"Bearer "+tokens.access_token}});
  const profileData = await profileResponse.json().catch(()=>({}));
  const profile = profileData?.data?.user;
  if (!profileResponse.ok || !profile?.open_id) throw new Error(profileData?.error?.message || "Could not retrieve the TikTok profile. Check user.info.basic approval.");
  await saveConnectedAccount(owner.workspace_id,"tiktok",profile.open_id,profile.display_name || "TikTok account",null,{access_token:tokens.access_token,refresh_token:tokens.refresh_token || null,open_id:profile.open_id,scope:tokens.scope || "user.info.basic"},tokens.expires_in,{avatar_url:profile.avatar_url || null});
}


async function kaggleMcpPost(payload, sessionId = "") {
  const headers = {
    "Content-Type": "application/json",
    "Accept": "application/json, text/event-stream",
    "Authorization": "Bearer " + process.env.KAGGLE_API_TOKEN
  };
  if (sessionId) headers["MCP-Session-Id"] = sessionId;
  const response = await fetch("https://www.kaggle.com/mcp", {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000)
  });
  const raw = await response.text();
  let parsed = null;
  if (raw) {
    const eventData = raw.split("\n").filter(line => line.startsWith("data:")).map(line => line.slice(5).trim()).filter(Boolean);
    const candidates = eventData.length ? eventData : [raw];
    for (const candidate of candidates) {
      try { parsed = JSON.parse(candidate); } catch { /* Ignore non-JSON SSE frames. */ }
    }
  }
  return { response, parsed };
}

async function checkKaggleConnection() {
  if (!process.env.KAGGLE_API_TOKEN) return { configured: false, connected: false, status: "not_configured" };
  try {
    const check = await kaggleMcpPost({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "search_notebooks",
        arguments: { request: { group: "PROFILE", pageSize: 1 } }
      }
    });
    const result = check.parsed?.result;
    const hasToolPayload = Array.isArray(result?.content) || (result?.structuredContent !== null && typeof result?.structuredContent === "object");
    if (!check.response.ok || !check.parsed || check.parsed?.error || !result || result.isError || !hasToolPayload) {
      const statusCode = check.response.status;
      return { configured: true, connected: false, status: statusCode === 401 || statusCode === 403 ? "unauthorized" : "check_failed" };
    }
    return { configured: true, connected: true, status: "connected", checkedAt: new Date().toISOString() };
  } catch {
    return { configured: true, connected: false, status: "unreachable" };
  }
}

async function handler(req, res) {
  cors(req, res);
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  const url = new URL(req.url, "http://localhost");
  if (req.method === "GET" && url.pathname === "/") {
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#101820"><title>Noshaab Studio API</title>
<style>
:root{color-scheme:dark;font-family:Inter,system-ui,-apple-system,Segoe UI,sans-serif;background:#0b1118;color:#f5f1e8}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(ellipse at 50% 0,#273442 0,#0b1118 62%)}
main{width:min(100%,680px);border:1px solid #665333;border-radius:22px;padding:34px;background:#111a23;box-shadow:0 24px 80px #0008}
.brand{display:flex;align-items:center;gap:14px;margin-bottom:30px}.mark{width:54px;height:54px;border:1px solid #c5a059;border-radius:15px;display:grid;place-items:center;color:#e3c27d;font-family:Georgia,serif;font-size:25px}
.eyebrow{color:#c5a059;letter-spacing:.18em;font-size:11px;font-weight:700}.muted{color:#aab3bd;line-height:1.65}h1{font-size:clamp(28px,6vw,42px);margin:8px 0 12px}.status{display:flex;align-items:center;gap:10px;border:1px solid #344b42;background:#14251f;padding:14px 16px;border-radius:12px;margin:26px 0}.dot{width:9px;height:9px;border-radius:50%;background:#54d69a;box-shadow:0 0 14px #54d69a}.links{display:flex;gap:12px;flex-wrap:wrap;margin-top:24px}a{color:#101820;background:#c5a059;text-decoration:none;font-weight:700;padding:12px 17px;border-radius:9px}a.secondary{background:#202d38;color:#eee;border:1px solid #43505b}footer{border-top:1px solid #2c3741;margin-top:30px;padding-top:18px;color:#87939e;font-size:12px}
</style></head>
<body><main><div class="brand"><div class="mark">NS</div><div><div class="eyebrow">NOSHAAB AI RESEARCH LAB</div><strong>NOSHAAB STUDIO</strong></div></div>
<div class="eyebrow">BACKEND SERVICE</div><h1>API service is running.</h1>
<p class="muted">This endpoint provides secure services for the Noshaab Studio application. Private API routes require a signed-in session. Opening this status page does not require signing in.</p>
<div class="status"><span class="dot"></span><strong>Service endpoint reachable</strong></div>
<p class="muted">For a database connectivity check, use the health endpoint. Application features are available through the Studio website after sign-in.</p>
<div class="links"><a href="https://noshaabstudio.onrender.com/">Open Noshaab Studio</a><a class="secondary" href="/health">Check API health</a></div>
<footer>OIKOS / NOSHAAB TECH · Secure API · Private routes remain protected</footer></main></body></html>`;
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    return res.end(html);
  }
  if (req.method === "GET" && url.pathname === "/health") {
    try { await pool.query("SELECT 1"); return send(res, 200, { ok: true, service: "noshaabstudio-api" }); }
    catch { return send(res, 503, { ok: false, error: "Database unavailable" }); }
  }
  if (req.method === "GET" && url.pathname.startsWith("/oauth/")) {
    const match = url.pathname.match(/^\/oauth\/(youtube|meta|tiktok)\/callback$/);
    if (!match) return send(res,404,{error:"OAuth callback not found."});
    const provider = match[1] === "meta" ? "facebook" : match[1] === "tiktok" ? "tiktok" : "youtube";
    if (url.searchParams.get("error")) return res.writeHead(302,{Location:FRONTEND_ORIGIN+"/?oauth_error="+encodeURIComponent(url.searchParams.get("error_description") || url.searchParams.get("error"))}).end();
    try {
      const code = url.searchParams.get("code") || "";
      const state = url.searchParams.get("state") || "";
      if (!code) throw new Error("The platform did not return an authorization code.");
      if (provider === "youtube") await handleYouTubeCallback(code,state);
      else if (provider === "tiktok") await handleTikTokCallback(code,state);
      else await handleMetaCallback(code,state);
      return res.writeHead(302,{Location:FRONTEND_ORIGIN+"/?connected="+provider}).end();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Social account authorization failed.";
      return res.writeHead(302,{Location:FRONTEND_ORIGIN+"/?oauth_error="+encodeURIComponent(message.slice(0,180))}).end();
    }
  }
  // Dedicated worker authentication: this secret is never exposed to browser clients.
  if (url.pathname === "/internal/production/jobs/auth-check") {
    if (req.method !== "GET") return send(res, 405, { error: "Method not allowed." });
    if (!workerAuthorized(req)) return send(res, 401, { error: "Worker authentication failed." });
    return send(res, 200, { authenticated: true, message: "Production worker token accepted." });
  }
  if (url.pathname.startsWith("/internal/production/jobs")) {
    if (!workerAuthorized(req)) return send(res, 401, { error: "Worker authentication failed." });
    try {
      if (req.method === "POST" && url.pathname === "/internal/production/jobs/claim") {
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          await client.query("UPDATE public.production_jobs SET status='queued',progress=0,error_message='Worker lease expired; returned to queue.',updated_at=now() WHERE status='running' AND updated_at < now()-interval '4 hours'");
          const claimed = await client.query(
            `WITH next_job AS (
              SELECT j.id FROM public.production_jobs j
              WHERE j.status='queued' AND j.job_type = ANY($1::text[])
              ORDER BY j.created_at LIMIT 1 FOR UPDATE SKIP LOCKED
            )
            UPDATE public.production_jobs j
            SET status='running', progress=1, error_message=NULL, updated_at=now()
            FROM next_job n, public.stories s
            WHERE j.id=n.id AND s.id=j.story_id
            RETURNING j.id,j.story_id,j.job_type,j.status,j.progress,s.title,s.language,s.script_json`,
            [["shorts","long_video","visuals","voice","thumbnail"]]
          );
          await client.query("COMMIT");
          if (!claimed.rowCount) return send(res,200,{job:null,message:"No supported queued jobs."});
          const row=claimed.rows[0];
          const script=typeof row.script_json==="string"?row.script_json:JSON.stringify(row.script_json||{});
          return send(res,200,{job:{id:row.id,story_id:row.story_id,job_type:row.job_type,status:row.status,progress:row.progress,title:row.title,language:row.language,script}});
        } catch(error) { await client.query("ROLLBACK"); throw error; }
        finally { client.release(); }
      }
      const mediaMatch=url.pathname.match(/^\/internal\/production\/jobs\/([0-9a-f-]{36})\/media$/i);
      if (req.method==="POST" && mediaMatch) {
        const contentType=String(req.headers["content-type"]||"application/octet-stream").split(";")[0].trim().toLowerCase();
        const allowedMime=new Set(["video/mp4","video/webm","audio/mpeg","audio/wav","image/png","image/jpeg","image/webp"]);
        if(!allowedMime.has(contentType)) return send(res,415,{error:"Unsupported media type."});
        const encodedMetadata=String(req.headers["x-media-metadata"]||"");
        if(encodedMetadata.length>16000) return send(res,400,{error:"Media validation metadata is too large."});
        let workerMetadata={};
        if(encodedMetadata) {
          try { workerMetadata=JSON.parse(Buffer.from(encodedMetadata,"base64url").toString("utf8")); }
          catch { return send(res,400,{error:"Media validation metadata is invalid."}); }
        }
        const bytes=await readRawBody(req);
        if(bytes.length<1) return send(res,400,{error:"Media file is empty."});
        const fileName=String(req.headers["x-file-name"]||"generated-media").replace(/[^a-zA-Z0-9._-]/g,"_").slice(0,180);
        const client=await pool.connect();
        try {
          await client.query("BEGIN");
          const job=await client.query("SELECT j.id,j.story_id,j.job_type,s.workspace_id FROM public.production_jobs j JOIN public.stories s ON s.id=j.story_id WHERE j.id=$1 AND j.status='running'",[mediaMatch[1]]);
          if(!job.rowCount){await client.query("ROLLBACK");return send(res,404,{error:"Running production job not found."});}
          const row=job.rows[0];
          const validation=workerMetadata && typeof workerMetadata.validation==="object" ? workerMetadata.validation : null;
          if(["shorts","long_video"].includes(row.job_type)) {
            const duration=Number(validation?.duration), width=Number(validation?.width), height=Number(validation?.height);
            const expected=row.job_type==="shorts" ? [1080,1920] : [1920,1080];
            if(!validation || validation.has_audio!==true || !Number.isFinite(duration) || duration<=0 || width!==expected[0] || height!==expected[1]) {
              await client.query("ROLLBACK");
              return send(res,422,{error:"Final video failed server-side quality metadata checks. Shorts require 1080x1920; long videos require 1920x1080 and an audio stream."});
            }
          }
          const safeMetadata={
            source:"kaggle-worker",
            ...(typeof workerMetadata.format==="string" ? {format:workerMetadata.format.slice(0,40)} : {}),
            ...(typeof workerMetadata.language==="string" ? {language:workerMetadata.language.slice(0,20)} : {}),
            ...(validation ? {validation:{
              duration:Number(validation.duration),
              width:Number(validation.width),
              height:Number(validation.height),
              video_codec:String(validation.video_codec||"").slice(0,40),
              audio_codec:String(validation.audio_codec||"").slice(0,40),
              has_audio:validation.has_audio===true
            }} : {})
          };
          const inserted=await client.query(
            "INSERT INTO public.media_assets(workspace_id,story_id,job_id,file_name,mime_type,file_size,file_data,metadata) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb) RETURNING id,file_name,mime_type,file_size,created_at",
            [row.workspace_id,row.story_id,row.id,fileName,contentType,bytes.length,bytes,JSON.stringify(safeMetadata)]
          );
          const assetKind=contentType.startsWith("video/")?"video":contentType.startsWith("audio/")?"audio":"image";
          const rights=await client.query(
            "INSERT INTO public.source_assets(workspace_id,title,source_channel,asset_kind,rights_status,allowed_platforms,rights_notes,created_by) VALUES($1,$2,'NOSHAAB Studio generated output',$3,'unknown',ARRAY['youtube']::text[],'Generated media requires a rights-owner review before export or publishing.','production-worker') RETURNING id",
            [row.workspace_id,fileName,assetKind]
          );
          await client.query("UPDATE public.media_assets SET source_asset_id=$2 WHERE id=$1",[inserted.rows[0].id,rights.rows[0].id]);
          await client.query(
            "INSERT INTO public.asset_rights_events(workspace_id,source_asset_id,event_type,details) VALUES($1,$2,'created',$3::jsonb)",
            [row.workspace_id,rights.rows[0].id,JSON.stringify({media_asset_id:inserted.rows[0].id,source:"production-worker"})]
          );
          await client.query("COMMIT");
          return send(res,201,{media:{...inserted.rows[0],source_asset_id:rights.rows[0].id,rights_status:"unknown",rights_cleared:false}});
        } catch(error) {await client.query("ROLLBACK");throw error;}
        finally {client.release();}
      }
      const progressMatch=url.pathname.match(/^\/internal\/production\/jobs\/([0-9a-f-]{36})\/progress$/i);
      if (req.method==="POST" && progressMatch) {
        const body=await readBody(req);
        const status=String(body.status||"running"), progress=Number(body.progress);
        if (!["running","completed","failed"].includes(status)||!Number.isInteger(progress)||progress<0||progress>100) return send(res,400,{error:"Valid status and integer progress from 0 to 100 are required."});
        if(status==="completed"&&progress!==100) return send(res,400,{error:"Completed jobs must report 100 percent progress."});
        const errorMessage=status==="failed"?String(body.error_message||"Worker failed to generate this video.").slice(0,1000):null;
        const client=await pool.connect();
        try {
          await client.query("BEGIN");
          const updated=await client.query(
            "UPDATE public.production_jobs SET status=$2,progress=$3,error_message=$4,updated_at=now() WHERE id=$1 AND status='running' RETURNING id,story_id,status,progress,error_message",
            [progressMatch[1],status,progress,errorMessage]
          );
          if(updated.rowCount) {
            const storyId=updated.rows[0].story_id;
            let storyStatus="producing";
            if(status!=="running") {
              const state=await client.query(
                `SELECT
                  CASE
                    WHEN EXISTS (SELECT 1 FROM public.production_jobs WHERE story_id=$1 AND status IN ('queued','running')) THEN 'producing'
                    WHEN EXISTS (SELECT 1 FROM public.production_jobs WHERE story_id=$1 AND status IN ('failed','cancelled')) THEN 'draft'
                    ELSE 'ready'
                  END AS story_status`,
                [storyId]
              );
              storyStatus=state.rows[0].story_status;
            }
            await client.query("UPDATE public.stories SET status=$2,updated_at=now() WHERE id=$1",[storyId,storyStatus]);
          }
          await client.query("COMMIT");
          return updated.rowCount?send(res,200,{job:updated.rows[0]}):send(res,404,{error:"Running job not found."});
        } catch(error) { await client.query("ROLLBACK"); throw error; }
        finally { client.release(); }
      }
      return send(res,404,{error:"Worker route not found."});
    } catch(error) {
      console.error("Production worker request failed:",error instanceof Error?error.message:"unknown error");
      return send(res,500,{error:"Worker request could not be completed."});
    }
  }
  let userId;
  try { userId = await userFromRequest(req); }
  catch { return send(res, 401, { error: "Unauthorized. Please sign in again." }); }
  if (!userId) return send(res, 401, { error: "Unauthorized. Please sign in again." });
  if (req.method === "GET" && url.pathname === "/kaggle/status") {
    const status = await checkKaggleConnection();
    return send(res, status.status === "connected" || status.status === "not_configured" ? 200 : 503, status);
  }
  try {
    if (req.method === "POST" && url.pathname === "/generate") {
      const body = await readBody(req);
      if (!String(body.premise || "").trim()) return send(res, 400, { error: "Please enter a story premise." });
      try {
        const generated = await generateScript(body);
        return send(res, 200, generated);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Free AI generation failed.";
        return send(res, 503, { error: message });
      }
    }
    if (req.method === "POST" && url.pathname === "/generate/youtube-metadata") {
      const body = await readBody(req);
      try {
        return send(res,200,{metadata:await generateYouTubeMetadata(body)});
      } catch (error) {
        return send(res,503,{error:error instanceof Error?error.message:"AI metadata generation failed."});
      }
    }
    const workspace = await workspaceForUser(userId);
    const rightsResponse = await handleRightsApi({ req, res, url, pool, workspace, userId, send });
    if (rightsResponse !== null) return rightsResponse;
    if (req.method === "GET" && url.pathname === "/media") {
      const result=await pool.query(
        "SELECT m.id,m.story_id,m.job_id,m.file_name,m.mime_type,m.file_size,m.metadata,m.created_at,m.source_asset_id,a.rights_status,COALESCE(public.noshaab_asset_rights_cleared(m.workspace_id,m.source_asset_id,'youtube'),false) AS rights_cleared FROM public.media_assets m LEFT JOIN public.source_assets a ON a.id=m.source_asset_id AND a.workspace_id=m.workspace_id WHERE m.workspace_id=$1 ORDER BY m.created_at DESC LIMIT 200",
        [workspace.id]
      );
      return send(res,200,{media:result.rows.map(row=>({...row,download_url:row.rights_cleared?API_ORIGIN+"/media/"+row.id:null}))});
    }
    const shortsExportMatch=url.pathname.match(/^\/media\/([0-9a-f-]{36})\/shorts$/i);
    if(req.method==="POST" && shortsExportMatch) {
      const contentType=String(req.headers["content-type"]||"").split(";")[0].trim().toLowerCase();
      if(!["video/webm","video/mp4"].includes(contentType)) return send(res,415,{error:"Shorts export must be MP4 or WebM."});
      let metadata={};
      try { metadata=JSON.parse(Buffer.from(String(req.headers["x-media-metadata"]||""),"base64url").toString("utf8")); }
      catch { return send(res,400,{error:"Shorts validation metadata is missing or invalid."}); }
      const validation=metadata.validation||{};
      const duration=Number(validation.duration),width=Number(validation.width),height=Number(validation.height);
      if(width!==1080||height!==1920||!Number.isFinite(duration)||duration<1||duration>180||validation.has_audio!==true)
        return send(res,422,{error:"Shorts must be vertical 1080x1920, 1–180 seconds, with an audio stream."});
      const bytes=await readRawBody(req,100*1024*1024);
      if(bytes.length<1024) return send(res,400,{error:"Shorts file is empty or invalid."});
      const client=await pool.connect();
      try {
        await client.query("BEGIN");
        const source=await client.query(
          "SELECT m.id,m.story_id,m.source_asset_id,a.rights_status FROM public.media_assets m JOIN public.source_assets a ON a.id=m.source_asset_id AND a.workspace_id=m.workspace_id WHERE m.id=$1 AND m.workspace_id=$2 AND public.noshaab_asset_rights_cleared(m.workspace_id,m.source_asset_id,'youtube')=true FOR UPDATE OF m",
          [shortsExportMatch[1],workspace.id]
        );
        if(!source.rowCount){await client.query("ROLLBACK");return send(res,403,{error:"Shorts export blocked: the source media has no currently cleared YouTube rights record."});}
        const row=source.rows[0];
        const fileName="shorts-"+row.id+"-"+Date.now()+".webm";
        const inserted=await client.query(
          "INSERT INTO public.media_assets(workspace_id,story_id,job_id,file_name,mime_type,file_size,file_data,metadata,source_asset_id) VALUES($1,$2,NULL,$3,$4,$5,$6,$7::jsonb,$8) RETURNING id,file_name,mime_type,file_size,created_at,source_asset_id",
          [workspace.id,row.story_id,fileName,contentType,bytes.length,bytes,JSON.stringify({source:"browser-shorts-editor",source_media_id:row.id,validation:{duration,width,height,has_audio:true}}),row.source_asset_id]
        );
        await client.query(
          "INSERT INTO public.asset_rights_events(workspace_id,source_asset_id,event_type,actor_user_id,details) VALUES($1,$2,'used_in_export',$3,$4::jsonb)",
          [workspace.id,row.source_asset_id,userId,JSON.stringify({source_media_id:row.id,export_media_id:inserted.rows[0].id,duration})]
        );
        await client.query("COMMIT");
        return send(res,201,{media:{...inserted.rows[0],rights_status:row.rights_status,rights_cleared:true,download_url:API_ORIGIN+"/media/"+inserted.rows[0].id}});
      } catch(error){await client.query("ROLLBACK");throw error;}
      finally{client.release();}
    }
    const mediaRightsMatch=url.pathname.match(/^\/media\/([0-9a-f-]{36})\/rights$/i);
    if(req.method==="PATCH" && mediaRightsMatch) {
      const body=await readBody(req);
      const sourceAssetId=String(body.source_asset_id||"");
      if(!/^[0-9a-f-]{36}$/i.test(sourceAssetId)) return send(res,400,{error:"A valid source_asset_id is required."});
      const client=await pool.connect();
      try {
        await client.query("BEGIN");
        const asset=await client.query("SELECT id FROM public.source_assets WHERE id=$1 AND workspace_id=$2",[sourceAssetId,workspace.id]);
        if(!asset.rowCount){await client.query("ROLLBACK");return send(res,404,{error:"Rights record not found in this workspace."});}
        const updated=await client.query("UPDATE public.media_assets SET source_asset_id=$3 WHERE id=$1 AND workspace_id=$2 RETURNING id,source_asset_id",[mediaRightsMatch[1],workspace.id,sourceAssetId]);
        if(!updated.rowCount){await client.query("ROLLBACK");return send(res,404,{error:"Media asset not found."});}
        await client.query("INSERT INTO public.asset_rights_events(workspace_id,source_asset_id,event_type,actor_user_id,details) VALUES($1,$2,'rights_reviewed',$3,$4::jsonb)",[workspace.id,sourceAssetId,userId,JSON.stringify({media_asset_id:updated.rows[0].id,action:"linked_to_media"})]);
        await client.query("COMMIT");
        return send(res,200,{media:updated.rows[0]});
      } catch(error){await client.query("ROLLBACK");throw error;}
      finally{client.release();}
    }
    const mediaDownloadMatch=url.pathname.match(/^\/media\/([0-9a-f-]{36})$/i);
    if(req.method==="GET" && mediaDownloadMatch) {
      const result=await pool.query(
        "SELECT m.file_name,m.mime_type,m.file_size,m.file_data,m.source_asset_id,a.rights_status,COALESCE(public.noshaab_asset_rights_cleared(m.workspace_id,m.source_asset_id,'youtube'),false) AS rights_cleared FROM public.media_assets m LEFT JOIN public.source_assets a ON a.id=m.source_asset_id AND a.workspace_id=m.workspace_id WHERE m.id=$1 AND m.workspace_id=$2",
        [mediaDownloadMatch[1],workspace.id]
      );
      if(!result.rowCount) return send(res,404,{error:"Media asset not found."});
      const media=result.rows[0];
      if(media.rights_cleared!==true) return send(res,403,{error:"Export blocked: link this media to a valid rights record and complete the Rights Desk review first.",source_asset_id:media.source_asset_id||null,rights_status:media.rights_status||"unknown"});
      res.writeHead(200,{"Content-Type":media.mime_type,"Content-Length":String(media.file_size),"Content-Disposition":'inline; filename="'+String(media.file_name).replace(/["\\\\\\r\\n]/g,"_")+'"',"Cache-Control":"private, no-store"});
      return res.end(media.file_data);
    }
    if (req.method === "GET" && url.pathname === "/production/jobs") {
      const result = await pool.query(
        "SELECT j.id,j.story_id,s.title AS story_title,j.job_type,j.status,j.progress,j.error_message,j.created_at,j.updated_at FROM public.production_jobs j JOIN public.stories s ON s.id=j.story_id WHERE s.workspace_id=$1 ORDER BY j.created_at DESC LIMIT 100",
        [workspace.id]
      );
      return send(res,200,{jobs:result.rows});
    }
    if (req.method === "POST" && url.pathname === "/production/jobs") {
      const body = await readBody(req);
      const storyId = String(body.story_id || "");
      const jobType = String(body.job_type || "");
      const allowedTypes = new Set(["voice","visuals","long_video","shorts","thumbnail","publish"]);
      if (!/^[0-9a-f-]{36}$/i.test(storyId)) return send(res,400,{error:"A valid story_id is required."});
      if (!allowedTypes.has(jobType)) return send(res,400,{error:"Unsupported production job type."});
      const story = await pool.query("SELECT id FROM public.stories WHERE id=$1 AND workspace_id=$2",[storyId,workspace.id]);
      if (!story.rowCount) return send(res,404,{error:"Story not found in this workspace."});
      const result = await pool.query(
        "INSERT INTO public.production_jobs(story_id,job_type,status,progress) VALUES($1,$2,'queued',0) RETURNING id,story_id,job_type,status,progress,error_message,created_at,updated_at",
        [storyId,jobType]
      );
      await pool.query("UPDATE public.stories SET status='producing',updated_at=now() WHERE id=$1 AND workspace_id=$2 AND status IN ('draft','approved')",[storyId,workspace.id]);
      return send(res,201,{job:result.rows[0]});
    }
    const productionJobMatch = url.pathname.match(/^\/production\/jobs\/([0-9a-f-]{36})$/i);
    if (productionJobMatch && req.method === "GET") {
      const result = await pool.query(
        "SELECT j.id,j.story_id,s.title AS story_title,j.job_type,j.status,j.progress,j.error_message,j.created_at,j.updated_at FROM public.production_jobs j JOIN public.stories s ON s.id=j.story_id WHERE j.id=$1 AND s.workspace_id=$2",
        [productionJobMatch[1],workspace.id]
      );
      return result.rowCount ? send(res,200,{job:result.rows[0]}) : send(res,404,{error:"Production job not found."});
    }
    const productionJobCancelMatch = url.pathname.match(/^\/production\/jobs\/([0-9a-f-]{36})\/cancel$/i);
    if (productionJobCancelMatch && req.method === "POST") {
      const result = await pool.query(
        "UPDATE public.production_jobs j SET status='cancelled',updated_at=now() FROM public.stories s WHERE j.story_id=s.id AND j.id=$1 AND s.workspace_id=$2 AND j.status='queued' RETURNING j.id,j.story_id,j.job_type,j.status,j.progress,j.updated_at",
        [productionJobCancelMatch[1],workspace.id]
      );
      return result.rowCount ? send(res,200,{job:result.rows[0]}) : send(res,409,{error:"Job cannot be cancelled because it is not queued or was not found."});
    }
    const connectMatch = url.pathname.match(/^\/integrations\/([a-z]+)\/connect$/);
    if (req.method === "POST" && connectMatch) {
      const provider = connectMatch[1];
      if (!["youtube","facebook","instagram","bilibili","tiktok"].includes(provider)) return send(res,400,{error:"Unsupported platform."});
      if (provider === "bilibili") return send(res,503,{error:"Bilibili requires an approved Open Platform application and its authorized OAuth credentials. Add those after platform approval."});
      const cfg = oauthConfig(provider);
      if (!cfg) return send(res,503,{error:provider==="youtube"?"Add YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET to the API service.":provider==="tiktok"?"Add TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET to the API service.":"Add META_APP_ID and META_APP_SECRET to the API service."});
      const state = await createOAuthState(userId,workspace.id,provider==="instagram"?"facebook":provider);
      const authUrl = new URL(cfg.authorize);
      authUrl.search = new URLSearchParams({
        ...(provider==="tiktok"?{client_key:cfg.clientId}:{client_id:cfg.clientId}),response_type:"code",redirect_uri:cfg.redirect,scope:cfg.scopes.join(provider==="youtube"?" ":",") ,
        state, ...(provider==="youtube"?{access_type:"offline",include_granted_scopes:"true",prompt:"consent"}:{})
      }).toString();
      return send(res,200,{authorization_url:authUrl.toString()});
    }
    if (req.method === "GET" && url.pathname === "/integrations") {
      const result = await pool.query(
        "SELECT id,provider,external_account_id,status,settings->>'account_name' AS account_name,settings->>'username' AS username,settings->>'channel_title' AS channel_title,updated_at FROM public.integrations WHERE workspace_id=$1 ORDER BY created_at DESC",
        [workspace.id]
      );
      return send(res, 200, { integrations: result.rows });
    }

    if (req.method === "GET" && url.pathname === "/research/youtube") {
      const integrationId = String(url.searchParams.get("integration_id") || "");
      const query = String(url.searchParams.get("q") || "").trim().slice(0,100);
      if (!/^[0-9a-f-]{36}$/i.test(integrationId) || !query) return send(res,400,{error:"A connected YouTube channel and search topic are required."});
      const integration = await pool.query(
        "SELECT id,credentials_encrypted,token_expires_at FROM public.integrations WHERE id=$1 AND workspace_id=$2 AND provider='youtube' AND status='connected'",
        [integrationId,workspace.id]
      );
      if (!integration.rowCount) return send(res,404,{error:"Connected YouTube channel not found in this workspace."});
      try {
        const accessToken = await youtubeAccessToken(integration.rows[0]);
        const publishedAfter = new Date(Date.now()-90*86400000).toISOString();
        const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
        searchUrl.search = new URLSearchParams({
          part:"snippet",type:"video",order:"viewCount",maxResults:"20",q:query,
          publishedAfter,regionCode:"PK",safeSearch:"moderate"
        }).toString();
        const searchResponse = await fetch(searchUrl,{headers:{Authorization:"Bearer "+accessToken},signal:AbortSignal.timeout(30000)});
        const searchData = await searchResponse.json().catch(()=>({}));
        if (!searchResponse.ok) {
          const detail = searchData?.error?.message || "YouTube Research API request failed.";
          if (searchResponse.status===403) return send(res,403,{error:"YouTube read-only access or Data API quota is unavailable. Reconnect with YouTube read-only access or check the Google API project quota."});
          return send(res,502,{error:detail.slice(0,500)});
        }
        const ids = (searchData.items || []).map(item=>item.id?.videoId).filter(Boolean).slice(0,20);
        if (!ids.length) return send(res,200,{videos:[]});
        const detailsUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
        detailsUrl.search = new URLSearchParams({part:"snippet,statistics,contentDetails",id:ids.join(",")}).toString();
        const detailsResponse = await fetch(detailsUrl,{headers:{Authorization:"Bearer "+accessToken},signal:AbortSignal.timeout(30000)});
        const details = await detailsResponse.json().catch(()=>({}));
        if (!detailsResponse.ok) return send(res,502,{error:details?.error?.message || "Could not retrieve YouTube video statistics."});
        const durationLabel = value => {
          const match = String(value||"").match(/^PT(?:(\\d+)H)?(?:(\\d+)M)?(?:(\\d+)S)?$/);
          if (!match) return "";
          const h=Number(match[1]||0),m=Number(match[2]||0),s=Number(match[3]||0);
          return h ? h+":"+String(m).padStart(2,"0")+":"+String(s).padStart(2,"0") : m+":"+String(s).padStart(2,"0");
        };
        const videos = (details.items || []).map(item=>{
          const publishedAt=item.snippet?.publishedAt || new Date().toISOString();
          const ageDays=Math.max(1,(Date.now()-new Date(publishedAt).getTime())/86400000);
          const stats=item.statistics || {};
          return {
            id:item.id,title:item.snippet?.title || "Untitled video",channelTitle:item.snippet?.channelTitle || "",
            publishedAt,thumbnail:item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || null,
            views:Number(stats.viewCount||0),likes:Number(stats.likeCount||0),comments:Number(stats.commentCount||0),
            duration:durationLabel(item.contentDetails?.duration),viewsPerDay:Math.round(Number(stats.viewCount||0)/ageDays),
            url:"https://www.youtube.com/watch?v="+encodeURIComponent(item.id)
          };
        }).sort((a,b)=>b.views-a.views);
        return send(res,200,{videos,source:"YouTube Data API",published_after:publishedAfter});
      } catch(error) {
        return send(res,502,{error:error instanceof Error?error.message:"Unable to retrieve YouTube research."});
      }
    }

    if (req.method === "GET" && url.pathname === "/analytics/youtube") {
      const integrationId = String(url.searchParams.get("integration_id") || "");
      const startDate = String(url.searchParams.get("start_date") || "");
      const endDate = String(url.searchParams.get("end_date") || "");
      const reportType = String(url.searchParams.get("report_type") || "daily");
      const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(new Date(value + "T00:00:00Z").getTime());
      if (!/^[0-9a-f-]{36}$/i.test(integrationId) || !validDate(startDate) || !validDate(endDate) || startDate > endDate || !["daily","videos"].includes(reportType)) return send(res,400,{error:"A valid YouTube channel, report type, and date range are required."});
      if ((new Date(endDate+"T00:00:00Z").getTime()-new Date(startDate+"T00:00:00Z").getTime()) > 366*86400000) return send(res,400,{error:"Analytics date range cannot exceed 366 days."});
      const integration = await pool.query(
        "SELECT id,external_account_id,credentials_encrypted,token_expires_at FROM public.integrations WHERE id=$1 AND workspace_id=$2 AND provider='youtube' AND status='connected'",
        [integrationId,workspace.id]
      );
      if (!integration.rowCount) return send(res,404,{error:"Connected YouTube channel not found in this workspace."});
      try {
        const accessToken = await youtubeAccessToken(integration.rows[0]);
        const reportUrl = new URL("https://youtubeanalytics.googleapis.com/v2/reports");
        reportUrl.search = new URLSearchParams({
          ids:"channel=="+integration.rows[0].external_account_id,
          startDate,
          endDate,
          metrics:"views,engagedViews,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,likes,comments,shares,subscribersGained,subscribersLost",
          dimensions:reportType==="videos"?"video":"day",
          sort:reportType==="videos"?"-views":"day",
          ...(reportType==="videos"?{maxResults:"50"}:{})
        }).toString();
        const response = await fetch(reportUrl,{headers:{Authorization:"Bearer "+accessToken},signal:AbortSignal.timeout(30000)});
        const report = await response.json().catch(()=>({}));
        if (!response.ok) {
          const detail = report?.error?.message || "YouTube Analytics request failed.";
          if (response.status===403) return send(res,403,{error:"YouTube Analytics access is not approved for this channel. Reconnect it and grant YouTube Analytics read-only permission."});
          return send(res,502,{error:detail.slice(0,500)});
        }
        if (reportType === "videos" && Array.isArray(report.rows) && report.rows.length) {
          const videoColumn = (report.columnHeaders || []).findIndex(header=>header.name==="video");
          const videoIds = [...new Set(report.rows.map(row=>String(row[videoColumn>=0?videoColumn:0]||"")).filter(Boolean))].slice(0,50);
          if (videoIds.length) {
            const detailUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
            detailUrl.search = new URLSearchParams({part:"snippet",id:videoIds.join(",")}).toString();
            const detailsResponse = await fetch(detailUrl,{headers:{Authorization:"Bearer "+accessToken},signal:AbortSignal.timeout(30000)});
            const details = await detailsResponse.json().catch(()=>({}));
            if (detailsResponse.ok) {
              report.videoDetails = (details.items || []).map(item=>({
                id:item.id,
                title:item.snippet?.title || item.id,
                thumbnail:item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || null
              }));
            }
          }
        }
        return send(res,200,{analytics:report});
      } catch (error) {
        return send(res,502,{error:error instanceof Error?error.message:"Unable to retrieve YouTube analytics."});
      }
    }
    if (req.method === "GET" && url.pathname === "/publishing/reviews") {
      const result = await pool.query(
        `SELECT pr.id,pr.story_id,s.title AS story_title,pr.media_asset_id,ma.file_name,ma.mime_type,
                pr.integration_id,i.settings->>'account_name' AS account_name,pr.platform,pr.title,pr.description,
                pr.tags,pr.category_id,pr.privacy_status,pr.made_for_kids,pr.scheduled_at,pr.status,
                pr.approved_at,pr.uploaded_at,pr.published_video_id,pr.published_url,pr.failure_reason,pr.created_at,pr.updated_at
         FROM public.publish_reviews pr
         JOIN public.stories s ON s.id=pr.story_id AND s.workspace_id=pr.workspace_id
         JOIN public.media_assets ma ON ma.id=pr.media_asset_id AND ma.workspace_id=pr.workspace_id
         JOIN public.integrations i ON i.id=pr.integration_id AND i.workspace_id=pr.workspace_id
         WHERE pr.workspace_id=$1 ORDER BY pr.created_at DESC LIMIT 100`,
        [workspace.id]
      );
      return send(res,200,{reviews:result.rows});
    }
    if (req.method === "POST" && url.pathname === "/publishing/reviews") {
      const body = await readBody(req);
      const storyId = String(body.story_id || "");
      const mediaAssetId = String(body.media_asset_id || "");
      const sourceAssetId = String(body.source_asset_id || "");
      const integrationId = String(body.integration_id || "");
      const title = String(body.title || "").trim().slice(0,100);
      const description = String(body.description || "").slice(0,5000);
      const tags = Array.isArray(body.tags) ? body.tags.map(tag=>String(tag).trim()).filter(Boolean).slice(0,30) : [];
      if (!/^[0-9a-f-]{36}$/i.test(storyId) || !/^[0-9a-f-]{36}$/i.test(mediaAssetId) || !/^[0-9a-f-]{36}$/i.test(sourceAssetId) || !/^[0-9a-f-]{36}$/i.test(integrationId)) return send(res,400,{error:"A valid story, video asset, rights record, and connected YouTube account are required."});
      if (!title) return send(res,400,{error:"A YouTube title is required."});
      if (tags.some(tag=>tag.length>100) || tags.reduce((sum,tag)=>sum+tag.length,0)>500) return send(res,400,{error:"YouTube tags exceed the supported length."});
      const privacyStatus = String(body.privacy_status || "private");
      if (!["private","unlisted","public"].includes(privacyStatus)) return send(res,400,{error:"Invalid YouTube privacy setting."});
      const scheduledAt = body.scheduled_at ? new Date(body.scheduled_at) : null;
      if (scheduledAt && (!Number.isFinite(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now())) return send(res,400,{error:"Scheduled publish time must be in the future."});
      if (scheduledAt && privacyStatus !== "public") return send(res,400,{error:"YouTube scheduled publishing requires Public visibility; YouTube keeps the upload private until the scheduled publish time."});
      const owned = await pool.query(
        `SELECT ma.id FROM public.media_assets ma
         JOIN public.stories s ON s.id=$2 AND s.workspace_id=ma.workspace_id
         JOIN public.integrations i ON i.id=$3 AND i.workspace_id=ma.workspace_id AND i.provider='youtube' AND i.status='connected'
         WHERE ma.id=$1 AND ma.story_id=$2 AND ma.workspace_id=$4 AND ma.mime_type IN ('video/mp4','video/webm')`,
        [mediaAssetId,storyId,integrationId,workspace.id]
      );
      if (!owned.rowCount) return send(res,404,{error:"The video, story, or connected YouTube account was not found in this workspace."});
      const rightsRecord = await pool.query("SELECT * FROM public.source_assets WHERE id=$1 AND workspace_id=$2", [sourceAssetId,workspace.id]);
      if (!rightsRecord.rowCount) return send(res,404,{error:"The rights record was not found in this workspace."});
      try { assertAssetRightsCleared(rightsRecord.rows[0], "youtube"); }
      catch (error) { return send(res,422,{error:error instanceof Error?error.message:"Asset failed rights preflight.",code:"ASSET_RIGHTS_NOT_CLEARED"}); }
      const created = await pool.query(
        `INSERT INTO public.publish_reviews(workspace_id,story_id,media_asset_id,source_asset_id,integration_id,title,description,tags,category_id,privacy_status,made_for_kids,scheduled_at)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12)
         RETURNING id,story_id,media_asset_id,source_asset_id,integration_id,title,description,tags,category_id,privacy_status,made_for_kids,scheduled_at,status,created_at`,
        [workspace.id,storyId,mediaAssetId,sourceAssetId,integrationId,title,description,JSON.stringify(tags),body.category_id?String(body.category_id).slice(0,10):null,privacyStatus,Boolean(body.made_for_kids),scheduledAt]
      );
      return send(res,201,{review:created.rows[0]});
    }
    const publishReviewMatch = url.pathname.match(/^\/publishing\/reviews\/([0-9a-f-]{36})\/(approve|reject)$/i);
    if (publishReviewMatch && req.method === "POST") {
      const membership = await pool.query("SELECT role FROM public.workspace_members WHERE workspace_id=$1 AND user_id=$2",[workspace.id,userId]);
      if (!membership.rowCount || membership.rows[0].role !== "owner") return send(res,403,{error:"Only a workspace owner can approve or reject a publishing review."});
      const reviewId = publishReviewMatch[1];
      if (publishReviewMatch[2] === "reject") {
        const rejected = await pool.query(
          "UPDATE public.publish_reviews SET status='rejected',updated_at=now() WHERE id=$1 AND workspace_id=$2 AND status='pending_review' RETURNING id,status",
          [reviewId,workspace.id]
        );
        return rejected.rowCount ? send(res,200,{review:rejected.rows[0]}) : send(res,409,{error:"Only a pending review can be rejected."});
      }
      const reviewRights = await pool.query(
        "SELECT a.* FROM public.publish_reviews r JOIN public.source_assets a ON a.id=r.source_asset_id AND a.workspace_id=r.workspace_id WHERE r.id=$1 AND r.workspace_id=$2",
        [reviewId,workspace.id]
      );
      if (!reviewRights.rowCount) return send(res,422,{error:"Publishing review has no valid rights record. Create a new review after registering rights.",code:"ASSET_RIGHTS_NOT_CLEARED"});
      try { assertAssetRightsCleared(reviewRights.rows[0], "youtube"); }
      catch (error) { return send(res,422,{error:error instanceof Error?error.message:"Asset failed rights preflight.",code:"ASSET_RIGHTS_NOT_CLEARED"}); }
      const approved = await pool.query(
        "UPDATE public.publish_reviews SET status='approved',approved_by=$3,approved_at=now(),updated_at=now() WHERE id=$1 AND workspace_id=$2 AND status IN ('pending_review','failed') RETURNING id",
        [reviewId,workspace.id,userId]
      );
      if (!approved.rowCount) return send(res,409,{error:"Only a pending or failed review can be approved."});
      try {
        const published = await uploadApprovedYouTubeReview(reviewId,workspace.id);
        return send(res,200,{review:published});
      } catch (error) {
        const message = error instanceof Error ? error.message : "YouTube upload failed.";
        return send(res,502,{error:message,review_id:reviewId,status:"failed"});
      }
    }
    if (req.method === "GET" && url.pathname === "/stories") {
      const result = await pool.query("SELECT id,title,language,status,script_json,created_at,updated_at FROM public.stories WHERE workspace_id=$1 ORDER BY updated_at DESC", [workspace.id]);
      return send(res, 200, { stories: result.rows.map(mapStory) });
    }
    if (req.method === "POST" && url.pathname === "/stories") {
      const body = await readBody(req);
      const title = String(body.title || "").trim().slice(0,160);
      if (!title) return send(res, 400, { error: "Story title is required." });
      const language = languageCode(body.language);
      const script = String(body.script || "").slice(0,500000);
      const result = await pool.query(
        "INSERT INTO public.stories(workspace_id,title,language,story_type,script_json,status) VALUES($1,$2,$3,'original',$4::jsonb,'draft') RETURNING id,title,language,status,script_json,created_at,updated_at",
        [workspace.id,title,language,JSON.stringify({text:script})]
      );
      return send(res, 201, { story: mapStory(result.rows[0]) });
    }
    const match = url.pathname.match(/^\/stories\/([0-9a-f-]{36})$/i);
    if (match && req.method === "PATCH") {
      const body = await readBody(req);
      const title = String(body.title || "").trim().slice(0,160);
      if (!title) return send(res, 400, { error: "Story title is required." });
      const result = await pool.query(
        "UPDATE public.stories SET title=$3,language=$4,script_json=$5::jsonb,updated_at=now() WHERE id=$1 AND workspace_id=$2 RETURNING id,title,language,status,script_json,created_at,updated_at",
        [match[1],workspace.id,title,languageCode(body.language),JSON.stringify({text:String(body.script||"").slice(0,500000)})]
      );
      return result.rowCount ? send(res,200,{story:mapStory(result.rows[0])}) : send(res,404,{error:"Story not found."});
    }
    if (match && req.method === "DELETE") {
      const result = await pool.query("DELETE FROM public.stories WHERE id=$1 AND workspace_id=$2 RETURNING id", [match[1],workspace.id]);
      return result.rowCount ? send(res,200,{ok:true}) : send(res,404,{error:"Story not found."});
    }
    return send(res,404,{error:"Route not found."});
  } catch (error) {
    console.error("API request failed:", error instanceof Error ? error.message : "unknown error");
    return send(res,500,{error:"The request could not be completed. Please try again."});
  }
}
const server = http.createServer((req,res)=>{ handler(req,res).catch(()=>send(res,500,{error:"Unexpected server error."})); });
server.listen(PORT,"0.0.0.0",()=>console.log("Noshaabstudio API listening on",PORT));
process.on("SIGTERM",async()=>{server.close();await pool.end();process.exit(0);});
