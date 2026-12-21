import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const server = readFileSync(new URL("../server/index.js", import.meta.url), "utf8");
const migration = readFileSync(new URL("../server/migrations/0003_publish_reviews.sql", import.meta.url), "utf8");

test("publishing review records start pending and are workspace scoped", () => {
  assert.match(migration, /status text NOT NULL DEFAULT 'pending_review'/);
  assert.match(migration, /workspace_id uuid NOT NULL REFERENCES public\.workspaces/);
  assert.match(migration, /media_asset_id uuid NOT NULL REFERENCES public\.media_assets/);
  assert.match(migration, /integration_id uuid NOT NULL REFERENCES public\.integrations/);
});

test("only a workspace owner can approve or reject publishing", () => {
  assert.match(server, /SELECT role FROM public\.workspace_members WHERE workspace_id=\$1 AND user_id=\$2/);
  assert.match(server, /membership\.rows\[0\]\.role !== "owner"/);
});

test("approval is required before the YouTube upload path can run", () => {
  assert.match(server, /status='approved'/);
  assert.match(server, /uploadApprovedYouTubeReview\(reviewId,workspace\.id\)/);
  assert.match(server, /status='uploading'/);
});

test("the generic GPU worker cannot claim publishing jobs", () => {
  const claim = server.match(/const claimed = await client\.query\([\s\S]*?\[\["shorts","long_video","visuals","voice","thumbnail"\]\]\s*\);/);
  assert.ok(claim, "expected the production worker claim query");
  assert.doesNotMatch(claim[0], /publish/);
});

test("review creation binds the story, asset, account, and workspace", () => {
  assert.match(server, /ma\.id=\$1 AND ma\.story_id=\$2 AND ma\.workspace_id=\$4/);
  assert.match(server, /i\.provider='youtube' AND i\.status='connected'/);
});

test("scheduled uploads are private and retain the scheduled publish time", () => {
  assert.match(server, /privacyStatus: futureScheduled \? "private" : review\.privacy_status/);
  assert.match(server, /publishAt: new Date\(review\.scheduled_at\)\.toISOString\(\)/);
  assert.match(server, /futureScheduled \? "scheduled" : "uploaded"/);
});

test("YouTube Analytics access is channel and workspace scoped", () => {
  assert.ok(server.includes("yt-analytics.readonly"));
  assert.ok(server.includes('url.pathname === "/analytics/youtube"'));
  assert.ok(server.includes("WHERE id=$1 AND workspace_id=$2 AND provider='youtube' AND status='connected'"));
  assert.ok(server.includes('ids:"channel=="+integration.rows[0].external_account_id'));
});

test("Google OAuth scopes use the required space delimiter", () => {
  assert.ok(server.includes('scope:cfg.scopes.join(provider==="youtube"?" ":",")'));
});

test("scheduled YouTube publishing requires public visibility", () => {
  assert.ok(server.includes('scheduledAt && privacyStatus !== "public"'));
});

test("reconnecting YouTube preserves an existing refresh token when Google omits a new one", () => {
  assert.ok(server.includes("tokens.refresh_token || null"));
  assert.ok(server.includes("decryptCredentials(existing.rows[0].credentials_encrypted).refresh_token"));
});

test("AI metadata generation is available behind the authenticated API", () => {
  assert.ok(server.includes('url.pathname === "/generate/youtube-metadata"'));
  assert.ok(server.includes("async function generateYouTubeMetadata(body)"));
  assert.ok(server.includes("Return valid JSON only."));
});

test("analytics requests use documented user activity and engagement metrics", () => {
  assert.ok(server.includes("views,engagedViews,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,likes,comments,shares,subscribersGained,subscribersLost"));
  assert.ok(!server.includes("impressionsClickThroughRate"));
});

test("all worker-supported production jobs are claimable without publishing jobs", () => {
  assert.ok(server.includes('[["shorts","long_video","visuals","voice","thumbnail"]]'));
  assert.doesNotMatch(server.slice(server.indexOf("const claimed = await client.query("),server.indexOf("const claimed = await client.query(")+1800), /"publish"/);
});

test("video analytics report is limited to the selected channel and ranked by views", () => {
  assert.ok(server.includes('reportType==="videos"?"video":"day"'));
  assert.ok(server.includes('reportType==="videos"?"-views":"day"'));
  assert.ok(server.includes('maxResults:"50"'));
});

test("top-video analytics enriches IDs with authorized YouTube video titles", () => {
  assert.ok(server.includes("https://www.googleapis.com/youtube/v3/videos"));
  assert.ok(server.includes("report.videoDetails ="));
});
