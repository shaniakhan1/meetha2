import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { createCanvas } from "@napi-rs/canvas";
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CALIBRATION_CONSENT_VERSION, PORTRAIT_CONSENT_VERSION } from "@shared/mediaConsent";

const owner = {
  id: 42, open_id: "legacy-local-member", role: "user",
  email: "owner@fixture.invalid", name: "Fictional Owner", login_method: "magic_link", referral_code: null,
  created_at: "2026-12-01", last_signed_in: "2026-12-01", updated_at: "2026-12-01",
};
const subject = "1a467812-d5ce-4c6e-83f8-e09e05b2aedd";

const mocks = vi.hoisted(() => ({
  authProvider: vi.fn(), dbInsert: vi.fn(), rpc: vi.fn(), submitTraining: vi.fn(),
  openAiGeneration: vi.fn(), forgeVision: vi.fn(), updateProfile: vi.fn(), storagePut: vi.fn(),
  accountDelete: vi.fn(), sendEmail: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth: { getUser: mocks.authProvider } }) }));
vi.mock("./_core/env", async original => {
  const retained = await original<typeof import("./_core/env")>();
  return { ENV: { ...retained.ENV, cookieSecret: "fictional-local-session-secret", isProduction: false } };
});
vi.mock("./_core/supabase", () => ({
  getSupabase: () => ({
    rpc: mocks.rpc,
    from: () => ({
      insert: mocks.dbInsert,
      update: () => ({ eq: vi.fn().mockResolvedValue({ error: null }) }),
    }),
  }),
}));
vi.mock("./db", async original => {
  const retained = await original<typeof import("./db")>();
  return {
    ...retained,
    getUserById: vi.fn(async (id: number) => id === 42 ? owner : null),
    getProfile: vi.fn(async () => null),
    completeReferral: vi.fn(async () => undefined),
    updateLoraProfile: mocks.updateProfile,
    updateAestheticDescriptors: vi.fn(async () => undefined),
    deleteUserAccount: mocks.accountDelete,
  };
});
vi.mock("./_core/falLoraTraining", async original => ({
  ...await original<typeof import("./_core/falLoraTraining")>(),
  submitLoraTraining: mocks.submitTraining,
}));
vi.mock("./loraPoller", () => ({ startPolling: vi.fn() }));
vi.mock("./_core/openaiLLM", () => ({ invokeLLMOpenAI: mocks.openAiGeneration }));
vi.mock("./_core/llm", () => ({ invokeLLM: mocks.forgeVision }));
vi.mock("./_core/email", async original => ({
  ...await original<typeof import("./_core/email")>(), sendLoraTrainingStartedEmail: mocks.sendEmail,
}));
vi.mock("./storage", async original => ({
  ...await original<typeof import("./storage")>(), storagePut: mocks.storagePut,
}));

import { handleSetSession } from "./_core/auth";
import { createContext } from "./_core/context";
import { handleLoraUpload, loraUploadMiddleware } from "./loraUpload";
import { appRouter } from "./routers";

let server: Server;
let origin: string;
let image: Buffer;
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.post("/api/auth/session", handleSetSession);
  app.post("/api/lora/upload", loraUploadMiddleware, handleLoraUpload);
  app.use("/api/trpc", createExpressMiddleware({ router: appRouter, createContext }));
  server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const bound = server.address();
  if (!bound || typeof bound === "string") throw new Error("No local fixture server bound");
  origin = `http://127.0.0.1:${bound.port}`;
  image = createCanvas(8, 8).toBuffer("image/jpeg");
});
afterAll(async () => {
  if (server) await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});
beforeEach(() => {
  vi.clearAllMocks();
  mocks.authProvider.mockResolvedValue({ data: { user: {
    id: subject, email: owner.email, app_metadata: { meetha_legacy_user_id: owner.id },
  } }, error: null });
  mocks.dbInsert.mockResolvedValue({ error: null });
  mocks.rpc.mockResolvedValue({ data: 7, error: null });
  mocks.submitTraining.mockResolvedValue({ requestId: "synthetic", triggerPhrase: "synthetic" });
  mocks.openAiGeneration.mockResolvedValue({ choices: [{ message: { content: "fixture palette" } }] });
  mocks.forgeVision.mockResolvedValue({ choices: [{ message: { content: "{}" } }] });
  mocks.updateProfile.mockResolvedValue(undefined);
  mocks.storagePut.mockResolvedValue({ url: "/synthetic-fixture" });
  mocks.sendEmail.mockResolvedValue(undefined);
});
async function login() {
  const res = await fetch(origin + "/api/auth/session", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ access_token: "fake-fixture" }),
  });
  expect(res.status).toBe(200);
  const cookie = res.headers.get("set-cookie")?.split(";")[0];
  if (!cookie) throw new Error("No local fixture session cookie");
  return cookie;
}
function trpc(name: string, input: unknown, cookie?: string) {
  return fetch(origin + "/api/trpc/" + name, {
    method: "POST", headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify({ json: input }),
  });
}

describe("Meetha consent and account privacy HTTP routes", () => {
  it("accepts a deletion request only for the real signed session owner, returning a receipt, not a deletion claim", async () => {
    expect((await trpc("account.delete", { confirmation: "delete-my-account" })).status).toBe(401);
    const cookie = await login();
    expect((await trpc("account.delete", { confirmation: "delete-my-account", ownerId: 999 }, cookie)).status).toBe(400);
    expect(mocks.rpc).not.toHaveBeenCalled();
    const res = await trpc("account.delete", { confirmation: "delete-my-account" }, cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ result: { data: { json: { receipt: "7", status: "received" } } } });
    expect(mocks.rpc).toHaveBeenCalledWith("queue_account_erasure", {
      p_owner_id: 42, p_open_id: owner.open_id, p_auth_subject: subject,
    });
    expect(mocks.accountDelete).not.toHaveBeenCalled();
  });

  it("does not claim a request when durable storage fails", async () => {
    const cookie = await login();
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { message: "fixture DB offline" } });
    expect((await trpc("account.delete", { confirmation: "delete-my-account" }, cookie)).status).toBe(503);
    expect(mocks.accountDelete).not.toHaveBeenCalled();
  });

  it("checks scoped calibration consent before storage or mocked provider processing", async () => {
    const cookie = await login();
    const images = [`data:image/jpeg;base64,${image.toString("base64")}`];
    expect((await trpc("aesthetic.analyzeAndSave", {
      images, consentAccepted: true, consentVersion: PORTRAIT_CONSENT_VERSION,
    }, cookie)).status).toBe(400);
    const input = { images, consentAccepted: true, consentVersion: CALIBRATION_CONSENT_VERSION };
    mocks.dbInsert.mockResolvedValueOnce({ error: { message: "fixture DB offline" } });
    expect((await trpc("aesthetic.analyzeAndSave", input, cookie)).status).toBe(503);
    expect(mocks.storagePut).not.toHaveBeenCalled();
    expect(mocks.openAiGeneration).not.toHaveBeenCalled();
    expect((await trpc("aesthetic.analyzeAndSave", input, cookie)).status).toBe(200);
    expect(mocks.dbInsert.mock.invocationCallOrder.at(-1)).toBeLessThan(mocks.openAiGeneration.mock.invocationCallOrder[0]);
  });

  it("records affirmative portrait consent before the mocked trainer receives synthetic bytes", async () => {
    const cookie = await login();
    const send = (accepted: boolean) => {
      const body = new FormData();
      body.set("portraitConsentAccepted", String(accepted));
      body.set("portraitConsentVersion", PORTRAIT_CONSENT_VERSION);
      for (let i = 0; i < 5; i++) body.append("photos", new Blob([new Uint8Array(image)], { type: "image/jpeg" }), "fixture.jpg");
      return fetch(origin + "/api/lora/upload", { method: "POST", headers: { Cookie: cookie }, body });
    };
    expect((await send(false)).status).toBe(400);
    mocks.dbInsert.mockResolvedValueOnce({ error: { message: "fixture DB offline" } });
    expect((await send(true)).status).toBe(503);
    expect(mocks.submitTraining).not.toHaveBeenCalled();
    expect((await send(true)).status).toBe(200);
    const receiptCalls = mocks.dbInsert.mock.calls.map((x, i) => ({ category: x[0]?.purpose, index: i }));
    const receipt = receiptCalls.filter(x => x.category === "portrait_training").at(-1);
    expect(receipt).toBeDefined();
    expect(mocks.dbInsert.mock.invocationCallOrder[receipt!.index]).toBeLessThan(mocks.submitTraining.mock.invocationCallOrder[0]);
  });
});
