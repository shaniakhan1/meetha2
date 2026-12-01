import { CALIBRATION_CONSENT_VERSION, PORTRAIT_CONSENT_VERSION } from "@shared/mediaConsent";
import { getSupabase } from "./_core/supabase";

export type MediaProcessingPurpose = "portrait_training" | "image_calibration";

export function hasCurrentMediaConsent(purpose: MediaProcessingPurpose, assertedVersion: unknown): boolean {
  return assertedVersion === (purpose === "portrait_training" ? PORTRAIT_CONSENT_VERSION : CALIBRATION_CONSENT_VERSION);
}

/** Store the version and purpose, not the upload, browser identity or provider result. */
export async function recordMediaConsent(
  userId: number, purpose: MediaProcessingPurpose, assertedVersion: unknown,
): Promise<"recorded" | "required" | "unavailable"> {
  if (!hasCurrentMediaConsent(purpose, assertedVersion)) return "required";
  try {
    const db = getSupabase() as any;
    const { error } = await db.from("media_consent_receipts").insert({
      user_id: userId,
      purpose,
      consent_version: assertedVersion,
    });
    return error ? "unavailable" : "recorded";
  } catch {
    return "unavailable";
  }
}
