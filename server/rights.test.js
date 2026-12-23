import test from "node:test";
import assert from "node:assert/strict";
import { evaluateAssetRights, assertAssetRightsCleared } from "./rights.js";

test("unknown and blocked assets fail closed", () => {
  assert.equal(evaluateAssetRights({ rights_status: "unknown" }).cleared, false);
  assert.equal(evaluateAssetRights({ rights_status: "blocked" }).cleared, false);
});

test("original assets require ownership and platform scope", () => {
  assert.equal(evaluateAssetRights({ rights_status: "original", source_channel: "Noshaab Studio", allowed_platforms: ["youtube"] }).cleared, true);
  assert.equal(evaluateAssetRights({ rights_status: "original", allowed_platforms: ["youtube"] }).cleared, false);
  assert.equal(evaluateAssetRights({ rights_status: "original", source_channel: "Noshaab Studio", allowed_platforms: ["instagram"] }).cleared, false);
});

test("Creative Commons requires exact licence details", () => {
  assert.equal(evaluateAssetRights({ rights_status: "creative_commons", licence_name: "CC BY 4.0", licence_url: "https://creativecommons.org/licenses/by/4.0/", allowed_platforms: ["youtube"] }).cleared, true);
  assert.equal(evaluateAssetRights({ rights_status: "creative_commons", allowed_platforms: ["youtube"] }).cleared, false);
});

test("permission and paid licence require evidence", () => {
  assert.equal(evaluateAssetRights({ rights_status: "permission_granted", permission_evidence_url: "https://example.com/permission", allowed_platforms: ["youtube"] }).cleared, true);
  assert.equal(evaluateAssetRights({ rights_status: "licensed", allowed_platforms: ["youtube"] }).cleared, false);
});

test("expired rights are blocked", () => {
  assert.equal(evaluateAssetRights({ rights_status: "public_domain", allowed_platforms: ["youtube"], valid_until: "2020-01-01T00:00:00Z" }).cleared, false);
});

test("assert helper throws a machine-readable block", () => {
  assert.throws(() => assertAssetRightsCleared({ rights_status: "unknown" }), error => error.code === "ASSET_RIGHTS_NOT_CLEARED");
});
