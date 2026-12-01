import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("public social preview metadata", () => {
  it("targets a brand-only site-owned PNG at the declared dimensions for OG and Twitter", () => {
    const template = readFileSync(new URL("../client/index.html", import.meta.url), "utf8");
    const imageUrl = "https://meetha.studio/meetha-social-preview.png";
    expect(template).toContain(`property="og:image" content="${imageUrl}"`);
    expect(template).toContain(`name="twitter:image" content="${imageUrl}"`);
    const png = readFileSync(new URL("../client/public/meetha-social-preview.png", import.meta.url));
    expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });
});
