import { createRootRoute, Outlet, useLocation, useRouterState } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import { type CSSProperties, useEffect, useRef } from "react";
import { Toaster } from "sonner";
import { FitCanvas, useCanvasSize, zoomString } from "@/app/FitCanvas";
import { NotFound } from "@/app/NotFound";
import { useDocumentTitle } from "@/app/titles";
import { isDesktopAppPath, isShellPath } from "@/app/paths";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { logEvent } from "@/lib/firebase";

export const Route = createRootRoute({
	component: Root,
	notFoundComponent: NotFound,
});

/**
 * Two surfaces share the router: the desktop app rebuilt from the Figma desktop frames (rendered bare,
 * it scrolls the document) and the marketing landing page at /welcome, which keeps the fixed scroll
 * container its desktop canvas measures itself against. Everything is dark.
 */
function Root() {
	const location = useLocation();
	const isDesktopApp = isDesktopAppPath(location.pathname);
	const scrollRef = useRef<HTMLDivElement>(null);
	const size = useCanvasSize();
	const notFound = useRouterState({ select: (s) => s.matches.some((m) => m.globalNotFound || m.status === "notFound") });
	useDocumentTitle(location.pathname);

	useEffect(() => {
		document.documentElement.classList.add("dark");
		if ("scrollRestoration" in history) history.scrollRestoration = "manual";
	}, []);

	useEffect(() => {
		document.documentElement.style.backgroundColor = isDesktopApp ? "#0a1020" : "";
		// lets the document scroll (styles.css `html.stak-desktop`): the frames run 1024-2050 tall, a laptop window ~730
		document.documentElement.classList.toggle("stak-desktop", isDesktopApp);
	}, [isDesktopApp]);

	useEffect(() => {
		scrollRef.current?.scrollTo({ top: 0, behavior: "instant" });
		window.scrollTo({ top: 0, behavior: "instant" });
		document.body.style.overflow = "";
		logEvent("page_view", { page_path: location.pathname });
	}, [location.pathname]);

	// on the auth pages a top-centre toast covered Back (627 / 63 on the frames; 10 px at 1280 x 800): there the toasts
	// centre over the form area, right of the 600-px brand panel, by moving half the panel (300 canvas px, zoomed below 1440
	// and past 2560). Below 1024 the auth pages reflow (the brand panel gives way), so the toasts centre on the window.
	const onAuthPage = ["/login", "/signup", "/forgot-password", "/check-email", "/reset-password"].includes(location.pathname);
	// The toaster sits outside the canvas: past 2560 its offset, width and gap take the canvas zoom (--stak-zoom-up, 1 up to
	// 2560) like the toast itself (styles.css .stak-toast), so the toasts grow with the app; below 640 they centre on the
	// window, 16 from the top, or on the shell pages where the phone content starts (under the 64 top bar + 16), so they
	// never cover the menu button (styles.css .stak-toaster / .stak-toaster-shell).
	const toasterStyle = {
		"--width": "calc(356px * var(--stak-zoom-up, 1))",
		"--gap": "calc(14px * var(--stak-zoom-up, 1))",
		...(onAuthPage ? { translate: "calc(300px * var(--stak-zoom, 1) * (1 - var(--stak-compact, 0))) 0" } : {}),
	} as CSSProperties;
	const toaster = isDesktopApp ? (
		// the desktop app's toasts take the one toast its frames draw (2:3234, styles.css .stak-toast)
		<Toaster
			position="top-center"
			theme="dark"
			className={isShellPath(location.pathname) ? "stak-toaster stak-toaster-shell" : "stak-toaster"}
			offset="calc(24px * var(--stak-zoom-up, 1))"
			toastOptions={{ unstyled: true, classNames: { toast: "stak-toast" } }}
			style={toasterStyle}
		/>
	) : (
		<Toaster
			position="top-center"
			theme="dark"
			richColors
			toastOptions={{ style: { background: "#1a2744", border: "1px solid rgba(99,102,241,0.35)", color: "#f1f5f9", fontWeight: 600 } }}
		/>
	);

	if (isDesktopApp) {
		// The shell pages carry their own <main> (AppShell's content area) and a top-level banner / complementary landmark
		// (the phone top bar <header>, the rail <aside>): the boundary around them is a plain div, so no main is nested in
		// another and the bar is exposed as the page's banner. The standalone pages (auth, onboarding, splash) have no main
		// of their own: the boundary stays theirs. Both are plain blocks with the same class (no pixel changes). The toaster
		// sits beside the boundary, so a toast survives the boundary's element changing between the two kinds of page.
		return (
			<>
				<ErrorBoundary tagName={isShellPath(location.pathname) ? "div" : "main"} className="min-h-full">
					<FitCanvas>
						<Outlet />
					</FitCanvas>
				</ErrorBoundary>
				{toaster}
			</>
		);
	}

	// The 404 page renders out here, outside the canvas (its approved look up to 2560 is the plain, unzoomed page). Past
	// 2560 it grows with the rest of the app: the whole surface takes the big regime's zoom (and NotFound's fillHeight
	// divides by it). The landing page (/welcome) keeps its own canvases and is never zoomed. The 404 carries its own
	// <main> (NotFound.tsx), so the boundary around it is a plain div, as on the shell pages: one main per page (review
	// round 2 measured two, nested). The landing page has none of its own, so the boundary stays its main.
	const bigNotFound = notFound && size.regime === "big";
	return (
		<div
			className="fixed inset-0 flex flex-col bg-background"
			style={bigNotFound ? ({ zoom: size.zoom, "--stak-zoom": zoomString(size.zoom) } as CSSProperties) : undefined}
		>
			<div
				ref={scrollRef}
				data-scroll-root
				className="flex-1 overflow-y-auto overscroll-y-contain [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
			>
				<ErrorBoundary tagName={notFound ? "div" : "main"} className="min-h-full">
					<Outlet />
				</ErrorBoundary>
			</div>
			{toaster}
			<TanStackRouterDevtools position="bottom-right" />
		</div>
	);
}
