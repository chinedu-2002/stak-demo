import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { deleteUser } from "firebase/auth";
import { deleteDoc, doc } from "firebase/firestore";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";
import { col } from "@/app/FitCanvas";
import { wholeMoney } from "@/app/live/format";
import { localKey } from "@/app/live/guest";
import { useShowcase } from "@/app/live/showcase";
import { useLive } from "@/app/live/store";
import { NOTIFICATIONS_PANEL_ID } from "@/app/notifications/NotificationsPanel";
import { PageHeader } from "@/app/PageHeader";
import { P } from "@/app/profile/assets";
import { profile } from "@/app/profile/data";
import { useNotificationsPanel } from "@/app/profile/notifications";
import { useProfileStats } from "@/app/profile/stats";
import { CHEVRON, GhostRowButton, HUG, RowLabel, RowValue, SectionLabel, SettingsCard, SettingsRow } from "@/app/profile/ui";
import { GhostButton } from "@/app/simulate/ui";
import { outsideHairline, PrimaryButton } from "@/app/ui/Button";
import { Sheet } from "@/app/ui/Sheet";
import { useAccountDisplay } from "@/app/useAccountDisplay";
import { useAuth } from "@/context/AuthContext";
import { db } from "@/lib/firebase";

export const Route = createFileRoute("/_app/profile")({
	component: ProfilePage,
});

/** The ACCOUNT card's link rows (2:2534, 2:2540, 2:2546), in Figma's order after Notifications: each icon is Figma's own file. */
const LINK_ROWS = [
	{ icon: P.support, href: "mailto:support@thestak.org", external: false },
	{ icon: P.terms, href: "https://thestak.org/terms", external: true },
	{ icon: P.privacy, href: "https://thestak.org/privacy", external: true },
];

/** An ACCOUNT row's left side (2:2529 "left"): the 20px icon, 10 apart from the label. */
function IconLabel({ icon, children }: { icon: string; children: string }) {
	return (
		<span className="flex items-center gap-[10px] overflow-clip">
			<img alt="" src={icon} className="size-[20px]" width={20} height={20} />
			<RowLabel>{children}</RowLabel>
		</span>
	);
}

/**
 * Figma 2:2476 "Desktop · Profile": 640px column of settings cards, every value read from the account.
 *
 * Wiring: the frame carries no reactions and the phone's hub (1:5665) wires only Back, so each control goes where its
 * label says: Edit profile -> 2:2555, the YOUR STAK rows -> Taste & risk 2:2760, Portfolio 2:743, Leaderboard 2:920; the
 * bell and the Notifications row open the notifications panel (2:2611) in place; Log out -> Sign in (2:5664).
 */
function ProfilePage() {
	const me = useAccountDisplay();
	const stats = useProfileStats();
	const live = useLive();
	const navigate = useNavigate();
	const { user, logout } = useAuth();
	const notifications = useNotificationsPanel();
	const notificationsRow = useRef<HTMLButtonElement>(null);
	const [confirmDelete, setConfirmDelete] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const deleteTitleId = useId();
	const deleteBodyId = useId();

	const showcase = useShowcase();
	const yourStak = [
		{ label: profile.yourStak.rows[0].label, value: `${stats.taste.summary}  ${CHEVRON}`, href: "/profile/taste-risk" },
		// the untouched demo persona shows the frame's figure (live/showcase.ts)
		{ label: profile.yourStak.rows[1].label, value: showcase ? profile.yourStak.rows[1].value : `${wholeMoney(stats.value)}  ${CHEVRON}`, href: "/simulate/portfolio" },
		{ label: profile.yourStak.rows[2].label, value: `#${stats.rank} this week  ${CHEVRON}`, href: "/simulate/leaderboard" },
	];

	// Sign in is the confirmation (Figma draws no toast for this flow)
	async function handleLogout() {
		if (user) await logout().catch(() => {});
		else live.actions.resetGuest();
		navigate({ to: "/login" });
	}

	async function confirmDeletion() {
		setDeleting(true);
		try {
			if (user) {
				// the person's data goes with the account: the user document (saves, paper portfolio, taste, XP) and this browser's local store
				await deleteDoc(doc(db, "users", user.uid));
				try {
					localStorage.removeItem(localKey(user.uid));
				} catch {
					/* storage unavailable */
				}
				await deleteUser(user);
			} else {
				live.actions.resetGuest();
			}
			// Sign up is the confirmation (Figma draws no toast for this flow)
			navigate({ to: "/signup" });
		} catch (error) {
			const code = (error as { code?: string }).code ?? "";
			if (code.includes("requires-recent-login")) {
				toast.error("Sign in again, then delete your account");
				await logout().catch(() => {});
				navigate({ to: "/login" });
			} else {
				toast.error("Could not delete the account. Try again.");
			}
		} finally {
			setDeleting(false);
			setConfirmDelete(false);
		}
	}

	return (
		<div className="relative flex w-full flex-col items-start gap-[29px]">
			<PageHeader title={profile.title} onBell={notifications.toggle} />
			{notifications.panel}
			<div className="flex flex-col items-start gap-[16px]" style={{ width: col(640) }}>
				{/* "identity" 2:2507: 88 tall, 5px left inset, 16 gaps, centred. Nothing in it overflows, so it does not clip:
				    Edit profile's focus ring reaches past the column's right edge. */}
				<div className="flex h-[88px] w-full items-center gap-[16px] pl-[5px] max-lg:h-auto max-lg:min-h-[88px] max-lg:flex-wrap max-lg:py-[8px]">
					{/* the 72px avatar's 2px #66b7da stroke sits OUTSIDE it (a 76px ring, Figma 2:2508), so it is drawn outside the box */}
					<div
						className="flex size-[72px] shrink-0 items-center justify-center overflow-clip rounded-[36px] bg-[#242b3d]"
						style={{ boxShadow: outsideHairline(2, "#66b7da") }}
					>
						<span className="h-[31px] whitespace-nowrap font-sora text-[24.75px] font-semibold leading-[31px] text-[#9eadc7]" style={HUG}>
							{me.initial}
						</span>
					</div>
					{/* the text boxes keep Figma's 28 / 17 heights, so the scaled-down canvas (laptops under 1440) cannot round them taller */}
					<div className="flex min-w-px flex-1 flex-col items-start gap-[4px] overflow-clip whitespace-nowrap max-lg:min-w-0 max-lg:whitespace-normal">
						<span className="h-[28px] font-sora text-[22px] font-semibold leading-[28px] text-white max-lg:h-auto max-lg:max-w-full max-lg:break-words">{me.name}</span>
						<span className="h-[17px] font-geist text-[13px] leading-[17px] text-[#819abb] max-lg:h-auto max-lg:max-w-full max-lg:break-words">{`${me.handle} · Paper investor since ${me.since}`}</span>
					</div>
					{/* "Edit profile" 2:2513: hugs its label, 9 / 14 padding, 1px inside stroke white 14%, fill white 6%, r10 */}
					<Link
						to="/profile/edit"
						className="stak-press flex shrink-0 cursor-pointer items-start overflow-clip rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[rgba(255,255,255,0.06)] px-[14px] py-[9px] max-lg:basis-full max-lg:justify-center"
					>
						<span className="whitespace-nowrap font-geist text-[13px] font-medium leading-[17px] text-white" style={HUG}>
							{profile.edit}
						</span>
					</Link>
				</div>

				<SectionLabel>{profile.yourStak.label}</SectionLabel>
				<SettingsCard>
					{yourStak.map((row) => (
						<SettingsRow key={row.label} href={row.href} left={<RowLabel>{row.label}</RowLabel>} right={<RowValue>{row.value}</RowValue>} />
					))}
				</SettingsCard>

				<SectionLabel>{profile.account.label}</SectionLabel>
				<SettingsCard>
					{/* 2:2528: opens the panel the bell opens, in place */}
					<SettingsRow
						rowRef={notificationsRow}
						onClick={() => notifications.openFrom(notificationsRow.current)}
						popup={{ "aria-haspopup": "dialog", "aria-controls": NOTIFICATIONS_PANEL_ID, "aria-expanded": notifications.open }}
						left={<IconLabel icon={P.notifications}>{profile.account.rows[0]}</IconLabel>}
						right={<RowValue>{CHEVRON}</RowValue>}
					/>
					{LINK_ROWS.map((row, i) => (
						<SettingsRow
							key={row.href}
							href={row.href}
							external={row.external}
							left={<IconLabel icon={row.icon}>{profile.account.rows[i + 1] ?? ""}</IconLabel>}
							right={<RowValue>{CHEVRON}</RowValue>}
						/>
					))}
				</SettingsCard>

				<GhostRowButton onClick={handleLogout}>{profile.logOut}</GhostRowButton>
				<button
					type="button"
					aria-haspopup="dialog"
					onClick={() => setConfirmDelete(true)}
					className="stak-press w-full cursor-pointer rounded-[4px] text-center font-geist text-[13px] font-medium leading-[17px] text-[#e5484d] opacity-85"
				>
					{profile.deleteAccount}
				</button>
			</div>

			{/*
			 * Deleting an account cannot be undone, so it is confirmed first. Figma draws no frame for this step, so the sheet
			 * is the file's own confirmation sheet, value for value (2:1973 et al.): the 480 sheet with its handle, the Sora
			 * SemiBold 18 title, the Geist 12/18 #c8d2e0 body, then the canon primary button over the 51px "Back" row
			 * (r5.781, Sora 14.453), 16 apart. Back takes the initial focus, so a repeated Enter cannot delete.
			 */}
			{confirmDelete && (
				<Sheet label="Delete your account?" role="alertdialog" labelledBy={deleteTitleId} describedBy={deleteBodyId} onClose={() => setConfirmDelete(false)}>
					<p id={deleteTitleId} className="whitespace-nowrap font-sora text-[18px] font-semibold leading-[23px] text-white">
						Delete your account?
					</p>
					<p id={deleteBodyId} className="w-full font-geist text-[12px] leading-[18px] text-[#c8d2e0]">
						{user
							? "This removes your saves, your paper portfolio and your taste profile for good. There is no undo."
							: "This resets the demo profile: saves, paper trades and taste go back to the start."}
					</p>
					<div className="flex w-full flex-col items-start gap-[16px]">
						<PrimaryButton onClick={confirmDeletion} disabled={deleting} aria-busy={deleting}>
							{deleting ? "Deleting…" : profile.deleteAccount}
						</PrimaryButton>
						<GhostButton onClick={() => setConfirmDelete(false)} autoFocus>
							Back
						</GhostButton>
					</div>
				</Sheet>
			)}
		</div>
	);
}
