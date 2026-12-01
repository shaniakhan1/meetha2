import { beforeEach, describe, expect, it, vi } from "vitest";
import { COOKIE_NAME } from "@shared/const";

const mocks = vi.hoisted(() => ({
  getRowById: vi.fn(), providerRead: vi.fn(),
}));
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "synthetic-local-session-key" } }));
vi.mock("./db", () => ({ getUserById: mocks.getRowById }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth: { admin: { getUserById: mocks.providerRead } } }),
}));
import { authenticateRequest, createSessionToken } from "./_core/auth";

const subject = "11111111-1111-4111-8111-111111111111";
const account = (open_id: string, role: "user" | "admin") =>
  ({ id: 42, open_id, role, email: "fixture@example.invalid" });
const provider = (mapping: number) => ({ data: { user: {
  id: subject, email: "fixture@example.invalid", app_metadata: { meetha_legacy_user_id: mapping },
} }, error: null });

async function requestUser() {
  const jwt = await createSessionToken(subject, "fixture@example.invalid", 42);
  return authenticateRequest({ headers: { cookie: `${COOKIE_NAME}=${jwt}` } } as never);
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe("verified admin identity in signed sessions", () => {
  it("allows an existing direct immutable admin identity without an extra provider lookup", async () => {
    const row = account(subject, "admin");
    mocks.getRowById.mockResolvedValue(row);
    expect(await requestUser()).toEqual(row);
    expect(mocks.providerRead).not.toHaveBeenCalled();
  });

  it("checks a legacy admin mapping on every request, including when trust is withdrawn", async () => {
    const row = account("legacy-fixture", "admin");
    mocks.getRowById.mockResolvedValue(row);
    mocks.providerRead.mockResolvedValueOnce(provider(42)).mockResolvedValueOnce(provider(43));
    expect(await requestUser()).toEqual(row);
    expect(await requestUser()).toBeNull();
    expect(mocks.providerRead).toHaveBeenNthCalledWith(1, subject);
    expect(mocks.providerRead).toHaveBeenNthCalledWith(2, subject);
  });

  it("fails closed if an admin mapping cannot be verified", async () => {
    mocks.getRowById.mockResolvedValue(account("legacy-fixture", "admin"));
    mocks.providerRead.mockRejectedValue(new Error("synthetic provider unavailable"));
    expect(await requestUser()).toBeNull();
  });

  it("preserves an ordinary mapped session", async () => {
    const row = account("legacy-fixture", "user");
    mocks.getRowById.mockResolvedValue(row);
    expect(await requestUser()).toEqual(row);
    expect(mocks.providerRead).not.toHaveBeenCalled();
  });
});
