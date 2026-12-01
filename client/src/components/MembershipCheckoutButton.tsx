import React, { useId } from "react";
import { MEMBERSHIP_OFFERS, membershipRenewalCopy, type MembershipCadence } from "@shared/membership";

export function MembershipCheckoutButton({
  cadence, onClick, pending, className, wrapperClassName, dark = false, action = "Membership",
}: {
  cadence: MembershipCadence;
  onClick: () => void;
  pending: boolean;
  className: string;
  wrapperClassName?: string;
  dark?: boolean;
  action?: string;
}) {
  const disclosureId = useId();
  const offer = MEMBERSHIP_OFFERS[cadence];
  return (
    <div className={wrapperClassName}>
      <button type="button" disabled={pending} onClick={onClick} className={className} aria-describedby={disclosureId}>
        {pending ? "Opening checkout..." : `${action}: ${offer.price} / ${offer.period}`}
      </button>
      <p id={disclosureId} className={`mt-2 font-sans text-xs leading-relaxed ${dark ? "text-cream/85" : "text-charcoal-soft"}`}>
        {membershipRenewalCopy(cadence)} For cancellation, open Profile → Manage Membership to reach Stripe.
        {" "}If cancellation isn’t available there, email <a className="underline" href="mailto:hello@meetha.studio">hello@meetha.studio</a>.
      </p>
    </div>
  );
}
