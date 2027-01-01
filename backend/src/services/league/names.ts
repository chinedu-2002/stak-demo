// Public names and photos on the League boards (design.md section 7). One source
// for both platforms: the Firebase Auth user record (displayName, photoURL).
import type { Account, BoardPhoto } from "./model.js";

export const FALLBACK_NAME = "STAK User"; // the website's own fallback
const PUBLIC_MAX = 24;
const PROFILE_MAX = 40;
const LINK_RE = /@|:\/\/|www\./i;
const CONTROL_RE = /[\p{Cc}\p{Cf}]/gu;
const NAME_CHARS_RE = /^[\p{L}\p{M}\p{N} .'-]+$/u;
const OWN_PHOTO_PATH_RE = /\/api\/league\/photos\/(ph_[A-Za-z0-9]{20})\/?$/;
export const PHOTO_ID_RE = /^ph_[A-Za-z0-9]{20}$/;
export const PUBLIC_ID_RE = /^p_[A-Za-z0-9]{12}$/;

/** Whitespace runs -> one space, control and format characters dropped, trimmed. */
export function cleanName(raw: unknown): string {
	if (typeof raw !== "string") return "";
	return raw.replace(/\s+/g, " ").replace(CONTROL_RE, "").replace(/ {2,}/g, " ").trim();
}

/** The apps' capitalizeWords rule: first letter of each word upper-cased, the rest as typed. */
export function capitalizeWords(s: string): string {
	return s
		.split(" ")
		.filter((w) => w.length > 0)
		.map((w) => {
			const chars = Array.from(w);
			return chars[0].toUpperCase() + chars.slice(1).join("");
		})
		.join(" ");
}

function truncate(s: string, max: number): string {
	const chars = Array.from(s);
	return chars.length > max ? chars.slice(0, max).join("") : s;
}

/**
 * "emeka okafor" -> "Emeka O."; one word stays one word; at most 24 characters.
 * Empty, or anything that looks like an email or a link, -> "STAK User".
 */
export function publicName(raw: unknown): string {
	const cleaned = cleanName(raw);
	if (!cleaned || LINK_RE.test(cleaned)) return FALLBACK_NAME;
	const words = capitalizeWords(cleaned).split(" ");
	if (words.length === 1) return truncate(words[0], PUBLIC_MAX);
	const lastInitial = Array.from(words[words.length - 1])[0];
	return `${truncate(words[0], PUBLIC_MAX - 3)} ${lastInitial}.`;
}

/** One upper-case letter for the avatar fallback. */
export function initialOf(name: string): string {
	const chars = Array.from(name);
	const pick = chars.find((c) => /\p{L}/u.test(c)) ?? chars.find((c) => c.trim().length > 0) ?? "S";
	return Array.from(pick.toUpperCase())[0];
}

export type NameCheck = { ok: true; name: string } | { ok: false; reason: "length" | "characters" | "link" };

/**
 * PUT /me/profile rules: 1-40 characters after trimming; letters (any script), digits,
 * spaces, ".", "'", "-"; no "@", "://", "www.". Typographic apostrophes (iOS smart
 * punctuation) count as "'". Returns the capitalized name to store.
 */
export function checkProfileName(raw: string): NameCheck {
	const cleaned = cleanName(raw.replace(/[‘’ʼ]/g, "'"));
	if (cleaned.length === 0) return { ok: false, reason: "length" };
	if (LINK_RE.test(cleaned)) return { ok: false, reason: "link" };
	if (Array.from(cleaned).length > PROFILE_MAX) return { ok: false, reason: "length" };
	if (!NAME_CHARS_RE.test(cleaned)) return { ok: false, reason: "characters" };
	return { ok: true, name: capitalizeWords(cleaned) };
}

/** True when `url` points at a photo this API serves. */
export function isOwnPhotoUrl(url: string | null | undefined): boolean {
	if (!url) return false;
	try {
		return OWN_PHOTO_PATH_RE.test(new URL(url).pathname);
	} catch {
		return false;
	}
}

/**
 * Anyone can set their own Auth photoURL through the REST API, so the board only
 * passes through our own photos (the id must be the one this account uploaded) and
 * Google account photos. Anything else -> null (clients draw the initial).
 */
export function boardPhoto(
	authPhotoURL: string | null | undefined,
	account: Pick<Account, "photoId" | "photoHidden"> | null,
): BoardPhoto | null {
	if (!authPhotoURL || account?.photoHidden) return null;
	let url: URL;
	try {
		url = new URL(authPhotoURL);
	} catch {
		return null;
	}
	const own = OWN_PHOTO_PATH_RE.exec(url.pathname);
	if (own) return account?.photoId === own[1] ? { own: own[1] } : null;
	if (url.protocol === "https:" && url.hostname === "lh3.googleusercontent.com") return { url: url.toString() };
	return null;
}

/** Absolute photo URL for one response; own photos are built on the caller's API base. */
export function photoUrl(photo: BoardPhoto | null, apiBase: string): string | null {
	if (!photo) return null;
	if ("own" in photo) return `${apiBase}/api/league/photos/${photo.own}`;
	return photo.url;
}
