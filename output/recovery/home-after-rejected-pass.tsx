import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { HomeContent } from "@/app/home/HomeContent";
import { HomeSkeleton } from "@/app/home/HomeSkeleton";
import { PageHeader } from "@/app/PageHeader";
import { useAccountDisplay } from "@/app/useAccountDisplay";
import { NotificationsPanel } from "@/app/notifications/NotificationsPanel";
import { useProfileStats } from "@/app/profile/stats";

type NotificationsVariant = "list" | "empty";
/** The search without the panel's parameter (the bell closing a deep-linked panel; the panel itself does the same on Esc / a press outside). */
const withoutNotifications = ({ notifications: _dropped, ...rest }: Record<string, unknown>) => rest;
/**
 * The screen map's forms are /home?firstRun=1, ?loading=1, ?notifications=1 and ?notifications=empty; onboarding's last
 * step navigates with `firstRun: true`. Each value is kept as it came (1 stays the number 1, true stays true), so the
 * router never re-serialises the URL on load (a second navigation, which used to rewrite ?notifications=1 to
 * ?notifications=%221%22 and skip the view transition).
 */
type HomeSearch = { firstRun?: true | 1; notifications?: 1 | "empty"; loading?: true | 1 };

export const Route = createFileRoute("/_app/home")({
	validateSearch: (search: Record<string, unknown>): HomeSearch => ({
		firstRun: search.firstRun === true ? true : search.firstRun === 1 || search.firstRun === "1" ? 1 : undefined,
		loading: search.loading === true ? true : search.loading === 1 || search.loading === "1" ? 1 : undefined,
		notifications:
			search.notifications === 1 || search.notifications === "1" || search.notifications === true
				? 1
				: search.notifications === "empty"
					? "empty"
					: undefined,
	}),
	component: HomePage,
});

/**
 * Figma 2:414 "Desktop · Home · Main" and 2:532 "Desktop · Home · first run" (no picks block).
 * The first-run layout is automatic for a person with nothing saved and nothing decided today;
 * `?firstRun=1` keeps forcing it for captures.
 *
 * Wiring (read 2026-10-11: the desktop frames carry no reactions; the phone page's Home Main 1:1054 / Home first run
 * 1:915 do): the Market Mood card opens News (1:1059 -> 1:1186), "Why this matters" opens My STAK (1:1082 -> 1:3501),
 * the deck card and the See Todays Pick pill open the Discover deck (1:1090 / 1:987 -> 1:1741). Every one is a
 * NAVIGATE with no transition (instant), so these links skip the app's default route dissolve. Home is reached from
 * every tab's "Tab · Home" (SWAP, instant: the sidebar) and, first run, from Sign in and the last onboarding step
 * (PUSH LEFT 0.3 s, those groups' routes). No frame draws a hover or pressed state for the four cards (the same
 * ruling as the bell, the wordmark, the sidebar and Discover's buttons), so they carry none; keyboard focus keeps the
 * app's focus ring.
 *
 * Below 1024 the same pieces reflow (home/compact.ts: the stories cascade and the promo row stacks below 820, the
 * phone header keeps the bell and drops the wordmark the top bar already shows; the notifications panel keeps Figma's
 * seat beside the greeting only where it clears the greeting and the Market Mood card's heading, wide tablets, and is
 * otherwise in flow under the header: home/panelSeat.ts); everything from 1024 up is exactly the approved layout.
 */
function HomePage() {
	const { firstRun, notifications, loading } = Route.useSearch();
	if (loading) return <HomeSkeleton />;
	return <HomeLive firstRun={!!firstRun} notifications={notifications} />;
}

/** The texts that share the notifications panel's band at Figma's seat: the greeting (2:2640) and the card's header (2:449 / 2:450). */

function HomeLive({ firstRun, notifications }: { firstRun: boolean; notifications?: 1 | "empty" }) {
	const fromSearch: NotificationsVariant | null = notifications === 1 ? "list" : notifications === "empty" ? "empty" : null;
	const [panel, setPanel] = useState<NotificationsVariant | null>(fromSearch);
	// the address decides while it carries the parameter (a deep link, Back / Forward across one); the panel drops it on
	// its own dismissals (Esc, a press outside), and the bell below drops it when it closes the panel
	useEffect(() => setPanel(fromSearch), [fromSearch]);
	const navigate = useNavigate();
	// The bell is the panel's only control (2:435; no desktop reaction, the phone's Notifications pages leave with an
	// instant Back): open -> closed, closed -> the list. Closing a panel a link opened also takes `?notifications=` out
	// of the address (replace, no transition), so a reload or Back does not bring the panel back. The bell decides from
	// the state at the click, in one place: when the parameter drop ran first (a capture listener), the address sync
	// above closed the panel before this toggle saw it, and the toggle opened it again.
	const onBell = () => {
		if (!panel) {
			setPanel("list");
			return;
		}
		setPanel(null);
		if (fromSearch) navigate({ to: ".", search: (prev: Record<string, unknown>) => withoutNotifications(prev) as never, replace: true, resetScroll: false, viewTransition: false });
	};
	const stats = useProfileStats();
	const isFirstRun = firstRun || stats.firstRun;
	const greeting = useAccountDisplay().greeting;
	return (
		<div className="native-content native-home relative">
			<PageHeader title={greeting} onBell={onBell} />
			{panel && <NotificationsPanel variant={panel} seat="flow" onClose={() => setPanel(null)} />}
			<HomeContent techShare={stats.techShare} remaining={stats.remaining} decided={stats.deck.decided.size} firstRun={isFirstRun} />
		</div>
	);
}
