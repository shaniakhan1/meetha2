import { parse as parseCookieHeader } from "cookie";
import type { Request } from "express";
import { TRPCError } from "@trpc/server";
import { COOKIE_NAME } from "@shared/const";
import { verifySessionToken } from "./_core/auth";
import { getSupabase } from "./_core/supabase";
import type { DbUser } from "./db";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function requestAccountErasure(user: DbUser, req: Request): Promise<{ status: "received"; receipt: string }> {
  const cookie = parseCookieHeader(req.headers.cookie ?? "")[COOKIE_NAME];
  const session = await verifySessionToken(cookie);
  if (!session || !uuid.test(session.sub) ||
      (session.legacyUserId != null ? session.legacyUserId !== user.id : session.sub !== user.open_id)) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign in again to request removal." });
  }
  try {
    const db = getSupabase() as any;
    const { error, data } = await db.rpc("queue_account_erasure", {
      p_owner_id: user.id, p_open_id: user.open_id, p_auth_subject: session.sub,
    });
    const receipt = typeof data === "number" && Number.isSafeInteger(data) ? String(data) : data;
    if (error || typeof receipt !== "string" || !/^[1-9][0-9]*$/.test(receipt)) throw new Error("No receipt");
    return { status: "received", receipt };
  } catch {
    throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Your request could not be recorded. Nothing was deleted. Please try again." });
  }
}
