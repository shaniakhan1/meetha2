/**
 * Meetha database helpers - powered by Supabase (PostgREST).
 * All queries use the service role client (server-side only).
 * Column names match the actual Supabase DB schema (snake_case).
 * The TypeScript types use camelCase for convenience; mapping is done at the query boundary.
 */
import { getSupabase } from "./_core/supabase";

// ─── Types ────────────────────────────────────────────────────────────────────

export type DbUser = {
  id: number;
  open_id: string;
  name: string | null;
  email: string | null;
  login_method: string | null;
  role: "user" | "admin";
  referral_code: string | null;
  created_at: string;
  updated_at: string;
  last_signed_in: string;
};

export type DbProfile = {
  id: number;
  user_id: number;
  archetype: string;
  mood: string;
  onboarding_complete: boolean;
  aesthetic_descriptors: string | null;
  aesthetic_preview_url: string | null;
  niche: string | null;
  audience: string | null;
  voice_style: string | null;
  share_badge_enabled: boolean | null;
  lora_weights_url: string | null;
  lora_trigger_phrase: string | null;
  lora_training_request_id: string | null;
  lora_status: "training" | "ready" | "failed" | null;
  lora_physical_descriptors: string | null;
  uploaded_photo_count: number;
  body_type: "slim" | "athletic" | "curvy" | null;
  body_descriptor: string | null;
  aesthetic_brief: AestheticBrief | null;
  transformation_card_url: string | null;
  identity_brief_card_url: string | null;
  created_at: string;
  updated_at: string;
};

export type AestheticBrief = {
  // Structured diagnostic layer (data first)
  undertone: string;
  contrast_level: string;
  best_metals: string;
  ideal_whites_blacks: string;
  makeup_intensity: string;
  lighting_direction: string;
  dominant_feature: string;
  fabric_weight: string;
  // Extended diagnostic fields
  avoid_colors?: string;
  lipstick_family?: string;
  jewelry_guidance?: string;
  silhouette_guidance?: string;
  contrast_recommendation?: string;
  shopping_notes?: string;
  // Editorial translation layer (luxury writing second)
  palette: string;
  metals: string;
  fabrics: string;
  makeup: string;
  lighting: string;
  hair: string;
  generatedAt: string;
};

export type DbCredits = {
  id: number;
  user_id: number;
  credits_remaining: number;
  total_used: number;
  tier: "free" | "starter" | "pro";
  free_lora_used: boolean;
  free_retry_used: boolean;
  stripe_customer_id?: string | null;
  updated_at: string;
};

export type DbGeneration = {
  id: number;
  user_id: number;
  image_url: string;
  image_key: string;
  archetype: string;
  mood: string;
  platform: string;
  scene_category: string | null;
  hooks: string;
  caption: string;
  selected_hook: string | null;
  created_at: string;
  archived: boolean;
  archived_at: string | null;
  card_url: string | null;
  card_key: string | null;
};

// ─── Users ────────────────────────────────────────────────────────────────────

export async function upsertUser(data: {
  openId: string;
  name?: string | null;
  email?: string | null;
  loginMethod?: string | null;
  verifiedEmailForLegacyAdoption?: boolean;
}): Promise<{ user: DbUser | null; isNew: boolean }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const now = new Date().toISOString();

  // ── Step 1: look up by open_id (fastest path, covers returning users on same device)
  const { data: byOpenId, error: fetchError } = await sb
    .from("users")
    .select("*")
    .eq("open_id", data.openId)
    .maybeSingle();

  if (fetchError) {
    console.warn("[db.upsertUser] identity lookup failed");
    return { user: null, isNew: false };
  }

  if (byOpenId) {
    const row = byOpenId as DbUser;
    const { data: updated, error: updateError } = await sb
      .from("users")
      .update({
        name: data.name ?? row.name,
        email: data.email ?? row.email,
        login_method: data.loginMethod ?? row.login_method,
        last_signed_in: now,
        updated_at: now,
      })
      .eq("open_id", data.openId)
      .select()
      .single();
    if (updateError) console.error("[db.upsertUser] update error:", updateError.message);
    return { user: (updated as DbUser) ?? null, isNew: false };
  }

  // Ordinary legacy account recovery only: a single exact, verified
  // normalized email. Elevated records must never move via this path.
  const normalizedEmail = data.email?.trim().toLowerCase();
  if (normalizedEmail && data.verifiedEmailForLegacyAdoption) {
    const { data: matches, error: emailFetchError } = await sb
      .from("users")
      .select("*")
      .eq("email", normalizedEmail)
      .limit(2);
    if (emailFetchError) {
      console.warn("[db.upsertUser] legacy lookup failed");
      return { user: null, isNew: false };
    }

    if (matches?.length) {
      const [row] = matches as DbUser[];
      const alreadyBound = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row.open_id);
      if (matches.length !== 1 || row.role !== "user" || row.email !== normalizedEmail || alreadyBound) {
        return { user: null, isNew: false };
      }

      const { data: updated, error: updateError } = await sb
        .from("users")
        .update({
          open_id: data.openId,
          name: data.name ?? row.name,
          login_method: data.loginMethod ?? row.login_method,
          last_signed_in: now,
          updated_at: now,
        })
        // Refuse if entitlement or identity changed after the lookup.
        .eq("id", row.id)
        .eq("role", "user")
        .eq("open_id", row.open_id)
        .eq("email", normalizedEmail)
        .select()
        .maybeSingle();
      if (updateError) console.warn("[db.upsertUser] legacy adoption failed");
      return { user: (updated as DbUser) ?? null, isNew: false };
    }
  }

  // ── Step 3: genuinely new user — insert
  const { data: inserted, error: insertError } = await sb
    .from("users")
    .insert({
      open_id: data.openId,
      name: data.name ?? null,
      email: data.email ? data.email.trim().toLowerCase() : null,
      login_method: data.loginMethod ?? null,
      role: "user",
      last_signed_in: now,
    })
    .select()
    .single();
  if (insertError) console.error("[db.upsertUser] insert error:", insertError.message);
  return { user: (inserted as DbUser) ?? null, isNew: true };
}

export async function getUserByOpenId(openId: string): Promise<DbUser | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const { data } = await sb
    .from("users")
    .select("*")
    .eq("open_id", openId)
    .maybeSingle();
  return (data as DbUser) ?? null;
}

export async function getUserById(userId: number): Promise<DbUser | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const { data } = await sb
    .from("users")
    .select("*")
    .eq("id", userId)
    .maybeSingle();
  return (data as DbUser) ?? null;
}

export async function deleteUserAccount(userId: number, openId: string): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;

  // Delete in dependency order so FK constraints are satisfied
  const steps: Array<{ label: string; result: Promise<{ error: unknown }> }> = [
    { label: "referrals", result: sb.from("referrals").delete().or(`referrer_user_id.eq.${userId},referred_user_id.eq.${userId}`) },
    { label: "generations", result: sb.from("generations").delete().eq("user_id", userId) },
    { label: "credits", result: sb.from("credits").delete().eq("user_id", userId) },
    { label: "profiles", result: sb.from("profiles").delete().eq("user_id", userId) },
    { label: "users", result: sb.from("users").delete().eq("id", userId) },
  ];

  for (const step of steps) {
    const { error } = await step.result;
    if (error) throw new Error(`Failed to delete ${step.label}: ${(error as Error).message ?? String(error)}`);
  }

  // Delete the Supabase auth user - non-fatal if the auth record is already gone
  const { error: authErr } = await sb.auth.admin.deleteUser(openId);
  if (authErr && !(authErr as { message?: string }).message?.includes("not found")) {
    throw new Error(`Failed to delete auth user: ${(authErr as Error).message ?? String(authErr)}`);
  }
}

// ─── Profiles ─────────────────────────────────────────────────────────────────

export async function getProfile(userId: number): Promise<DbProfile | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const { data } = await sb
    .from("profiles")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  return (data as DbProfile) ?? null;
}

export async function upsertProfile(data: {
  userId: number;
  archetype: string;
  mood: string;
  onboardingComplete?: boolean;
  aestheticDescriptors?: string | null;
  niche?: string | null;
  audience?: string | null;
  voiceStyle?: string | null;
}): Promise<DbProfile | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const now = new Date().toISOString();

  const { data: existing } = await sb
    .from("profiles")
    .select("id")
    .eq("user_id", data.userId)
    .maybeSingle();

  if (existing) {
    const { data: updated } = await sb
      .from("profiles")
      .update({
        archetype: data.archetype,
        mood: data.mood,
        onboarding_complete: data.onboardingComplete ?? true,
        ...(data.aestheticDescriptors !== undefined ? { aesthetic_descriptors: data.aestheticDescriptors } : {}),
        ...(data.niche !== undefined ? { niche: data.niche } : {}),
        ...(data.audience !== undefined ? { audience: data.audience } : {}),
        ...(data.voiceStyle !== undefined ? { voice_style: data.voiceStyle } : {}),
        updated_at: now,
      })
      .eq("user_id", data.userId)
      .select()
      .single();
    return (updated as DbProfile) ?? null;
  }

  const { data: inserted } = await sb
    .from("profiles")
    .insert({
      user_id: data.userId,
      archetype: data.archetype,
      mood: data.mood,
      onboarding_complete: data.onboardingComplete ?? true,
      ...(data.aestheticDescriptors !== undefined ? { aesthetic_descriptors: data.aestheticDescriptors } : {}),
      ...(data.niche !== undefined ? { niche: data.niche } : {}),
      ...(data.audience !== undefined ? { audience: data.audience } : {}),
      ...(data.voiceStyle !== undefined ? { voice_style: data.voiceStyle } : {}),
    })
    .select()
    .single();
  return (inserted as DbProfile) ?? null;
}

export async function updateAestheticDescriptors(
  userId: number,
  descriptors: string
): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const now = new Date().toISOString();
  await sb
    .from("profiles")
    .update({ aesthetic_descriptors: descriptors, updated_at: now })
    .eq("user_id", userId);
}

export async function updateShareBadge(
  userId: number,
  enabled: boolean
): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const now = new Date().toISOString();
  await sb
    .from("profiles")
    .update({ share_badge_enabled: enabled, updated_at: now })
    .eq("user_id", userId);
}

export async function updateAestheticPreviewUrl(
  userId: number,
  url: string
): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const now = new Date().toISOString();
  await sb
    .from("profiles")
    .update({ aesthetic_preview_url: url, updated_at: now })
    .eq("user_id", userId);
}

export async function updateReferenceImageUrls(
  userId: number,
  urls: string[]
): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const now = new Date().toISOString();
  await sb
    .from("profiles")
    .update({ reference_image_urls: urls, updated_at: now })
    .eq("user_id", userId);
}

export async function updateAestheticBrief(
  userId: number,
  brief: AestheticBrief
): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const now = new Date().toISOString();
  await sb
    .from("profiles")
    .update({ aesthetic_brief: brief, updated_at: now })
    .eq("user_id", userId);
}

export async function updateTransformationCardUrl(
  userId: number,
  url: string
): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const now = new Date().toISOString();
  await sb
    .from("profiles")
    .update({ transformation_card_url: url, updated_at: now })
    .eq("user_id", userId);
}

export async function updateIdentityBriefCardUrl(
  userId: number,
  url: string
): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const now = new Date().toISOString();
  await sb
    .from("profiles")
    .update({ identity_brief_card_url: url, updated_at: now })
    .eq("user_id", userId);
}

export async function updateBodyType(
  userId: number,
  bodyType: "slim" | "athletic" | "curvy"
): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const now = new Date().toISOString();
  await sb
    .from("profiles")
    .update({ body_type: bodyType, updated_at: now })
    .eq("user_id", userId);
}

// ─── Credits ──────────────────────────────────────────────────────────────────

export async function getCredits(userId: number): Promise<DbCredits | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const { data } = await sb
    .from("credits")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  return (data as DbCredits) ?? null;
}

export async function ensureCredits(userId: number): Promise<DbCredits> {
  const existing = await getCredits(userId);
  if (existing) return existing;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const { data } = await sb
    .from("credits")
    .insert({ user_id: userId, credits_remaining: 1, total_used: 0, tier: "free" })
    .select()
    .single();
  return data as DbCredits;
}

/**
 * Deducts `cost` credits from the user's balance.
 * Returns true if the deduction succeeded, false if insufficient credits.
 */
export async function decrementCredit(userId: number, cost = 1): Promise<boolean> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;

  const credits = await getCredits(userId);
  if (!credits) return false;
  if (credits.credits_remaining < cost) return false;

  const { error } = await sb
    .from("credits")
    .update({
      credits_remaining: credits.credits_remaining - cost,
      total_used: credits.total_used + cost,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId);

  return !error;
}

// ─── Generations ──────────────────────────────────────────────────────────────

export async function createGeneration(data: {
  userId: number;
  imageUrl: string;
  imageKey: string;
  archetype: string;
  mood: string;
  platform: string;
  sceneCategory: string | null;
  hooks: string;
  caption: string;
}): Promise<DbGeneration> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const { data: inserted, error } = await sb
    .from("generations")
    .insert({
      user_id: data.userId,
      image_url: data.imageUrl,
      image_key: data.imageKey,
      archetype: data.archetype,
      mood: data.mood,
      platform: data.platform,
      scene_category: data.sceneCategory,
      hooks: data.hooks,
      caption: data.caption,
    })
    .select()
    .single();
  if (error) throw new Error(`Failed to save generation: ${error.message}`);
  return inserted as DbGeneration;
}

/** Fetch a paginated page of non-archived generations for a user. */
export async function getUserGenerations(
  userId: number,
  opts: { limit?: number; offset?: number } = {}
): Promise<DbGeneration[]> {
  const limit = opts.limit ?? 20;
  const offset = opts.offset ?? 0;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const { data } = await sb
    .from("generations")
    .select("*")
    .eq("user_id", userId)
    .eq("archived", false)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  return (data as DbGeneration[]) ?? [];
}

/** Count total non-archived generations for a user (for pagination UI). */
export async function countUserGenerations(userId: number): Promise<number> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const { count } = await sb
    .from("generations")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("archived", false);
  return (count as number) ?? 0;
}

/** Archive generations older than cutoffDays for a specific user. Returns count archived. */
export async function archiveOldGenerations(
  userId: number,
  cutoffDays: number
): Promise<number> {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - cutoffDays);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const { data } = await sb
    .from("generations")
    .update({ archived: true, archived_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("archived", false)
    .lt("created_at", cutoffDate.toISOString())
    .select("id");
  return (data as { id: number }[])?.length ?? 0;
}

export async function archiveGeneration(generationId: number, userId: number): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  await sb
    .from("generations")
    .update({ archived: true, archived_at: new Date().toISOString() })
    .eq("id", generationId)
    .eq("user_id", userId);
}

export async function updateGenerationCardUrl(data: {
  generationId: number;
  cardUrl: string;
  cardKey: string;
}): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  await sb
    .from("generations")
    .update({ card_url: data.cardUrl, card_key: data.cardKey })
    .eq("id", data.generationId);
}

export async function updateGenerationHook(data: {
  generationId: number;
  selectedHook: string;
}): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  await sb
    .from("generations")
    .update({ selected_hook: data.selectedHook })
    .eq("id", data.generationId);
}

// ─── Referrals ───────────────────────────────────────────────────────────────

export type DbReferral = {
  id: number;
  referrer_user_id: number;
  referred_email: string;
  referred_user_id: number | null;
  completed: boolean;
  created_at: string;
  completed_at: string | null;
};

/** Generate a short unique referral code for a user (8 chars, alphanumeric). */
function generateReferralCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

/** Get or create a referral code for a user. */
export async function getOrCreateReferralCode(userId: number): Promise<string> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const { data: user } = await sb.from("users").select("referral_code").eq("id", userId).maybeSingle();
  if (user?.referral_code) return user.referral_code as string;

  // Generate a unique code
  let code = generateReferralCode();
  let attempts = 0;
  while (attempts < 10) {
    const { data: existing } = await sb.from("users").select("id").eq("referral_code", code).maybeSingle();
    if (!existing) break;
    code = generateReferralCode();
    attempts++;
  }

  await sb.from("users").update({ referral_code: code }).eq("id", userId);
  return code;
}

/** Look up a user by referral code. */
export async function getUserByReferralCode(code: string): Promise<DbUser | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const { data } = await sb.from("users").select("*").eq("referral_code", code).maybeSingle();
  return (data as DbUser) ?? null;
}

/** Record a referral invite (referrer invites an email). */
export async function createReferral(data: {
  referrerUserId: number;
  referredEmail: string;
}): Promise<DbReferral | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const { data: inserted } = await sb
    .from("referrals")
    .upsert(
      { referrer_user_id: data.referrerUserId, referred_email: data.referredEmail.toLowerCase() },
      { onConflict: "referrer_user_id,referred_email", ignoreDuplicates: true }
    )
    .select()
    .single();
  return (inserted as DbReferral) ?? null;
}

/** Complete a referral when referred user signs up. Awards 3 credits to referrer, 1 credit to referred friend. */
export async function completeReferral(referredEmail: string, referredUserId: number): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const now = new Date().toISOString();

  const { data: referrals } = await sb
    .from("referrals")
    .select("*")
    .eq("referred_email", referredEmail.toLowerCase())
    .eq("completed", false);

  if (!referrals || referrals.length === 0) return;

  for (const referral of referrals as DbReferral[]) {
    await sb
      .from("referrals")
      .update({ completed: true, referred_user_id: referredUserId, completed_at: now })
      .eq("id", referral.id);

    const referrerCredits = await getCredits(referral.referrer_user_id);
    if (referrerCredits) {
      await sb
        .from("credits")
        .update({
          credits_remaining: referrerCredits.credits_remaining + 3,
          updated_at: now,
        })
        .eq("user_id", referral.referrer_user_id);
    }
  }

  const referredCredits = await getCredits(referredUserId);
  if (referredCredits) {
    await sb
      .from("credits")
      .update({
        credits_remaining: referredCredits.credits_remaining + 1,
        updated_at: now,
      })
      .eq("user_id", referredUserId);
  }
}

/** Get all referrals made by a user. */
export async function getReferralsByUser(userId: number): Promise<DbReferral[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const { data } = await sb
    .from("referrals")
    .select("*")
    .eq("referrer_user_id", userId)
    .order("created_at", { ascending: false });
  return (data as DbReferral[]) ?? [];
}

// ─── LoRA Portrait ───────────────────────────────────────────────────────────

export async function updateLoraProfile(userId: number, data: {
  loraWeightsUrl?: string | null;
  loraTriggerPhrase?: string | null;
  loraTrainingRequestId?: string | null;
  loraStatus?: "training" | "ready" | "failed" | null;
  loraPhysicalDescriptors?: string | null;
  loraBodyDescriptor?: string | null;
  uploadedPhotoCount?: number;
}): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { updated_at: now };
  if (data.loraWeightsUrl !== undefined) patch.lora_weights_url = data.loraWeightsUrl;
  if (data.loraTriggerPhrase !== undefined) patch.lora_trigger_phrase = data.loraTriggerPhrase;
  if (data.loraTrainingRequestId !== undefined) patch.lora_training_request_id = data.loraTrainingRequestId;
  if (data.loraStatus !== undefined) patch.lora_status = data.loraStatus;
  if (data.loraPhysicalDescriptors !== undefined) patch.lora_physical_descriptors = data.loraPhysicalDescriptors;
  if (data.loraBodyDescriptor !== undefined) patch.body_descriptor = data.loraBodyDescriptor;
  if (data.uploadedPhotoCount !== undefined) patch.uploaded_photo_count = data.uploadedPhotoCount;
  // Use upsert so this is safe even when no profile row exists yet.
  // If the row is missing (e.g. user uploaded photos before completing archetype step),
  // Supabase will INSERT it with the LoRA fields; if it exists, it will UPDATE.
  const { error } = await sb
    .from("profiles")
    .upsert(
      { user_id: userId, ...patch },
      { onConflict: "user_id", ignoreDuplicates: false }
    );
  if (error) {
    // Throw so callers (loraPoller, loraEmailCron, loraUpload) know the write failed.
    // Previously this was silent — that's why training completion emails fired but
    // lora_status was never saved (archetype NOT NULL constraint violation).
    console.error(`[updateLoraProfile] Upsert failed for user ${userId}:`, error.code, error.message);
    throw new Error(`[updateLoraProfile] DB write failed for user ${userId}: ${error.message}`);
  }
}

// ─── LoRA Email Deduplication ───────────────────────────────────────────────

/**
 * Atomically claim the right to send a LoRA notification email.
 * Returns true if this caller is the first to claim it (email should be sent).
 * Returns false if another process already claimed it (skip sending).
 *
 * Uses a conditional UPDATE: only succeeds if the flag is currently false.
 * This is race-condition-proof across loraPoller, loraEmailCron, and handleLoraStatus.
 */
export async function claimLoraEmailSlot(
  userId: number,
  type: "ready" | "failed"
): Promise<boolean> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const column = type === "ready" ? "lora_ready_email_sent" : "lora_failed_email_sent";
  const { data, error } = await sb
    .from("profiles")
    .update({ [column]: true, updated_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq(column, false)
    .select("user_id");
  if (error) {
    console.warn(`[claimLoraEmailSlot] DB error for user ${userId} (${type}):`, error.message);
    // On DB error, allow the email to send rather than silently dropping it
    return true;
  }
  // If the update matched a row, we claimed the slot
  return Array.isArray(data) && data.length > 0;
}

// ─── Postability Feedback ─────────────────────────────────────────────────────

export async function savePostabilityFeedback(data: {
  generationId: number;
  userId: number;
  response: "yes" | "maybe" | "no";
}): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  await sb.from("postability_feedback").insert({
    generation_id: data.generationId,
    user_id: data.userId,
    response: data.response,
  });
}

// ─── Recovery Emails ──────────────────────────────────────────────────────────

export type DbRecoveryEmail = {
  id: number;
  user_id: number;
  credits_added: number;
  sent_at: string;
  bonus_on_purchase_used: boolean;
};

/** Returns all free-tier users who have NOT yet received a recovery email. */
export async function getFreeUsersForRecovery(): Promise<DbUser[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;

  // Get user IDs that already received a recovery email
  const { data: alreadySent } = await sb
    .from("recovery_emails")
    .select("user_id");
  const sentIds: number[] = (alreadySent ?? []).map((r: { user_id: number }) => r.user_id);

  // Query free-tier credits rows (tier = 'free')
  let creditsQuery = sb.from("credits").select("user_id").eq("tier", "free");
  if (sentIds.length > 0) {
    creditsQuery = creditsQuery.not("user_id", "in", `(${sentIds.join(",")})`);
  }
  const { data: freeCredits } = await creditsQuery;
  const freeUserIds: number[] = (freeCredits ?? []).map((r: { user_id: number }) => r.user_id);
  if (freeUserIds.length === 0) return [];

  // Fetch full user rows for those IDs
  const { data: users } = await sb
    .from("users")
    .select("*")
    .in("id", freeUserIds);
  return (users ?? []) as DbUser[];
}

/** Log that a recovery email was sent to a user. */
export async function logRecoveryEmailSent(userId: number): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  await sb.from("recovery_emails").upsert(
    { user_id: userId, credits_added: 3, sent_at: new Date().toISOString(), bonus_on_purchase_used: false },
    { onConflict: "user_id" }
  );
}

/** Check if a user received a recovery email (for bonus credit on purchase). */
export async function getRecoveryEmailRecord(userId: number): Promise<DbRecoveryEmail | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  const { data } = await sb
    .from("recovery_emails")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  return (data as DbRecoveryEmail) ?? null;
}

/** Mark the bonus-on-purchase as used so it only fires once. */
export async function markRecoveryBonusUsed(userId: number): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;
  await sb
    .from("recovery_emails")
    .update({ bonus_on_purchase_used: true })
    .eq("user_id", userId);
}

// ─── V58 Credit Restoration ───────────────────────────────────────────────────

/**
 * Returns all users whose total_used credits exceed their actual generation count.
 * These users lost credits during the V58 bug window (June 4, 2026).
 * The "phantom deductions" = total_used - actual_generation_count.
 */
export async function getAffectedUsers(): Promise<
  Array<{
    userId: number;
    email: string | null;
    name: string | null;
    creditsRemaining: number;
    totalUsed: number;
    actualGenerations: number;
    phantomDeductions: number;
  }>
> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = getSupabase() as any;

  // Get all credits rows
  const { data: allCredits } = await sb.from("credits").select("user_id, credits_remaining, total_used");
  if (!allCredits || allCredits.length === 0) return [];

  const results = [];

  for (const row of allCredits as Array<{ user_id: number; credits_remaining: number; total_used: number }>) {
    // Count actual non-archived generations for this user
    const { count } = await sb
      .from("generations")
      .select("id", { count: "exact", head: true })
      .eq("user_id", row.user_id)
      .eq("archived", false);

    const actualGenerations = (count as number) ?? 0;
    const phantomDeductions = row.total_used - actualGenerations;

    if (phantomDeductions > 0) {
      // Fetch user email/name
      const { data: user } = await sb
        .from("users")
        .select("email, name")
        .eq("id", row.user_id)
        .maybeSingle();

      results.push({
        userId: row.user_id,
        email: (user as { email: string | null; name: string | null } | null)?.email ?? null,
        name: (user as { email: string | null; name: string | null } | null)?.name ?? null,
        creditsRemaining: row.credits_remaining,
        totalUsed: row.total_used,
        actualGenerations,
        phantomDeductions,
      });
    }
  }

  return results;
}
