import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { leagueKeys, useLeagueMe } from "@/hooks/useLeague";
import { clearLeaguePhoto, type LeagueMeResponse, uploadLeaguePhoto } from "@/lib/api";
import { auth } from "@/lib/firebase";
import { isLeaguePhoto, leaguePhotoUpload, photoErrorLine } from "@/lib/leaguePhoto";

/**
 * The Profile avatar's photo and its Change photo / Remove photo (finish brief 4, W3; owner 2026-11-21, answer 9). The
 * avatar shows the board's photo, as the apps' avatar circles do (decision O1): the league's own answer for this player
 * (GET /api/league/me `player.photoURL`), then the Google account's photo, then the initial (the caller draws it when
 * `sources` is empty or every one fails to load). Until the league answers, the account's photo stands in.
 */
export function useLeaguePhoto() {
	const { user } = useAuth();
	const uid = user?.uid ?? null;
	const queryClient = useQueryClient();
	const me = useLeagueMe();
	// what this page uploaded or removed: it wins over a league answer that may still be on its way
	const [changed, setChanged] = useState<{ url: string | null } | null>(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const busyRef = useRef(false);

	const google = user?.providerData.find((p) => p.providerId === "google.com")?.photoURL ?? null;
	const board = changed ? changed.url : me.data ? me.data.player.photoURL : (user?.photoURL ?? null);
	const sources = [board, google].filter((url, i, all): url is string => !!url && all.indexOf(url) === i);
	// Remove photo clears only a photo uploaded to the league (a Google photo is the account's own)
	const own = isLeaguePhoto(board);

	/** The new photo (or none) everywhere the league is read: this player's GET /me answer and every board. */
	const settle = useCallback(
		(url: string | null) => {
			setChanged({ url });
			queryClient.setQueryData<LeagueMeResponse>(leagueKeys.me(uid), (old) => (old ? { ...old, player: { ...old.player, photoURL: url } } : old));
			queryClient.invalidateQueries({ queryKey: leagueKeys.boards });
			// the account's own photoURL changed on the server too
			auth.currentUser?.reload().catch(() => {});
		},
		[queryClient, uid],
	);

	const run = useCallback(async (work: () => Promise<string | null>) => {
		if (busyRef.current) return;
		busyRef.current = true;
		setBusy(true);
		setError(null);
		try {
			settle(await work());
		} catch (e) {
			setError(photoErrorLine(e));
		} finally {
			busyRef.current = false;
			setBusy(false);
		}
	}, [settle]);

	const change = useCallback(
		(file: File) => run(async () => (await uploadLeaguePhoto(await leaguePhotoUpload(file))).photoURL),
		[run],
	);
	const remove = useCallback(() => run(async () => (await clearLeaguePhoto()).photoURL), [run]);

	return { sources, own, busy, error, change, remove };
}
