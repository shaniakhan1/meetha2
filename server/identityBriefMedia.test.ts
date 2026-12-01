import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCanvas, loadImage } from "@napi-rs/canvas";
const mocks = vi.hoisted(() => ({
  getUserGenerations: vi.fn(), updateIdentityBriefCardUrl: vi.fn(), read: vi.fn(), put: vi.fn(),
}));
vi.mock("./db", () => ({
  getUserGenerations: mocks.getUserGenerations, updateIdentityBriefCardUrl: mocks.updateIdentityBriefCardUrl,
}));
vi.mock("./storage", () => ({ storageReadPrivateObject: mocks.read, storagePut: mocks.put }));
import { saveIdentityBriefCard } from "./identityBriefMedia";

const brief = {
  palette: "ivory, camel", metals: "gold", fabrics: "silk",
  makeup: "warm brown", lighting: "low contrast", hair: "loose",
};
const heroKey = "generated/fictional-fixture.png";
const ownerId = 42;

function makeHero() {
  const canvas = createCanvas(40, 40);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#28C54F";
  ctx.fillRect(0, 0, 40, 40);
  return canvas.toBuffer("image/png");
}

async function topColor(card: Buffer) {
  const canvas = createCanvas(900, 100);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(await loadImage(card), 0, 0);
  return [...ctx.getImageData(160, 40, 1, 1).data].slice(0, 3);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("This entrypoint must not fetch media URLs.")));
  mocks.read.mockResolvedValue(null); // scenes fail closed to the branded placeholder
  mocks.put.mockResolvedValue({ url: "/manus-storage/identity-brief/42-synthetic.png" });
  mocks.updateIdentityBriefCardUrl.mockResolvedValue(undefined);
});
afterEach(() => vi.unstubAllGlobals());

describe("authenticated Identity Brief background renderer", () => {
  it("renders the exact owner-scoped hero in-process and persists the private card", async () => {
    mocks.getUserGenerations.mockResolvedValue([{ user_id: ownerId, image_url: `/manus-storage/${heroKey}`, image_key: heroKey }]);
    mocks.read.mockImplementation(async key => key === heroKey ? makeHero() : null);

    await saveIdentityBriefCard(ownerId, brief);
    expect(mocks.getUserGenerations).toHaveBeenCalledWith(ownerId, { limit: 1 });
    expect(mocks.read).toHaveBeenCalledWith(heroKey);
    expect(await topColor(mocks.put.mock.calls[0][1])).toEqual([40, 197, 79]);
    expect(mocks.put).toHaveBeenCalledWith(expect.stringMatching(/^identity-brief\/42-/), expect.any(Buffer), "image/png");
    expect(mocks.updateIdentityBriefCardUrl).toHaveBeenCalledWith(ownerId, "/manus-storage/identity-brief/42-synthetic.png");
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    { user_id: 41, image_url: `/manus-storage/${heroKey}`, image_key: heroKey },
    { user_id: 42, image_url: `/manus-storage/${heroKey}`, image_key: "generated/other-fixture.png" },
    { user_id: 42, image_url: "https://example.invalid/remote-fixture.png" },
  ])("renders a placeholder without reading unowned or untrusted hero input", async generation => {
    mocks.getUserGenerations.mockResolvedValue([generation]);
    await saveIdentityBriefCard(ownerId, brief);
    expect(mocks.read).not.toHaveBeenCalledWith(heroKey);
    const [r, g, b] = await topColor(mocks.put.mock.calls[0][1]);
    expect(r).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(b);
    expect(fetch).not.toHaveBeenCalled();
  });
});
