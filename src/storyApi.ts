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

async function request<T>(path: string, method = "GET", body?: unknown): Promise<T | null> {
  if (!apiUrl || !authClient) return null;
  const tokenResult: any = await authClient.token();
  const token = tokenResult?.data?.token;
  if (!token) throw new Error(tokenResult?.error?.message || "Your secure session token is unavailable.");
  const response = await fetch(new URL(path.replace(/^\//, ""), apiUrl.endsWith("/") ? apiUrl : apiUrl + "/"), {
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
  const aiUrl = "https://br-sparkling-voice-befmzfax-storysafer.compute.c-9.us-east-2.aws.neon.tech/";
  if (!authClient) throw new Error("AI Script Generation is not configured.");
  const tokenResult: any = await authClient.token();
  const token = tokenResult?.data?.token;
  if (!token) throw new Error(tokenResult?.error?.message || "Your secure session token is unavailable.");
  const response = await fetch(new URL("generate", aiUrl), {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(input)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result?.error || `AI generation failed (${response.status}).`);
  return result as { script: string; model: string };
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
