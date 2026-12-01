import { beforeEach, describe, expect, it, vi } from "vitest";
import { CALIBRATION_CONSENT_VERSION, PORTRAIT_CONSENT_VERSION } from "@shared/mediaConsent";
const mocks = vi.hoisted(() => ({ from: vi.fn(), insert: vi.fn() }));
vi.mock("./_core/supabase", () => ({ getSupabase: () => ({ from: mocks.from }) }));

import { recordMediaConsent } from "./mediaConsentReceipt";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.from.mockReturnValue({ insert: mocks.insert });
  mocks.insert.mockResolvedValue({ error: null });
});

describe("scope-specific media opt-in", () => {
  it.each([undefined, null, false, true, "old-version", [PORTRAIT_CONSENT_VERSION]])("rejects invalid consent %s without recording", async (value) => {
    expect(await recordMediaConsent(42, "portrait_training", value)).toBe("required");
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("does not reuse the portrait choice for image calibration", async () => {
    expect(await recordMediaConsent(42, "image_calibration", PORTRAIT_CONSENT_VERSION)).toBe("required");
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("writes only the account, purpose, and current version", async () => {
    expect(await recordMediaConsent(42, "image_calibration", CALIBRATION_CONSENT_VERSION)).toBe("recorded");
    expect(mocks.from).toHaveBeenCalledWith("media_consent_receipts");
    expect(mocks.insert).toHaveBeenCalledWith({
      user_id: 42, purpose: "image_calibration", consent_version: CALIBRATION_CONSENT_VERSION,
    });
  });

  it("fails closed when the receipt cannot be stored", async () => {
    mocks.insert.mockResolvedValue({ error: new Error("synthetic failure") });
    expect(await recordMediaConsent(42, "portrait_training", PORTRAIT_CONSENT_VERSION)).toBe("unavailable");
    mocks.insert.mockRejectedValue(new Error("synthetic rejection"));
    expect(await recordMediaConsent(42, "portrait_training", PORTRAIT_CONSENT_VERSION)).toBe("unavailable");
  });
});
