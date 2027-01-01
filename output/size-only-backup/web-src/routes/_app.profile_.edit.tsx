import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";
import { authErrorMessage } from "@/app/auth/ui";
import { col } from "@/app/FitCanvas";
import { useLive } from "@/app/live/store";
import { PageHeader } from "@/app/PageHeader";
import { editProfile } from "@/app/profile/data";
import { useNotificationsPanel } from "@/app/profile/notifications";
import { HUG, RowLabel, RowValue, SectionLabel, SettingsCard, SettingsRow } from "@/app/profile/ui";
import { PrimaryButton } from "@/app/ui/Button";
import { useAccountDisplay } from "@/app/useAccountDisplay";
import { useAuth } from "@/context/AuthContext";

export const Route = createFileRoute("/_app/profile_/edit")({
	component: EditProfilePage,
});

const NAME_MAX = 24;

/** The value inside a field's frame: Geist 13/17 white at 16 / 16 (2:2593), on the frame's fill. */
const inputClass = "block size-full rounded-[14px] border-0 bg-transparent px-[16px] py-0 font-geist text-[13px] leading-[17px] text-white outline-none";

/**
 * A field (Figma 2:2590 et al.): the Geist Medium 11 #819abb label, 6 above the "Input" frame (640x49, #181f30, r14).
 * The fill belongs to the frame, as in Figma, and the input itself is transparent: over its own opaque fill Chrome draws
 * the value with coloured (LCD) edges once the canvas is scaled (1280x800: 341 coloured pixels in "hamza@gmail.com"),
 * over a transparent input it stays grayscale like Figma's (0). The frames clip in Figma but hold nothing that
 * overflows, so they do not clip here: the input's focus ring shows whole.
 */
function Field({ label, children }: { label: string; children: ReactNode }) {
	return (
		<label className="flex w-full flex-col items-start gap-[6px]">
			<span className="whitespace-nowrap font-geist text-[11px] font-medium leading-[14px] text-[#819abb]">{label}</span>
			<span className="block h-[49px] w-full rounded-[14px] bg-[#181f30]">{children}</span>
		</label>
	);
}

/**
 * Figma 2:2555 "Desktop · Edit profile": the display name is editable, the handle follows it, the email stays.
 *
 * Wiring: the frame carries no reactions and the phone's Edit (1:5782) wires only Back, so each control goes where its
 * label says. "Reset password · Email me a link" emails the link and shows Figma's 2:1566 "Check your email" ("We sent a
 * reset link to hamza@gmail.com", the address in the EMAIL field). Save changes (and Enter in the name) saves and returns
 * to the Profile hub. The bell opens the notifications panel (2:2611) in place.
 */
function EditProfilePage() {
	const me = useAccountDisplay();
	const live = useLive();
	const { user, resetPassword } = useAuth();
	const navigate = useNavigate();
	const notifications = useNotificationsPanel();
	const [name, setName] = useState(me.name);
	const [saving, setSaving] = useState(false);
	const [sendingReset, setSendingReset] = useState(false);
	useEffect(() => setName(me.name), [me.name]);

	const first = name.trim().split(/\s+/)[0] ?? "";
	const handle = `@${first.toLowerCase().replace(/[^a-z0-9_]/g, "") || "you"}`;
	const initial = (first.charAt(0) || me.initial).toUpperCase();
	const dirty = name.trim().length > 0 && name.trim() !== me.name;

	// the Profile hub showing the new name is the confirmation (Figma draws no toast for this flow)
	async function save() {
		if (saving) return;
		if (!dirty) {
			navigate({ to: "/profile" });
			return;
		}
		setSaving(true);
		try {
			await live.actions.setDisplayName(name);
			navigate({ to: "/profile" });
		} catch {
			toast.error("Could not save your changes. Try again.");
		} finally {
			setSaving(false);
		}
	}

	/**
	 * "Email me a link": the account's reset email goes out through the existing reset (AuthContext.resetPassword, as on
	 * Forgot password), then Check your email names the address, with the auth flow's forward push. `from=profile` asks
	 * that page's Back to return here (see the report's shared-file request). The signed-out persona has no account to
	 * email: it is shown the frame itself (the page's own demo address, nothing sent, Resend inert).
	 */
	async function emailResetLink() {
		if (sendingReset) return;
		const email = user?.email;
		if (!user) {
			navigate({ href: "/check-email?from=profile", viewTransition: false });
			return;
		}
		if (!email) {
			navigate({ to: "/forgot-password", viewTransition: false });
			return;
		}
		setSendingReset(true);
		try {
			await resetPassword(email);
			navigate({ href: `/check-email?email=${encodeURIComponent(email)}&from=profile`, viewTransition: false });
		} catch (err) {
			toast.error(authErrorMessage(err, "Could not send the reset email. Try again."));
		} finally {
			setSendingReset(false);
		}
	}

	return (
		<div className="relative flex w-full flex-col items-start gap-[29px]">
			<PageHeader title={editProfile.title} onBell={notifications.toggle} />
			{notifications.panel}
			<form
				className="flex flex-col items-start gap-[16px]"
				style={{ width: col(640) }}
				onSubmit={(e) => {
					e.preventDefault();
					save();
				}}
			>
				{/* avatar block 2:2586: the 64px avatar (#242b3d, r32, no stroke) over its hint, 8 apart, centred in the column.
				    Nothing in it overflows, so it does not clip: the avatar's focus ring shows whole. */}
				<div className="flex w-full flex-col items-center gap-[8px]">
					<button
						type="button"
						aria-label="Change photo"
						onClick={() => toast.info("Photos arrive with the next release. Your initial stands in for now.")}
						className="stak-press flex size-[64px] cursor-pointer items-center justify-center overflow-clip rounded-[32px] bg-[#242b3d]"
					>
						<span className="h-[28px] whitespace-nowrap font-sora text-[22px] font-semibold leading-[28px] text-[#9eadc7]" style={HUG}>
							{initial}
						</span>
					</button>
					<p className="whitespace-nowrap font-geist text-[12px] leading-[16px] text-[#819abb]" style={HUG}>
						{editProfile.avatarHint}
					</p>
				</div>

				<Field label={editProfile.fields[0].label}>
					<input
						value={name}
						maxLength={NAME_MAX}
						autoComplete="name"
						enterKeyHint="done"
						onChange={(e) => setName(e.target.value)}
						className={inputClass}
					/>
				</Field>
				<Field label={editProfile.fields[1].label}>
					<input value={handle} readOnly aria-readonly="true" tabIndex={-1} className={inputClass} />
				</Field>
				<Field label={editProfile.fields[2].label}>
					<input value={me.email} readOnly aria-readonly="true" tabIndex={-1} autoComplete="email" className={inputClass} />
				</Field>

				<SectionLabel>{editProfile.security.label}</SectionLabel>
				<SettingsCard>
					<SettingsRow
						onClick={emailResetLink}
						popup={{ "aria-busy": sendingReset }}
						left={<RowLabel>{editProfile.security.row.label}</RowLabel>}
						right={<RowValue>{editProfile.security.row.value}</RowValue>}
					/>
				</SettingsCard>
				<p className="w-full font-geist text-[12px] leading-[16px] text-[#819abb]">{editProfile.note}</p>

				{/* "CTA" 2:2608 clips the button's glow at its bottom edge (y 787 in the frame). While the button has keyboard focus
				    the sides stop clipping, so its focus ring shows whole; the top and bottom keep 8 / 26 of room for it. */}
				<div className="flex w-full flex-col items-center overflow-clip pb-[26px] pt-[8px] has-[:focus-visible]:overflow-x-visible">
					<PrimaryButton type="submit" disabled={saving} aria-busy={saving}>
						{saving ? "Saving…" : editProfile.save}
					</PrimaryButton>
				</div>
			</form>
		</div>
	);
}
