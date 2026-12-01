import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(), eq: vi.fn(), limit: vi.fn(), update: vi.fn(), insert: vi.fn(), maybeSingle: vi.fn(), single: vi.fn(),
}));
vi.mock("./_core/supabase", () => ({ getSupabase: () => ({ from: mocks.from }) }));
import { upsertUser } from "./db";

const input = {
  openId: "11111111-1111-4111-8111-111111111111", email: "Fixture@example.invalid",
  verifiedEmailForLegacyAdoption: true,
};
const row = (role: "user" | "admin") => ({ id: 42, open_id: "legacy-fixture", email: "fixture@example.invalid", role });

beforeEach(() => {
  vi.resetAllMocks();
  const builder = { select: vi.fn(), eq: mocks.eq, limit: mocks.limit, update: mocks.update, insert: mocks.insert, maybeSingle: mocks.maybeSingle, single: mocks.single };
  builder.select.mockReturnValue(builder);
  mocks.from.mockReturnValue(builder);
  mocks.eq.mockReturnValue(builder);
  mocks.update.mockReturnValue(builder);
  mocks.insert.mockReturnValue(builder);
  mocks.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
});

describe("ordinary legacy account adoption", () => {
  it("does not update an elevated row based on a verified matching email", async () => {
    mocks.limit.mockResolvedValue({ data: [row("admin")], error: null });
    expect(await upsertUser(input)).toEqual({ user: null, isNew: false });
    expect(mocks.eq).toHaveBeenCalledWith("email", "fixture@example.invalid");
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("atomically restricts ordinary account adoption to the original role, email and immutable identity", async () => {
    mocks.limit.mockResolvedValue({ data: [row("user")], error: null });
    mocks.maybeSingle.mockResolvedValueOnce({ data: { ...row("user"), open_id: input.openId }, error: null });
    expect((await upsertUser(input)).user?.open_id).toBe(input.openId);
    expect(mocks.eq).toHaveBeenCalledWith("role", "user");
    expect(mocks.eq).toHaveBeenCalledWith("open_id", "legacy-fixture");
    expect(mocks.eq).toHaveBeenCalledWith("id", 42);
  });

  it("does not replace a prior immutable ordinary identity through email recovery", async () => {
    mocks.limit.mockResolvedValue({ data: [{ ...row("user"), open_id: "22222222-2222-4222-8222-222222222222" }], error: null });
    expect(await upsertUser(input)).toEqual({ user: null, isNew: false });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("refuses ambiguous email matches without choosing a record", async () => {
    mocks.limit.mockResolvedValue({ data: [row("user"), { ...row("user"), id: 43 }], error: null });
    expect(await upsertUser(input)).toEqual({ user: null, isNew: false });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("creates only ordinary users rather than attempting an unverified email adoption", async () => {
    mocks.single.mockResolvedValue({ data: { ...row("user"), open_id: input.openId }, error: null });
    expect((await upsertUser({ ...input, verifiedEmailForLegacyAdoption: false })).isNew).toBe(true);
    expect(mocks.limit).not.toHaveBeenCalled();
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ role: "user" }));
  });
});
