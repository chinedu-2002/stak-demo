import { createFileRoute, Link } from "@tanstack/react-router";
import "@/components/auth-layout.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { StakLogo } from "@/components/StakLogo";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/context/AuthContext";
import {
	alreadyDeleted,
	DELETE_ACCOUNT_PATH,
	DELETE_CONFIRM,
	DELETE_WARNING,
	DELETED_DATA,
	DELETED_HEADING,
	DELETED_LINE,
	DELETED_WHERE,
	deleteFailedLine,
	forgetDeletedAccountInThisBrowser,
	INTRO,
	KEPT_DATA,
	KEPT_HEADING,
	needsVerification,
	PAGE_TITLE,
	STEPS,
	unverifiedPasswordAccount,
	VERIFY_FIRST_TITLE,
	verifyFirstBody,
} from "@/data/deleteAccount";
import { deleteMyAccount } from "@/lib/api";
import { auth } from "@/lib/firebase";

export const Route = createFileRoute("/delete-account")({
	component: DeleteAccountPage,
});

const PRIMARY =
	"block w-full py-3.5 rounded-xl text-center font-semibold text-foreground bg-gradient-to-r from-orange-500 to-orange-400 hover:from-orange-600 hover:to-orange-500 transition-all active:scale-[0.98] shadow-lg shadow-orange-500/25";
const DANGER =
	"w-full py-3.5 rounded-xl font-semibold text-white bg-red-600 hover:bg-red-500 transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed";
const OUTLINE =
	"w-full py-3 rounded-xl font-medium dark:text-slate-300 text-slate-600 border dark:border-slate-700 border-slate-200 hover:border-slate-500 transition-all disabled:opacity-40 disabled:cursor-not-allowed";

/**
 * The page Google Play links to for account deletion (finish brief 4, W2; owner 2026-11-21). Public: signed out it
 * gives the steps and a Sign in that comes back here; signed in it deletes the account (DELETE /api/me) after the
 * site's dialog confirms it, then signs this browser out. An address that is not verified is asked to verify first,
 * as the server refuses it (403 email_not_verified). What is deleted and what is kept is said in every state.
 */
function DeleteAccountPage() {
	const { user, loading, logout, sendVerificationEmail } = useAuth();
	const [deleted, setDeleted] = useState(false);
	const [confirming, setConfirming] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const [failure, setFailure] = useState<string | null>(null);
	// the server refused the delete for an unverified address (403), whatever this browser thought
	const [refusedUnverified, setRefusedUnverified] = useState(false);
	// Firebase's own answer after a reload (null until one came back): the address may have been verified meanwhile
	const [verifiedNow, setVerifiedNow] = useState<boolean | null>(null);
	const [cooldown, setCooldown] = useState(0);
	const mounted = useRef(true);
	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
		};
	}, []);

	const uid = user?.uid ?? null;
	useEffect(() => {
		setVerifiedNow(null);
		setRefusedUnverified(false);
		setFailure(null);
	}, [uid]);

	const clientUnverified =
		!!user && unverifiedPasswordAccount({ emailVerified: verifiedNow ?? user.emailVerified, providerData: user.providerData });
	const verifyFirst = !!user && !deleted && (refusedUnverified || clientUnverified);

	/** Reads the account's verification again; once verified, a fresh token carries it to the server. */
	const recheck = useCallback(async () => {
		const u = auth.currentUser;
		if (!u) return;
		try {
			await u.reload();
			const now = auth.currentUser;
			if (!mounted.current || !now || now.uid !== u.uid) return;
			if (now.emailVerified) await now.getIdToken(true).catch(() => undefined);
			if (!mounted.current) return;
			setVerifiedNow(now.emailVerified);
			if (now.emailVerified) setRefusedUnverified(false);
		} catch {
			// offline, or the account is gone (Firebase then signs this browser out by itself)
		}
	}, []);

	// While the page asks for verification: check on arrival and each time the person comes back to this tab.
	useEffect(() => {
		if (!verifyFirst) return;
		void recheck();
		const onVisible = () => {
			if (document.visibilityState === "visible") void recheck();
		};
		document.addEventListener("visibilitychange", onVisible);
		return () => document.removeEventListener("visibilitychange", onVisible);
	}, [verifyFirst, recheck]);

	useEffect(() => {
		if (cooldown <= 0) return;
		const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
		return () => clearTimeout(t);
	}, [cooldown]);

	// The verify-email page's own resend, words and all.
	async function handleResend() {
		if (cooldown > 0) return;
		try {
			await sendVerificationEmail();
			setCooldown(60);
			toast.success("Verification email resent!");
		} catch {
			toast.error("Couldn't resend. Please try again.");
		}
	}

	/** The account is gone: this browser forgets it and signs out (only if it is still the session: a switch elsewhere is left alone). */
	async function finish(owner: string) {
		forgetDeletedAccountInThisBrowser(owner);
		if (mounted.current) {
			setDeleted(true);
			setConfirming(false);
		}
		if (auth.currentUser?.uid === owner) await logout().catch(() => undefined);
	}

	async function handleDelete() {
		if (!user || deleting) return;
		const owner = user.uid;
		setDeleting(true);
		setFailure(null);
		try {
			await deleteMyAccount();
			await finish(owner);
		} catch (error) {
			if (alreadyDeleted(error)) {
				await finish(owner);
				return;
			}
			if (!mounted.current) return;
			if (needsVerification(error)) {
				setConfirming(false);
				setRefusedUnverified(true);
				return;
			}
			// nothing was deleted: the account stays signed in, and the line under the button says so
			setFailure(deleteFailedLine(error));
		} finally {
			if (mounted.current) setDeleting(false);
		}
	}

	if (loading) {
		return (
			<div className="flex items-center justify-center min-h-screen bg-[#0f1629]">
				<div className="w-8 h-8 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
			</div>
		);
	}

	const email = user?.email ?? "";

	return (
		<div className="original-auth-screen relative flex flex-col items-center justify-center min-h-screen bg-[#0f1629] px-6">
			<Link to="/welcome" className="absolute top-5 left-6 flex items-center gap-2 hover:opacity-80 transition-opacity z-10">
				<StakLogo size={28} />
				<span className="text-foreground text-base font-bold tracking-wider">STAK</span>
			</Link>

			<div className="relative z-10 w-full max-w-sm space-y-6 text-left">
				<div>
					<h1 className="text-[26px] font-extrabold text-foreground">{PAGE_TITLE}</h1>
					{deleted ? (
						<p role="status" className="mt-2 text-foreground font-medium">
							{DELETED_LINE}
						</p>
					) : user ? (
						<p className="dark:text-slate-400 text-slate-500 mt-1 text-sm">
							Signed in as <span className="text-foreground font-medium">{email}</span>
						</p>
					) : (
						<p className="dark:text-slate-400 text-slate-500 mt-1">{INTRO}</p>
					)}
				</div>

				{!deleted && !user && (
					<>
						<ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed dark:text-slate-300 text-slate-600">
							{STEPS.map((step) => (
								<li key={step}>{step}</li>
							))}
						</ol>
						<Link to="/login" search={{ redirect: DELETE_ACCOUNT_PATH }} className={PRIMARY}>
							Sign in
						</Link>
					</>
				)}

				{verifyFirst && (
					<section aria-labelledby="verify-first" className="space-y-3 rounded-xl border border-orange-500/20 bg-orange-500/10 p-4">
						<h2 id="verify-first" className="text-sm font-semibold text-foreground">
							{VERIFY_FIRST_TITLE}
						</h2>
						<p className="text-sm leading-relaxed dark:text-slate-300 text-slate-600">{verifyFirstBody(email)}</p>
						{/* verify, then delete here: no automatic removal is promised (D14, data/deleteAccount.ts) */}
						<button type="button" onClick={handleResend} disabled={cooldown > 0} className={OUTLINE}>
							{cooldown > 0 ? `Resend in ${cooldown}s` : "Resend verification email"}
						</button>
					</section>
				)}

				<section aria-labelledby="deleted-data" className="space-y-2 rounded-xl border border-slate-700/60 bg-[#1a2332]/60 p-4">
					<h2 id="deleted-data" className="text-sm font-semibold text-foreground">
						{DELETED_HEADING}
					</h2>
					<ul className="list-disc space-y-1 pl-5 text-sm dark:text-slate-300 text-slate-600">
						{DELETED_DATA.map((item) => (
							<li key={item}>{item}</li>
						))}
					</ul>
					<p className="text-xs dark:text-slate-400 text-slate-500">{DELETED_WHERE}</p>
				</section>

				<section aria-labelledby="kept-data" className="space-y-2 rounded-xl border border-slate-700/60 bg-[#1a2332]/60 p-4">
					<h2 id="kept-data" className="text-sm font-semibold text-foreground">
						{KEPT_HEADING}
					</h2>
					<p className="text-sm leading-relaxed dark:text-slate-300 text-slate-600">{KEPT_DATA}</p>
				</section>

				{!deleted && user && !verifyFirst && (
					<button
						type="button"
						onClick={() => {
							setFailure(null);
							setConfirming(true);
						}}
						className={DANGER}
					>
						Delete account
					</button>
				)}
			</div>

			<Dialog
				open={confirming}
				onOpenChange={(open) => {
					// the request cannot be called back: the dialog stays until it has an answer
					if (!deleting) setConfirming(open);
				}}
			>
				<DialogContent id="delete-account-confirm" className="sm:max-w-sm">
					<DialogHeader>
						<DialogTitle>Delete account</DialogTitle>
						<DialogDescription>{DELETE_WARNING}</DialogDescription>
					</DialogHeader>
					{failure && (
						<p role="alert" className="text-sm text-red-500 dark:text-red-400">
							{failure}
						</p>
					)}
					<DialogFooter>
						<button type="button" onClick={() => setConfirming(false)} disabled={deleting} className={`${OUTLINE} sm:w-auto sm:px-5`}>
							Cancel
						</button>
						<button
							type="button"
							onClick={handleDelete}
							disabled={deleting}
							aria-busy={deleting || undefined}
							className={`${DANGER} sm:w-auto sm:px-5`}
						>
							{DELETE_CONFIRM}
						</button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
