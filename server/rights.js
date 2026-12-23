const CLEARED_STATUSES = new Set(["original", "public_domain", "creative_commons", "permission_granted", "licensed"]);

/**
 * Fail-closed rights check. Discovery is not a licence.
 * Dates are ISO strings or Date-compatible values; no browser APIs required.
 */
export function evaluateAssetRights(asset, platform = "youtube", now = new Date()) {
  const reasons = [];
  if (!asset || typeof asset !== "object") return { cleared: false, reasons: ["Asset record is missing."] };

  const status = String(asset.rights_status || "unknown");
  if (!CLEARED_STATUSES.has(status)) reasons.push("Reuse rights are unknown or blocked.");

  const platforms = Array.isArray(asset.allowed_platforms) ? asset.allowed_platforms : [];
  if (!platforms.includes(platform)) reasons.push("This asset is not cleared for the requested platform.");

  if (asset.valid_until) {
    const expiry = new Date(asset.valid_until);
    if (Number.isNaN(expiry.getTime()) || expiry <= now) reasons.push("The licence or permission has expired or has an invalid expiry date.");
  }

  if (status === "creative_commons" && (!String(asset.licence_name || "").trim() || !String(asset.licence_url || "").startsWith("https://"))) {
    reasons.push("Creative Commons assets require the exact licence name and licence URL.");
  }

  if (["permission_granted", "licensed"].includes(status)) {
    const proof = asset.permission_evidence_url || asset.licence_url;
    if (!String(proof || "").startsWith("https://")) reasons.push("Permission or licence evidence URL is required.");
  }

  if (status === "original" && !String(asset.source_channel || "").trim()) {
    reasons.push("Record the original creator or rights owner.");
  }

  return { cleared: reasons.length === 0, reasons };
}

export function assertAssetRightsCleared(asset, platform = "youtube", now = new Date()) {
  const result = evaluateAssetRights(asset, platform, now);
  if (!result.cleared) {
    const error = new Error("Asset blocked by rights preflight: " + result.reasons.join(" "));
    error.code = "ASSET_RIGHTS_NOT_CLEARED";
    error.details = result.reasons;
    throw error;
  }
  return true;
}
