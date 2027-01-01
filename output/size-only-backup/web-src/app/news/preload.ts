import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

type Target = { to: "/news" } | { to: "/news/$id"; params: { id: string } } | { to: "/stocks/$symbol"; params: { symbol: string } };

/**
 * The prototype's News edges are INSTANT (the Apple story -> its article, Back) or a 300 ms push (View in My STAK).
 * The routes are code-split and only preload on hover intent, so a quick first click would wait for the next screen's
 * code; this loads the screens a News page leads to once the page is idle. The routes have no loaders: only code.
 */
export function usePreloadNext(targets: readonly Target[]) {
	const router = useRouter();
	// the targets are literals of the calling page; they are read once, when it mounts
	// biome-ignore lint/correctness/useExhaustiveDependencies: the list is constant per page
	useEffect(() => {
		const run = () => {
			for (const target of targets) Promise.resolve(router.preloadRoute(target as never)).catch(() => {});
		};
		const w = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
		if (w.requestIdleCallback) {
			const id = w.requestIdleCallback(run, { timeout: 1500 });
			return () => w.cancelIdleCallback?.(id);
		}
		const t = window.setTimeout(run, 300);
		return () => window.clearTimeout(t);
	}, [router]);
}
