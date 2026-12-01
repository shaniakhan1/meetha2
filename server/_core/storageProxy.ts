import type { Express } from "express";
import { ENV } from "./env";
import { getSupabase } from "./supabase";
import { authenticateRequest } from "./auth";

// Only assets deliberately used by public site content. Never admit a whole namespace.
const PUBLIC_ASSET_KEYS = new Set([
  "founder-photo_b6c41300.webp",
  "gallery_hands_coffee_b7861070.webp",
  "gallery_street_lights_8c7a051f.jpg",
  "meetha-59-v2_acb77051.jpg",
  "meetha-gallery-restaurant_33c494d6.webp",
  "meetha-gallery-sofa_84cbf7ec.webp",
  "meetha-gallery-street-back_d0e260dd.webp",
  "meetha-style-card-133_9a86196c.jpg",
  "meetha-style-card-134_08616de7.jpg",
  "template-bill-please_7eacca04.jpg",
  "template-digital-diary_11ffb1d8.jpg",
  "template-paparazzi-flash_24688a24.jpg",
  "template-silk-robe_705e049a.jpg",
  "the-blur-hero-v2_053e32e7.webp",
]);

export function classifyStorageAsset(key: string): "public" | "owned" | "deny" {
  if (!key || key.length > 600 || key.split("/").some(part => !/^[a-zA-Z0-9_.-]+$/.test(part) || part === "." || part === "..")) return "deny";
  if (PUBLIC_ASSET_KEYS.has(key)) return "public";
  if (/^(?:generated|before-photos|calibration|identity-brief|style-cards|transformation-cards)\//.test(key)) return "owned";
  return "deny";
}

export function usesOwnedPrivateNamespace(key: string, userId: number): boolean {
  return key.startsWith(`before-photos/${userId}/`) ||
    key.startsWith(`calibration/${userId}/`) ||
    key.startsWith(`identity-brief/${userId}-`) ||
    key.startsWith(`style-cards/user-${userId}-gen-`) ||
    key.startsWith(`transformation-cards/user-${userId}-`);
}

export async function canReadOwnedStorageAsset(key: string, userId: number): Promise<boolean> {
  if (classifyStorageAsset(key) !== "owned") return false;
  if (usesOwnedPrivateNamespace(key, userId)) return true;
  if (!key.startsWith("generated/")) return false;
  const storagePath = `/manus-storage/${key}`;
  // Validated input contains no PostgREST expression metacharacters. Match the object
  // against an exact storage key or relative stored URL, under the authenticated owner.
  const supabase = getSupabase();
  const [generations, profile] = await Promise.all([
    supabase.from("generations").select("id").eq("user_id", userId)
      .or(`image_key.eq.${key},image_url.eq.${storagePath},card_key.eq.${key},card_url.eq.${storagePath}`)
      .limit(1),
    supabase.from("profiles").select("id").eq("user_id", userId)
      .eq("aesthetic_preview_url", storagePath).limit(1),
  ]);
  return (!generations.error && !!generations.data?.length) || (!profile.error && !!profile.data?.length);
}

function contentTypeForKey(key: string): string {
  const ext = key.split(".").pop()?.toLowerCase();
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  return "application/octet-stream";
}

export function registerStorageProxy(app: Express) {
  app.get("/manus-storage/*", async (req, res) => {
    const key = (req.params as Record<string, string>)[0];
    const visibility = classifyStorageAsset(key);
    res.set("Cache-Control", "private, no-store");
    if (visibility === "deny") return res.status(404).send("Asset not found");
    try {
      if (visibility === "owned") {
        const user = await authenticateRequest(req);
        if (!user || !(await canReadOwnedStorageAsset(key, user.id))) {
          return res.status(404).send("Asset not found");
        }
      }
      const bucket = ENV.supabaseStorageBucket || "meetha-assets";
      const { data, error } = await getSupabase().storage.from(bucket).download(key);
      if (error || !data) return res.status(404).send("Asset not found");

      const buffer = Buffer.from(await data.arrayBuffer());
      res.set("Content-Type", contentTypeForKey(key));
      res.set("X-Content-Type-Options", "nosniff");
      res.set("Content-Length", String(buffer.length));
      if (visibility === "public") res.set("Cache-Control", "public, max-age=300");
      return res.status(200).send(buffer);
    } catch {
      return res.status(502).send("Storage backend error");
    }
  });
}
