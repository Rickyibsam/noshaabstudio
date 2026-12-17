import http from "node:http";
import { Pool } from "pg";
import { createRemoteJWKSet, jwtVerify } from "jose";

const PORT = Number(process.env.PORT || 10000);
const ORIGINS = new Set(["https://noshaabstudio.onrender.com", "http://localhost:5173"]);
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : undefined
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
  res.setHeader("Access-Control-Allow-Headers", "Authorization,Content-Type");
}
async function readBody(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1_000_000) throw new Error("Request body is too large.");
  }
  return raw ? JSON.parse(raw) : {};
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
  const base = process.env.NEON_AI_GATEWAY_BASE_URL;
  const key = process.env.NEON_AI_GATEWAY_TOKEN;
  if (!base || !key) throw new Error("AI Gateway credentials are not configured.");
  const modelsResponse = await fetch((base.endsWith("/") ? base.slice(0,-1) : base) + "/v1/models", { headers: { Authorization: "Bearer " + key } });
  const catalog = await modelsResponse.json().catch(() => ({}));
  if (!modelsResponse.ok) throw new Error("Could not load the AI model catalogue.");
  const models = Array.isArray(catalog.data) ? catalog.data : [];
  const enabled = models.filter(m => m.enabled !== false && !m.unavailable_reason);
  if (!enabled.length) throw new Error("AI Gateway has no enabled models. Add prepaid AI credits in Neon Billing.");
  const model = enabled.find(m => /gpt-5-mini|claude-haiku|gemini.*flash/i.test(m.id || m.name || "")) || enabled[0];
  const format = String(body.format || "Long-form").slice(0,40);
  const language = String(body.language || "English").slice(0,40);
  const prompt = [
    "Write an original, production-ready YouTube story script. Do not imitate living writers or reproduce copyrighted works.",
    "Include a compelling opening hook, character motivations, scene headings, visual direction, natural dialogue, narration, transitions and a satisfying ending.",
    "Title: " + String(body.title || "Untitled").slice(0,160),
    "Premise: " + String(body.premise || "").slice(0,6000),
    "Genre: " + String(body.genre || "Drama").slice(0,60),
    "Language: " + language + ". For English + Urdu, use fluent bilingual dialogue.",
    "Format: " + format,
    "Target scenes: " + Math.max(3,Math.min(12,Number(body.scenes)||5)),
    format.toLowerCase().includes("short") ? "Target 45–60 seconds with immediate hook." : "Create a substantial long-form YouTube story with a complete beginning, middle and ending.",
    "Use scene format: SCENE 01 — TITLE, VISUAL, NARRATION, DIALOGUE, AUDIO / TRANSITION."
  ].join("\\n\\n");
  const response = await fetch((base.endsWith("/") ? base.slice(0,-1) : base) + "/v1/chat/completions", {
    method:"POST", headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
    body:JSON.stringify({model:model.id,messages:[{role:"system",content:"You are an expert original YouTube story writer."},{role:"user",content:prompt}],max_tokens:format.toLowerCase().includes("short")?1800:6500,temperature:0.75})
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result?.error?.message || result?.message || "AI generation failed.");
  const script = result?.choices?.[0]?.message?.content;
  if (typeof script !== "string" || !script.trim()) throw new Error("AI returned an empty script.");
  return {script:script.trim(),model:model.id};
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
async function handler(req, res) {
  cors(req, res);
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  const url = new URL(req.url, "http://localhost");
  if (req.method === "GET" && url.pathname === "/health") {
    try { await pool.query("SELECT 1"); return send(res, 200, { ok: true, service: "noshaabstudio-api" }); }
    catch { return send(res, 503, { ok: false, error: "Database unavailable" }); }
  }
  let userId;
  try { userId = await userFromRequest(req); }
  catch { return send(res, 401, { error: "Unauthorized. Please sign in again." }); }
  if (!userId) return send(res, 401, { error: "Unauthorized. Please sign in again." });
  try {
    if (req.method === "POST" && url.pathname === "/generate") {
      const body = await readBody(req);
      if (!String(body.premise || "").trim()) return send(res, 400, { error: "Please enter a story premise." });
      try { return send(res, 200, await generateScript(body)); }
      catch (error) { console.error("AI generation failed:", error instanceof Error ? error.message : "unknown"); return send(res, 502, { error: error instanceof Error ? error.message : "AI generation failed." }); }
    }
    const workspace = await workspaceForUser(userId);
    if (req.method === "GET" && url.pathname === "/integrations") {
      const result = await pool.query(
        "SELECT id,provider,external_account_id,status,settings->>'account_name' AS account_name,settings->>'username' AS username,settings->>'channel_title' AS channel_title,updated_at FROM public.integrations WHERE workspace_id=$1 ORDER BY created_at DESC",
        [workspace.id]
      );
      return send(res, 200, { integrations: result.rows });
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
