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
  const claim = server.match(/const claimed = await client\.query\([\s\S]*?\[\["shorts","long_video"\]\]\s*\);/);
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
  assert.match(server, /yt-analytics\\.readonly/);
  assert.match(server, /url\\.pathname === "\/analytics\/youtube"/);
  assert.match(server, /WHERE id=\\$1 AND workspace_id=\\$2 AND provider='youtube' AND status='connected'/);
});

test("Google OAuth scopes use the required space delimiter", () => {
  assert.match(server, /scope:cfg\\.scopes\\.join\\(provider==="youtube"\\?" ":","\\)/);
});

test("scheduled YouTube publishing requires public visibility", () => {
  assert.match(server, /scheduledAt && privacyStatus !== "public"/);
});

test("analytics report is queried for the selected channel rather than an arbitrary default", () => {
  assert.match(server, /ids:"channel=="\+integration\.rows\[0\]\.external_account_id/);
});
