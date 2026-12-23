import { authClient } from "./authClient";

type StoryInput = { title: string; language: string; script: string };
export type CloudStory = {
  id: string;
  title: string;
  language: string;
  status: string;
  date: string;
  script: string;
  updatedAt: number;
};

const apiUrl = import.meta.env.VITE_NEON_STORIES_API_URL;
const backendApiUrl = "https://noshaabstudio-api.onrender.com/";

async function requestFrom<T>(baseUrl: string | undefined, path: string, method = "GET", body?: unknown): Promise<T | null> {
  if (!baseUrl || !authClient) return null;
  const tokenResult: any = await authClient.token();
  const token = tokenResult?.data?.token;
  if (!token) throw new Error(tokenResult?.error?.message || "Your secure session token is unavailable.");
  const response = await fetch(new URL(path.replace(/^\//, ""), baseUrl.endsWith("/") ? baseUrl : baseUrl + "/"), {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result?.error || `Story service error (${response.status}).`);
  return result as T;
}

async function request<T>(path: string, method = "GET", body?: unknown): Promise<T | null> {
  return requestFrom<T>(apiUrl, path, method, body);
}

export async function getStories(): Promise<CloudStory[] | null> {
  const result = await request<{ stories: CloudStory[] }>("stories");
  return result?.stories ?? null;
}
export async function createStory(input: StoryInput): Promise<CloudStory | null> {
  const result = await request<{ story: CloudStory }>("stories", "POST", input);
  return result?.story ?? null;
}
export async function updateStory(id: string, input: StoryInput): Promise<CloudStory | null> {
  const result = await request<{ story: CloudStory }>(`stories/${encodeURIComponent(id)}`, "PATCH", input);
  return result?.story ?? null;
}
export async function deleteStory(id: string): Promise<void> {
  await request<{ ok: boolean }>(`stories/${encodeURIComponent(id)}`, "DELETE");
}

export async function generateScript(input: { title: string; premise: string; genre: string; language: string; scenes: number; format: string }): Promise<{ script: string; model: string }> {
  const result = await requestFrom<{ script: string; model: string }>(backendApiUrl, "generate", "POST", input);
  if (!result) throw new Error("AI Script Generation service is not configured.");
  return result;
}

export type ConnectedAccount = {
  id: string;
  provider: string;
  external_account_id: string | null;
  status: string;
  account_name: string | null;
  username: string | null;
  channel_title: string | null;
  updated_at: string;
};

export async function getConnectedAccounts(): Promise<ConnectedAccount[]> {
  const result = await request<{ integrations: ConnectedAccount[] }>("integrations");
  return result?.integrations ?? [];
}

export async function startSocialConnection(provider: "youtube" | "facebook" | "instagram" | "bilibili" | "tiktok"): Promise<{ authorization_url: string }> {
  const result = await request<{ authorization_url: string }>(`integrations/${provider}/connect`, "POST", {});
  if (!result?.authorization_url) throw new Error("This platform is not ready for authorization yet.");
  return result;
}

export type KaggleConnectionStatus = {
  configured: boolean;
  connected: boolean;
  status: "not_configured" | "connected" | "unauthorized" | "check_failed" | "unreachable" | "unavailable";
  checkedAt?: string;
};

export async function getKaggleConnectionStatus(): Promise<KaggleConnectionStatus> {
  const result = await requestFrom<KaggleConnectionStatus>(backendApiUrl, "kaggle/status");
  if (!result) throw new Error("Kaggle connection check is not available.");
  return result;
}

export type ProductionJob = {
  id: string;
  story_id: string;
  story_title?: string;
  job_type: "voice" | "visuals" | "long_video" | "shorts" | "thumbnail" | "publish";
  status: "queued" | "running" | "failed" | "completed" | "cancelled";
  progress: number;
  error_message: string | null;
  created_at: string;
  updated_at: string;
};
export async function getProductionJobs(): Promise<ProductionJob[]> {
  const result = await requestFrom<{jobs:ProductionJob[]}>(backendApiUrl,"production/jobs");
  return result?.jobs ?? [];
}
export async function createProductionJob(story_id:string,job_type:ProductionJob["job_type"]):Promise<ProductionJob>{
  const result=await requestFrom<{job:ProductionJob}>(backendApiUrl,"production/jobs","POST",{story_id,job_type});
  if(!result?.job) throw new Error("Could not add this production job.");
  return result.job;
}
export async function cancelProductionJob(id:string):Promise<void>{
  await requestFrom<{job:ProductionJob}>(backendApiUrl,`production/jobs/${encodeURIComponent(id)}/cancel`,"POST",{});
}

export type MediaAsset = {
  id: string;
  story_id: string | null;
  job_id: string | null;
  file_name: string;
  mime_type: string;
  file_size: number;
  metadata: Record<string, unknown>;
  created_at: string;
};
export async function getMediaAssets(): Promise<MediaAsset[]> {
  const result = await requestFrom<{media:MediaAsset[]}>(backendApiUrl, "media");
  return result?.media ?? [];
}
export type YouTubeMetadata = {title:string;description:string;tags:string[];hashtags:string[];model:string};
export async function generateYouTubeMetadata(input:{title:string;script:string;language?:string;format?:string}):Promise<YouTubeMetadata>{
  const result=await requestFrom<{metadata:YouTubeMetadata}>(backendApiUrl,"generate/youtube-metadata","POST",input);
  if(!result?.metadata) throw new Error("AI did not return YouTube metadata.");
  return result.metadata;
}

export type YouTubeAnalyticsReport = {
  columnHeaders?: Array<{name:string;columnType?:string;dataType?:string}>;
  rows?: Array<Array<string|number>>;
  videoDetails?: Array<{id:string;title:string;thumbnail?:string|null}>;
  kind?: string;
  [key:string]: unknown;
};
export type ResearchVideo = { id:string; title:string; channelTitle:string; publishedAt:string; thumbnail:string|null; views:number; likes:number; comments:number; duration:string; viewsPerDay:number; url:string };
export async function searchYouTubeResearch(integrationId:string, query:string):Promise<ResearchVideo[]> {
  const params=new URLSearchParams({integration_id:integrationId,q:query});
  const result=await requestFrom<{videos:ResearchVideo[]}>(backendApiUrl,"research/youtube?"+params.toString());
  return result?.videos ?? [];
}

export async function getYouTubeAnalytics(integrationId:string,startDate:string,endDate:string,reportType:"daily"|"videos"="daily"):Promise<YouTubeAnalyticsReport>{
  const params=new URLSearchParams({integration_id:integrationId,start_date:startDate,end_date:endDate,report_type:reportType});
  const result=await requestFrom<{analytics:YouTubeAnalyticsReport}>(backendApiUrl,"analytics/youtube?"+params.toString());
  if(!result?.analytics) throw new Error("YouTube Analytics returned no report.");
  return result.analytics;
}

export type PublishReview = {
  id: string;
  story_id: string;
  story_title?: string;
  media_asset_id: string;
  file_name?: string;
  mime_type?: string;
  integration_id: string;
  account_name?: string | null;
  title: string;
  description: string;
  tags: string[];
  category_id?: string | null;
  privacy_status: "private" | "unlisted" | "public";
  made_for_kids: boolean;
  scheduled_at: string | null;
  status: "pending_review" | "approved" | "rejected" | "uploading" | "uploaded" | "scheduled" | "published" | "failed";
  approved_at?: string | null;
  uploaded_at?: string | null;
  published_video_id?: string | null;
  published_url?: string | null;
  failure_reason?: string | null;
  created_at: string;
  updated_at?: string;
};
export async function getPublishReviews(): Promise<PublishReview[]> {
  const result = await requestFrom<{reviews:PublishReview[]}>(backendApiUrl,"publishing/reviews");
  return result?.reviews ?? [];
}
export async function createPublishReview(input: {
  story_id: string;
  media_asset_id: string;
  source_asset_id: string;
  integration_id: string;
  title: string;
  description: string;
  tags: string[];
  category_id?: string;
  privacy_status: "private" | "unlisted" | "public";
  made_for_kids: boolean;
  scheduled_at?: string | null;
}): Promise<PublishReview> {
  const result = await requestFrom<{review:PublishReview}>(backendApiUrl,"publishing/reviews","POST",input);
  if (!result?.review) throw new Error("Could not submit this video for review.");
  return result.review;
}
export async function approvePublishReview(id: string): Promise<{id:string;status:string;published_url?:string}> {
  const result = await requestFrom<{review:{id:string;status:string;published_url?:string}}>(backendApiUrl,`publishing/reviews/${encodeURIComponent(id)}/approve`,"POST",{});
  if (!result?.review) throw new Error("YouTube did not confirm the approval and upload.");
  return result.review;
}
export async function rejectPublishReview(id: string): Promise<void> {
  await requestFrom<{review:PublishReview}>(backendApiUrl,`publishing/reviews/${encodeURIComponent(id)}/reject`,"POST",{});
}

export type StudioMediaAsset = { id:string; story_id:string|null; file_name:string; mime_type:string; file_size:number; source_asset_id:string|null; rights_status:string|null; rights_cleared:boolean; download_url:string|null; created_at:string };
export async function getStudioMediaAssets():Promise<StudioMediaAsset[]> {
  const result=await requestFrom<{media:StudioMediaAsset[]}>(backendApiUrl,"media");
  return result?.media ?? [];
}
export async function uploadShortExport(sourceMediaId:string, blob:Blob, validation:{duration:number;width:number;height:number;has_audio:boolean}):Promise<StudioMediaAsset> {
  if(!authClient) throw new Error("Secure sign-in is required.");
  const tokenResult:any=await authClient.token();
  const token=tokenResult?.data?.token;
  if(!token) throw new Error(tokenResult?.error?.message || "Your secure session token is unavailable.");
  const metadata=btoa(JSON.stringify({validation})).split("+").join("-").split("/").join("_").replace(/=+$/,"");
  const response=await fetch(new URL("media/"+encodeURIComponent(sourceMediaId)+"/shorts",backendApiUrl),{
    method:"POST",
    headers:{Authorization:`Bearer ${token}`,"Content-Type":blob.type||"video/webm","X-Media-Metadata":metadata},
    body:blob
  });
  const result=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(result?.error || `Shorts export failed (${response.status}).`);
  return result.media as StudioMediaAsset;
}

export async function downloadMediaAsset(id: string): Promise<Blob> {
  if (!authClient) throw new Error("Secure sign-in is required.");
  const tokenResult: any = await authClient.token();
  const token = tokenResult?.data?.token;
  if (!token) throw new Error(tokenResult?.error?.message || "Your secure session token is unavailable.");
  const response = await fetch(new URL("media/"+encodeURIComponent(id), backendApiUrl), {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result?.error || `Media download failed (${response.status}).`);
  }
  return response.blob();
}

export async function apiRequest<T = unknown>(path: string, method = "GET", body?: unknown): Promise<T> {
  const result = await requestFrom<T>(backendApiUrl, path, method, body);
  if (!result) throw new Error("Rights Desk API is not configured.");
  return result;
}

export type RightsAsset = { id:string; title:string; rights_status:string; source_url:string|null; source_channel:string|null; allowed_platforms:string[]; clearance:{cleared:boolean;reasons:string[]} };
export async function getRightsAssets(): Promise<RightsAsset[]> {
  const result = await requestFrom<{assets:RightsAsset[]}>(backendApiUrl,"rights/assets");
  return result?.assets ?? [];
}
