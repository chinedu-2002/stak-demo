import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { ApiError, getProfile } from "@/lib/api";
import { PUSH_FORWARD } from "./motion";

const EXPIRED_SESSION_CODES = new Set([
	"auth/user-disabled",
	"auth/user-not-found",
	"auth/user-token-expired",
	"auth/invalid-user-token",
	"auth/id-token-revoked",
]);

/** Finish authentication only after the profile is ready; service failures leave the session retryable. */
export function usePostAuthRedirect() {
	const { user, loading, logout } = useAuth();
	const navigate = useNavigate();
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);
	const [attempt, setAttempt] = useState(0);

	useEffect(() => {
		if (loading || !user) {
			setPending(false);
			return;
		}

		const signedInUser = user;
		let active = true;
		const controller = new AbortController();
		let timeout: ReturnType<typeof setTimeout> | undefined;
		setError(null);
		setPending(true);

		async function verifyEmail() {
			await navigate({
				to: "/check-email",
				search: { purpose: "verify", email: signedInUser.email ?? undefined },
				replace: true,
				viewTransition: PUSH_FORWARD,
			});
		}

		async function finish() {
			try {
				await signedInUser.reload();
				if (!active) return;
				await signedInUser.getIdToken(true);
				if (!active) return;

				const isPasswordAccount = signedInUser.providerData.some((provider) => provider.providerId === "password");
				if (isPasswordAccount && !signedInUser.emailVerified) {
					await verifyEmail();
					return;
				}

				timeout = setTimeout(() => controller.abort(), 15_000);
				try {
					await getProfile({ signal: controller.signal });
				} catch (reason) {
					if (!active) return;
					if (reason instanceof ApiError && reason.code === "email_not_verified") {
						await verifyEmail();
						return;
					}
					throw reason;
				}
				clearTimeout(timeout);
				if (!active) return;
				await signedInUser.getIdToken(true);
				if (!active) return;
				const result = await signedInUser.getIdTokenResult();
				if (!active) return;
				await navigate({
					to: result.claims.onboardingCompleted === true ? "/home" : "/onboarding",
					replace: true,
					viewTransition: PUSH_FORWARD,
				});
			} catch (reason) {
				if (!active) return;
				const code = (reason as { code?: string })?.code;
				if ((reason instanceof ApiError && reason.status === 401) || (code && EXPIRED_SESSION_CODES.has(code))) {
					setError("Your session expired. Please sign in again.");
					await logout().catch(() => {});
				} else {
					setError("You are signed in, but we couldn't load your account. Check your connection and try again.");
				}
			} finally {
				clearTimeout(timeout);
				if (active) setPending(false);
			}
		}

		void finish();
		return () => {
			active = false;
			clearTimeout(timeout);
			controller.abort();
		};
	}, [user, loading, navigate, logout, attempt]);

	return {
		error,
		pending,
		retry: () => {
			setError(null);
			setAttempt((value) => value + 1);
		},
	};
}
