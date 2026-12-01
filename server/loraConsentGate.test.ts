import { beforeEach, describe, expect, it, vi } from "vitest";
import { PORTRAIT_CONSENT_VERSION } from "@shared/mediaConsent";

const mocks = vi.hoisted(() => ({
  authenticateRequest: vi.fn(), getProfile: vi.fn(), recordMediaConsent: vi.fn(), submitLoraTraining: vi.fn(),
}));
vi.mock("./_core/auth", () => ({ authenticateRequest: mocks.authenticateRequest }));
vi.mock("./db", () => ({ getProfile: mocks.getProfile, updateLoraProfile: vi.fn(), getUserById: vi.fn(), claimLoraEmailSlot: vi.fn() }));
vi.mock("./_core/falLoraTraining", () => ({ submitLoraTraining: mocks.submitLoraTraining, pollLoraTraining: vi.fn() }));
vi.mock("./_core/llm", () => ({ invokeLLM: vi.fn() }));
vi.mock("./_core/email", () => ({ sendLoraReadyEmail: vi.fn(), sendLoraFailedEmail: vi.fn(), sendLoraTrainingStartedEmail: vi.fn() }));
vi.mock("./loraPoller", () => ({ startPolling: vi.fn() }));
vi.mock("./eventLog", () => ({ emitEvent: vi.fn() }));
vi.mock("./mediaConsentReceipt", async importOriginal => ({
  ...await importOriginal<typeof import("./mediaConsentReceipt")>(), recordMediaConsent: mocks.recordMediaConsent,
}));

import { handleLoraUpload } from "./loraUpload";

function response() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authenticateRequest.mockResolvedValue({ id: 42 });
  mocks.getProfile.mockResolvedValue(null);
});

describe("portrait upload receipt gate", () => {
  it("requires an affirmative client decision distinct from the notice version", async () => {
    const res = response();
    await handleLoraUpload({ body: { portraitConsentVersion: PORTRAIT_CONSENT_VERSION } } as never, res as never);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(mocks.getProfile).not.toHaveBeenCalled();
    expect(mocks.recordMediaConsent).not.toHaveBeenCalled();
    expect(mocks.submitLoraTraining).not.toHaveBeenCalled();
  });

  it("never calls the training provider if the receipt fails to persist", async () => {
    const res = response();
    mocks.recordMediaConsent.mockResolvedValue("unavailable");
    const files = Array.from({ length: 5 }, () => ({
      buffer: Buffer.from("synthetic bytes, never decoded"), mimetype: "image/jpeg", originalname: "synthetic.jpg",
    }));
    await handleLoraUpload({ body: {
      portraitConsentVersion: PORTRAIT_CONSENT_VERSION, portraitConsentAccepted: "true",
    }, files } as never, res as never);
    expect(mocks.recordMediaConsent).toHaveBeenCalledWith(42, "portrait_training", PORTRAIT_CONSENT_VERSION);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(mocks.submitLoraTraining).not.toHaveBeenCalled();
  });
});
