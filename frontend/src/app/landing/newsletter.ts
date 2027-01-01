import { type FormEvent, useCallback, useState } from "react";

/**
 * The landing's two newsletter forms (the community section's and the footer's) behave as the owner's test site's do
 * (owner pick 2026-11-29, "Enabled, check on press"): Subscribe is always enabled; the browser checks the address on
 * press (type="email" + required: an empty or malformed address gets the browser's own message and nothing is sent); a
 * hidden "company" field no person sees catches form-filling bots. What a valid press then does is the page's
 * (routes/welcome.tsx, actions.subscribe).
 */

/** The form's own attributes, as on the site (the submit is always handled here, never posted). */
export const NEWSLETTER_FORM = { action: "#", method: "post" } as const;

/** What both email fields share: spread it on the <input>, then add id, className, value and onChange. */
export const EMAIL_FIELD = {
	type: "email",
	name: "email",
	required: true,
	autoComplete: "email",
	inputMode: "email",
	placeholder: "Your email address",
} as const;

/** The bot trap: in the form, but out of sight, out of the tab order and out of the accessibility tree. */
export const TRAP_FIELD = { type: "text", name: "company", tabIndex: -1, autoComplete: "off", "aria-hidden": true, hidden: true } as const;

/** The address a press sends, or null when the press must be dropped (the trap was filled, or nothing is left to send). */
export function acceptSubscription(email: string, trap: string): string | null {
	if (trap) return null;
	const address = email.trim();
	if (!address) return null;
	// TODO(human): STAK's own rules an address must pass before the mail app opens. The browser's type="email" check has
	// already run, but it accepts "a@b" (no dot in the domain) and any length. Return null to drop the press, or the
	// address (normalised if you choose). Keep "  a@b.co " -> "a@b.co" working: routes/__tests__/welcome.unit.test.tsx
	// checks it.
	return address;
}

/**
 * One newsletter form's state: `const form = useNewsletter(actions.subscribe)`, then
 * `<form {...NEWSLETTER_FORM} onSubmit={form.onSubmit}>`, the field (`{...EMAIL_FIELD} value={form.email}
 * onChange={(e) => form.setEmail(e.target.value)}`), the trap (`{...TRAP_FIELD} value={form.trap} onChange=...`) and
 * the Subscribe button (type="submit", never disabled by an empty field).
 */
export function useNewsletter(subscribe: (email: string) => void) {
	const [email, setEmail] = useState("");
	const [trap, setTrap] = useState("");
	const onSubmit = useCallback(
		(event: FormEvent<HTMLFormElement>) => {
			// the browser has checked the address before this runs (the form is not noValidate)
			event.preventDefault();
			const address = acceptSubscription(email, trap);
			if (address) subscribe(address);
		},
		[email, trap, subscribe],
	);
	return { email, setEmail, trap, setTrap, onSubmit };
}

/** @deprecated the old "grey until typed" rule: Community.tsx and Footer.tsx move to useNewsletter, then this goes. */
export function canSubscribe(email: string): boolean {
	return email.trim().length > 0;
}
