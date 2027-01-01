import { useCallback, useEffect, useRef, useState } from "react";
import { NOTIFICATIONS_PANEL_ID, NotificationsPanel } from "@/app/notifications/NotificationsPanel";

/**
 * The notifications panel (Figma 2:2611) opened in place over Profile, Edit profile and Taste & risk, the way Home's
 * bell opens it: the panel is drawn over the page the person is on, anchored under the bell at the column's right edge,
 * and Esc, a click outside or the bell closes it, leaving them where they were. Neither prototype wires the bell (the
 * desktop frames carry no reactions; the phone's profile frames wire only Back); the panel frame is drawn over Home,
 * whose bell opens it in place, so every bell does the same.
 *
 * The page's wrapper is `relative` and renders `panel` right after its PageHeader (Home's arrangement). `toggle` is the
 * bell's handler; `openFrom(row)` opens it from the Profile hub's Notifications row (2:2528): the panel takes the focus
 * as it opens (scrolled into view if the row sat below it) and hands it back to that row when it closes (the panel
 * itself returns focus to the bell).
 */
export function useNotificationsPanel() {
	const [open, setOpen] = useState(false);
	const opener = useRef<HTMLElement | null>(null);

	const toggle = useCallback(() => {
		opener.current = null;
		setOpen((o) => !o);
	}, []);
	const openFrom = useCallback((el: HTMLElement | null) => {
		opener.current = el;
		setOpen(true);
	}, []);
	const close = useCallback(() => setOpen(false), []);

	// runs after the panel's own effects: on open it has mounted (and focused itself without scrolling); on close it has
	// unmounted and focused the bell, which this then overrides for a panel opened from a row
	useEffect(() => {
		if (open) {
			if (opener.current) document.getElementById(NOTIFICATIONS_PANEL_ID)?.scrollIntoView({ block: "nearest" });
			return;
		}
		const row = opener.current;
		opener.current = null;
		if (row?.isConnected) row.focus();
	}, [open]);

	return {
		open,
		toggle,
		openFrom,
		panel: open ? <NotificationsPanel variant="list" onClose={close} /> : null,
	};
}
