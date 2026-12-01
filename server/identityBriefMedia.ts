import { getUserGenerations, updateIdentityBriefCardUrl } from "./db";
import { renderIdentityBriefCard, type AestheticBrief } from "./identityBriefCard";
import { storagePut, storageReadPrivateObject } from "./storage";

export async function loadIdentityBriefHero(ownerId: number): Promise<Buffer | null> {
  if (!Number.isSafeInteger(ownerId) || ownerId <= 0) return null;
  try {
    const [latest] = await getUserGenerations(ownerId, { limit: 1 });
    if (!latest || latest.user_id !== ownerId || latest.archived) return null;
    // The current server stores exact relative generated image keys in this
    // owner-bound record. Skip legacy external or otherwise ambiguous media.
    const prefix = "/manus-storage/";
    if (!latest.image_url.startsWith(prefix + "generated/")) return null;
    const key = latest.image_url.slice(prefix.length);
    if (!/^generated\/[a-zA-Z0-9_-]+\.(?:jpe?g|png|webp)$/i.test(key)) return null;
    // Some older rows carry a null/empty image_key. Accept exact ownership of
    // their stored relative URL, but reject conflicting IDs rather than guess.
    if (latest.image_key && latest.image_key !== key) return null;
    return await storageReadPrivateObject(key);
  } catch {
    return null;
  }
}

export async function saveIdentityBriefCard(ownerId: number, brief: AestheticBrief): Promise<void> {
  if (!Number.isSafeInteger(ownerId) || ownerId <= 0) throw new Error("Identity Brief owner is invalid");
  const hero = await loadIdentityBriefHero(ownerId);
  const card = await renderIdentityBriefCard(brief, hero);
  const { url } = await storagePut(`identity-brief/${ownerId}-${Date.now()}.png`, card, "image/png");
  await updateIdentityBriefCardUrl(ownerId, url);
}
