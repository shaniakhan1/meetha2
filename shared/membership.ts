// Current standard membership offers. Existing members may have a different
// legacy or promotion price; their checkout and account terms still apply.
export const MEMBERSHIP_OFFERS = {
  monthly: { priceId: "price_1TafvrPMV5P3vLteuAss2HQB", price: "$19", period: "month" },
  annual: {
    priceId: "price_1TbNCKPMV5P3vLterPzZXdJ6",
    price: "$152",
    period: "year",
    // Verified active standard-price Payment Link for signed-out visitors.
    publicPaymentLink: "https://buy.stripe.com/4gMcN75JeaFZ0gv3pX6Vq0b",
  },
} as const;

export type MembershipCadence = keyof typeof MEMBERSHIP_OFFERS;

export function membershipRenewalCopy(cadence: MembershipCadence) {
  const { price, period } = MEMBERSHIP_OFFERS[cadence];
  return `Standard price: ${price} USD per ${period}, billed each ${period}. Renews automatically unless canceled before renewal. Confirm any discount and final total at checkout.`;
}
