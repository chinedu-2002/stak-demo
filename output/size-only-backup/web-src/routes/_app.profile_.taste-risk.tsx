import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { col } from "@/app/FitCanvas";
import { useTaste } from "@/app/live/taste";
import { PageHeader } from "@/app/PageHeader";
import { tasteRisk } from "@/app/profile/data";
import { useNotificationsPanel } from "@/app/profile/notifications";
import { CHEVRON, HUG, ROW_FOCUS, RowLabel, RowValue, SectionLabel, SettingsCard, SettingsRow } from "@/app/profile/ui";
import { hairline } from "@/app/ui/Button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/profile_/taste-risk")({
	component: TasteRiskPage,
});

/**
 * A taste chip (Figma 2:2796): hugs its label with 6 / 12 padding, fill #1a2333 at 55%, a 0.5 INSIDE stroke #2c9dbc
 * at 14% (an inset hairline keeps the half pixel; a CSS 0.5px border paints a whole one), r14, Geist Medium 12 #7fd4e8.
 * The label box hugs like Figma's, so the frame's chips are its 97 / 94 / 125.
 */
function TasteChip({ children }: { children: string }) {
	return (
		<span
			className="flex h-[28px] shrink-0 items-center justify-center overflow-clip rounded-[14px] bg-[rgba(26,35,51,0.55)] px-[12px]"
			style={{ boxShadow: hairline(0.5, "rgba(44,157,188,0.14)") }}
		>
			<span className="whitespace-nowrap font-geist text-[12px] font-medium leading-[16px] text-[#7fd4e8]" style={HUG}>
				{children}
			</span>
		</span>
	);
}

/**
 * Where each control takes the person: the onboarding screen that asks that question (desktop 02 Brand picks 2:5752,
 * 04 Goal matrix 2:6023, 05 Risk matrix 2:6095), opened as an edit of their own answers (`edit`). The onboarding route
 * reads saved answers, persists the edited answer and returns here. The edit flag allows an existing account or
 * guest to answer that one question without restarting first-run onboarding.
 */
const EDIT = {
	taste: "/onboarding?step=2&edit=taste",
	goal: "/onboarding?step=4&edit=goal",
	risk: "/onboarding?step=5&edit=risk",
} as const;

/**
 * Figma 2:2760 "Desktop · Taste & risk": chips from the taste graph, risk style and goal from the onboarding answers.
 *
 * Wiring: the frame carries no reactions and the phone's Taste & risk (1:5732) wires only Back, so each control goes
 * where its label says (above), instantly because no forward motion is specified. The taste
 * chips are wired nowhere and stay static. The bell opens the notifications panel (2:2611) in place.
 */
function TasteRiskPage() {
	const navigate = useNavigate();
	const notifications = useNotificationsPanel();
	const { chips, risk, goal } = useTaste();
	const { taste } = tasteRisk;
	const edit = (to: keyof typeof EDIT) => navigate({ href: EDIT[to], state: (previous) => ({ ...previous, onboardingEditFromProfile: true }), viewTransition: false });

	return (
		<div className="relative flex w-full flex-col items-start gap-[29px]">
			<PageHeader title={tasteRisk.title} onBell={notifications.toggle} />
			{notifications.panel}
			<div className="flex flex-col items-start gap-[16px]" style={{ width: col(640) }}>
				<SectionLabel>{taste.label}</SectionLabel>
				{/* "Taste card" 2:2792: #10182b, r16, 14 / 14 / 4 / 14 padding, 17 gaps */}
				<div className="flex w-full flex-col items-start gap-[17px] overflow-clip rounded-[16px] bg-[#10182b] px-[14px] pb-[4px] pt-[14px]">
					{/* the chip frame 2:2793 wraps with 8px gaps both ways (its 332px inner row is exactly the three chips and their gaps) */}
					<ul aria-label="Your taste" className="flex w-full flex-wrap content-start items-start gap-[8px] overflow-clip">
						{chips.map((chip) => (
							<li key={chip} className="flex">
								<TasteChip>{chip}</TasteChip>
							</li>
						))}
					</ul>
					<p className="whitespace-nowrap font-geist text-[12px] leading-[16px] text-[#c8d2e0] max-lg:whitespace-normal">{taste.caption}</p>
					{/* 2:2803: the card's last row, 48 tall, its label and chevron at the card's 14px insets. The button spans the
					    card edge to edge (the insets become its padding), so its focus ring sits inside the card like a settings row's. */}
					<button
						type="button"
						onClick={() => edit("taste")}
						className={cn(
							"stak-press -mx-[14px] flex h-[48px] w-[calc(100%+28px)] cursor-pointer items-center justify-between overflow-clip whitespace-nowrap px-[14px] text-left",
							ROW_FOCUS,
						)}
					>
						<RowLabel>{taste.retake}</RowLabel>
						<RowValue>{CHEVRON}</RowValue>
					</button>
				</div>

				<SectionLabel>{tasteRisk.risk.label}</SectionLabel>
				<SettingsCard>
					<SettingsRow left={<RowLabel>{risk.value}</RowLabel>} right={<RowValue accent>{tasteRisk.risk.change}</RowValue>} onClick={() => edit("risk")} />
				</SettingsCard>
				<p className="w-full font-geist text-[12px] leading-[16px] text-[#819abb]">{risk.description}</p>

				<SectionLabel>{tasteRisk.goal.label}</SectionLabel>
				<SettingsCard>
					<SettingsRow left={<RowLabel>{goal.value}</RowLabel>} right={<RowValue accent>{tasteRisk.goal.change}</RowValue>} onClick={() => edit("goal")} />
				</SettingsCard>
				<p className="w-full font-geist text-[12px] leading-[16px] text-[#819abb]">{goal.description}</p>
				<p className="w-full font-geist text-[12px] leading-[16px] text-[#819abb]">{tasteRisk.footnote}</p>
			</div>
		</div>
	);
}
