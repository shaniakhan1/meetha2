import { describe, expect, it, vi } from "vitest";
import { sendWelcomeEmail } from "./email";

const { send } = vi.hoisted(() => ({
  send: vi.fn(async (_message: { to: string; replyTo: string; subject: string; html: string; text: string }) => ({ error: null })),
}));
vi.mock("resend", () => ({ Resend: class { emails = { send }; } }));
vi.mock("./env", () => ({ ENV: { resendApiKey: "test-key" } }));

describe("Meetha account confirmation", () => {
  it("preserves delivery with account setup and support copy only in HTML and text", async () => {
    await sendWelcomeEmail({
      to: "member@example.test",
      name: "Synthetic",
      generateUrl: "https://example.test/generate",
      templatesUrl: "https://example.test/templates",
    });
    expect(send).toHaveBeenCalledTimes(1);
    const [msg] = send.mock.calls[0];
    expect(msg.to).toBe("member@example.test");
    expect(msg.replyTo).toBe("hello@meetha.studio");
    expect(msg.subject).toBe("Your Meetha account is ready");
    for (const body of [msg.html, msg.text]) {
      expect(body).toContain("Your Meetha account is ready");
      expect(body).toContain("hello@meetha.studio");
      expect(body).not.toMatch(/free generation|template library|example\.test\/(generate|templates)|cinematic portraits|visual identity/i);
    }
  });
});
