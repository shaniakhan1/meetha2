import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ authenticateRequest: vi.fn(), getSupabase: vi.fn() }));
vi.mock("./_core/auth", () => ({ authenticateRequest: mocks.authenticateRequest }));
vi.mock("./_core/supabase", () => ({ getSupabase: mocks.getSupabase }));
vi.mock("./_core/env", () => ({ ENV: { supabaseStorageBucket: "synthetic-bucket" } }));

import { classifyStorageAsset, registerStorageProxy, usesOwnedPrivateNamespace } from "./_core/storageProxy";

const response = () => {
  const res = { set: vi.fn(), status: vi.fn(), send: vi.fn() };
  res.set.mockReturnValue(res);
  res.status.mockReturnValue(res);
  res.send.mockReturnValue(res);
  return res;
};

function handler() {
  const app = { get: vi.fn() };
  registerStorageProxy(app as never);
  return app.get.mock.calls[0][1] as (req: unknown, res: unknown) => Promise<unknown>;
}

function mockStorage({ user, owned }: { user: number | null; owned?: boolean }) {
  vi.clearAllMocks();
  mocks.authenticateRequest.mockResolvedValue(user == null ? null : { id: user });
  const download = vi.fn().mockResolvedValue({ data: new Blob(["synthetic"]), error: null });
  const query = { select: vi.fn(), eq: vi.fn(), or: vi.fn(), limit: vi.fn() };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.or.mockReturnValue(query);
  query.limit.mockResolvedValue({ data: owned ? [{ id: 1 }] : [], error: null });
  const dbFrom = vi.fn().mockReturnValue(query);
  mocks.getSupabase.mockReturnValue({ from: dbFrom, storage: { from: () => ({ download }) } });
  return { download, query, dbFrom };
}

describe("media visibility policy", () => {
  it("keeps a known marketing image public without admitting similarly named files", () => {
    expect(classifyStorageAsset("founder-photo_b6c41300.webp")).toBe("public");
    expect(classifyStorageAsset("founder-photo-other.webp")).toBe("deny");
    expect(classifyStorageAsset("unclassified")).toBe("deny");
  });

  it("matches account namespaces by complete member ID", () => {
    expect(usesOwnedPrivateNamespace("before-photos/14/synthetic.jpg", 14)).toBe(true);
    expect(usesOwnedPrivateNamespace("before-photos/140/synthetic.jpg", 14)).toBe(false);
    expect(usesOwnedPrivateNamespace("style-cards/user-14-gen-29-synthetic.jpg", 14)).toBe(true);
  });

  it("denies source media without touching the storage credential", async () => {
    const { download } = mockStorage({ user: 14 });
    const res = response();
    await handler()({ params: { 0: "lora-analysis/synthetic.jpg" } }, res);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(download).not.toHaveBeenCalled();
  });

  it("denies anonymous generated media before querying data", async () => {
    const { query, download } = mockStorage({ user: null });
    const res = response();
    await handler()({ params: { 0: "generated/synthetic.jpg" } }, res);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(query.eq).not.toHaveBeenCalled();
    expect(download).not.toHaveBeenCalled();
  });

  it("denies generated media not linked to the signed-in member", async () => {
    const { query, download } = mockStorage({ user: 14, owned: false });
    const res = response();
    await handler()({ params: { 0: "generated/synthetic.jpg" } }, res);
    expect(query.eq).toHaveBeenCalledWith("user_id", 14);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(download).not.toHaveBeenCalled();
  });

  it("only serves member-linked generated media with no-store", async () => {
    const { download } = mockStorage({ user: 14, owned: true });
    const res = response();
    await handler()({ params: { 0: "generated/synthetic.jpg" } }, res);
    expect(download).toHaveBeenCalledWith("generated/synthetic.jpg");
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.set).toHaveBeenCalledWith("Cache-Control", "private, no-store");
  });

  it("preserves anonymous delivery of exactly allowlisted public site media", async () => {
    const { download } = mockStorage({ user: null });
    const res = response();
    await handler()({ params: { 0: "founder-photo_b6c41300.webp" } }, res);
    expect(download).toHaveBeenCalledWith("founder-photo_b6c41300.webp");
    expect(res.status).toHaveBeenCalledWith(200);
    expect(mocks.authenticateRequest).not.toHaveBeenCalled();
    expect(res.set).toHaveBeenCalledWith("Cache-Control", "public, max-age=300");
  });
});
