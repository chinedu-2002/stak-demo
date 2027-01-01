/**
 * The website's account deletion page, /delete-account (finish brief 4, W2; the owner's answers of 2026-11-21: 8 "yes"
 * to the page Google Play asks for, 5 "yes" to the server check, 3 "no it should be store in STAk database" and then
 * "Keep, still linked"). Google Play's web link to request account deletion: the page names the app, gives the steps,
 * and says which data is deleted and which is kept. Its words and rules live here, so the unit tests hold them to the
 * letter. The apps' own words are reused where they exist (android ui/live/LeagueContract.kt DeleteAccountText).
 */

/** The page's address: public, signed in or not (the root layout lets it show without an account). */
export const DELETE_ACCOUNT_PATH = "/delete-account" as const;

export const PAGE_TITLE = "Delete your STAK account";

export const INTRO = "You can delete your STAK account at any time, here on the website or in the STAK app.";

/** The two ways to delete, as steps. */
export const STEPS = ["On the website: Sign in, then tap Delete account.", "In the STAK app: Profile → Delete account"] as const;

/**
 * What goes (design 9.10: the league data, its place on the boards and the photos, users/{uid} with the profile, the
 * Firebase login), on the website and in the apps alike. The daily Playground questions are the backend's per-account
 * cache of the questions made for the account each day, playgroundCache/{uid}_{dayKey} (routes/playground.ts): deleted
 * with the account, as it is no activity record (lead ruling D16 of brief 4b, the backend's B10; this line is its twin).
 */
export const DELETED_HEADING = "What’s deleted";
export const DELETED_DATA = [
	"Your login",
	"Your profile",
	"Your practice portfolio and trades",
	"Your place on the leaderboard and your league photo",
	"Your daily Playground questions",
] as const;
export const DELETED_WHERE = "On the website and in the STAK app.";

/**
 * What stays (owner, 2026-11-21: the activity records stay in the STAK database, still linked to the account's id;
 * backend services/accountDeletion.ts leaves `swipes`, `sessions` and `events` as they are).
 */
export const KEPT_HEADING = "What’s kept";
export const KEPT_DATA =
	"A record of your activity in STAK (the cards you swiped, the days you visited and in-app events) is kept in STAK’s database after your account is deleted.";

/**
 * The apps' confirmation for a live account (DeleteAccountText.LIVE_WARNING: "... everywhere: this phone, the website
 * and the leaderboard. It can’t be undone."), said from the website: this browser for this phone, the app for the
 * website.
 */
export const DELETE_WARNING = "This deletes your STAK account everywhere: this browser, the STAK app and the leaderboard. It can’t be undone.";

/** The apps' button in their confirmation (android ui/profile/ProfileScreen.kt). */
export const DELETE_CONFIRM = "Delete my account";

export const DELETED_LINE = "Your STAK account was deleted.";

/**
 * Signed in with an address that is not verified: the server refuses the delete (403 email_not_verified). The page says
 * only this: verify the address (the verify-email page's own resend sits under these words), then delete here. It
 * promises no automatic removal (lead ruling D14 of brief 4b): the backend's cleanup of unverified accounts (routes/ipos.ts
 * deleteUnverifiedAccounts) is an in-process node-cron that runs only while a server instance is up, and it never removes
 * an unverified account that finished onboarding.
 */
export const VERIFY_FIRST_TITLE = "Verify your email first";
export const verifyFirstBody = (email: string) =>
	`${email} isn’t verified yet. Open the link in your verification email, then come back here to delete your account.`;

/** The error body's fields a failed delete is told apart by: the HTTP status (none = no answer at all) and the API's code. */
type Failure = { status?: unknown; code?: unknown } | null | undefined;

const statusOf = (error: unknown): number | null => {
	const s = (error as Failure)?.status;
	return typeof s === "number" ? s : null;
};
const codeOf = (error: unknown): string | null => {
	const c = (error as Failure)?.code;
	return typeof c === "string" ? c : null;
};

/**
 * The line under "Delete my account" when the delete did not go through, word for word the apps'
 * (DeleteAccountText.failed): no answer at all reads as the network line, any other failure as the generic one.
 */
export function deleteFailedLine(error: unknown): string {
	return (statusOf(error) === null ? "Couldn’t reach STAK." : "Something went wrong.") + " Your account wasn’t deleted.";
}

/** The server says the account is already deleted (401 account_deleted, B9): the delete is done, not failed. */
export function alreadyDeleted(error: unknown): boolean {
	return statusOf(error) === 401 && codeOf(error) === "account_deleted";
}

/** The server refused an address that is not verified (authMiddleware's 403 email_not_verified). */
export function needsVerification(error: unknown): boolean {
	return statusOf(error) === 403 && codeOf(error) === "email_not_verified";
}

/** A signed-in account the server will refuse until its address is verified: an email/password one, unverified (login.tsx's own test). */
export function unverifiedPasswordAccount(user: { emailVerified: boolean; providerData: readonly { providerId: string }[] }): boolean {
	return user.providerData[0]?.providerId === "password" && !user.emailVerified;
}

/**
 * Whether a localStorage key is this browser's copy of the account's daily Playground questions: hooks/useDailyContent.ts
 * keeps each day's questions per type under `stak:gen:v2:{uid}:{dayKey}:{type}` (`stak:gen:v1:`, the same shape, before
 * 2026-06-21), with no end date. They go with the account (lead ruling D16 of brief 4b: the page lists them under What’s
 * deleted, and its confirmation says "everywhere: this browser"). Exactly that account's: the uid is the whole segment
 * after the version, with only the day and the type after it, so another account's keys in this browser stay, one whose
 * uid begins with this uid included.
 */
export function isPlaygroundQuestionsKey(key: string, uid: string): boolean {
	const version = /^stak:gen:v\d+:/.exec(key);
	if (!version || uid === "") return false;
	const rest = key.slice(version[0].length);
	return rest.startsWith(`${uid}:`) && rest.slice(uid.length + 1).split(":").length === 2;
}

/**
 * What this browser keeps of a deleted account goes with it ("everywhere: this browser"): the per-account keys the
 * site writes (AuthContext's list: the guest swipe count and the deck order), the account's daily Playground questions
 * (isPlaygroundQuestionsKey; brief 4b D16) and the last-account note when it names it.
 */
export function forgetDeletedAccountInThisBrowser(uid: string): void {
	try {
		localStorage.removeItem(`daily-swipe-state:${uid}`);
		localStorage.removeItem(`stak-deck-order:${uid}`);
		const questions: string[] = [];
		for (let i = 0; i < localStorage.length; i++) {
			const key = localStorage.key(i);
			if (key !== null && isPlaygroundQuestionsKey(key, uid)) questions.push(key);
		}
		for (const key of questions) localStorage.removeItem(key);
		if (localStorage.getItem("last-user-uid") === uid) localStorage.removeItem("last-user-uid");
	} catch {
		// storage blocked: nothing kept to remove
	}
}
