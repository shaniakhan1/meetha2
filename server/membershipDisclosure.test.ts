import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MembershipCheckoutButton } from "../client/src/components/MembershipCheckoutButton";
import { MEMBERSHIP_OFFERS } from "@shared/membership";
import { MEMBERSHIP_PRICES, STRIPE_PRODUCTS } from "./products";

describe("recurring membership checkout disclosures", () => {
  it.each([
    ["monthly", "$19", "month"] as const,
    ["annual", "$152", "year"] as const,
  ])("shows the actual standard %s offer and cancellation location alongside the CTA", (cadence, price, period) => {
    const text = renderToStaticMarkup(createElement(MembershipCheckoutButton, {
      cadence, onClick: () => undefined, pending: false, className: "fixture",
    }));
    expect(text).toContain(`Membership: ${price} / ${period}`);
    expect(text).toContain(`${price} USD per ${period}, billed each ${period}`);
    expect(text).toContain("Renews automatically unless canceled before renewal");
    expect(text).toContain("Profile → Manage Membership");
    expect(text).toContain("mailto:hello@meetha.studio");
    const id = text.match(/aria-describedby="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    expect(text).toContain(`id="${id}"`);
    expect(MEMBERSHIP_OFFERS[cadence].priceId).toBe(MEMBERSHIP_PRICES[cadence]);
  });

  it("binds the signed-out annual CTA to the verified $152 link rather than a stale build-time variable", () => {
    const homepage = readFileSync(new URL("../client/src/pages/home/HomePrimitives.tsx", import.meta.url), "utf8");
    expect(MEMBERSHIP_OFFERS.annual).toMatchObject({
      price: "$152",
      period: "year",
      publicPaymentLink: "https://buy.stripe.com/4gMcN75JeaFZ0gv3pX6Vq0b",
    });
    expect(homepage).toContain("MEMBERSHIP_OFFERS.annual.publicPaymentLink");
    expect(homepage).not.toContain("VITE_STRIPE_STARTER_ANNUAL_LINK");
    expect(homepage).toContain("import.meta.env.VITE_STRIPE_STARTER_LINK");
  });

  it("keeps every currently reachable recurring purchase entry alongside disclosure", () => {
    const pages = {
      "Generate.tsx": 4, "Dashboard.tsx": 4, "Profile.tsx": 3, "home/HomePrimitives.tsx": 1,
    } as const;
    for (const [page, count] of Object.entries(pages)) {
      const source = readFileSync(new URL(`../client/src/pages/${page}`, import.meta.url), "utf8");
      expect(source.match(/<MembershipCheckoutButton\b/g), page).toHaveLength(count);
    }
  });

  it("does not redefine the one-time Spark Pack as a membership", () => {
    expect(STRIPE_PRODUCTS.sparkPack.amount).toBe(500);
    expect(STRIPE_PRODUCTS.sparkPack.description).toContain("One-time purchase");
    expect(Object.values(MEMBERSHIP_OFFERS).map(offer => String(offer.priceId))).not.toContain(STRIPE_PRODUCTS.sparkPack.priceId);
  });
});
