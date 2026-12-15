import { Fragment, type RefObject, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { Layout } from "../frames";
import { EASE, motionAllowed, Reveal, RevealLine } from "../motion";
import type { SectionProps } from "../types";
import { HEADING_ID, LANDING_ASSET, LandingButton, SectionFrame, SectionPill } from "../ui";
import "./Faq.css";

/**
 * "STAK FAQ": desktop 1:898, tablet 1:1585, phone 1:2146 - the pill, the heading, the subhead, five questions and "Have
 * more questions?" with "Email Us ->". An accordion that keeps at most one answer open (opening a question closes the open
 * one; clicking the open one closes it), every answer closed whenever the page loads or reloads: the owner, 2026-12-06,
 * "the opening is a place holder of how it should response when a user clicks on it. when a user load or reload it should
 * be always closed" (the three frames draw the first answer open only to show an opened question). The answers of the
 * questions the frames draw closed are the states board's ("Frame 267" 1:2473: each question's closed "Frame 206" and open
 * "Frame 198" variant), word for word; the + / - icons swap as there.
 *
 * The section's height follows its content: with the first answer open, as Figma draws it, it is the frame's own height
 * (1219.453 / 1236 / 1197) and the sections below sit where Figma draws them; at load, every answer closed, it is shorter
 * by that answer, and opening or closing an answer moves the sections below. Not drawn, as in Figma:
 * the hidden "Gradient 3" background and "phone_transparent 1" (desktop) and the hidden glow ellipses (tablet / phone).
 *
 * Motion and behaviour as on the owner's test site (MOTION.md 4 / 9.4 / 12, PARITY.md "FAQ"): the pill, the subhead, the
 * whole question list, "Have more questions?" and "Email Us" rise in 16 px; the heading's lines slide up (desktop / tablet
 * 2 lines, the phone's 3 as one block); an answer opens over 0.32 s (and fades in over 0.24 s when it opens from closed)
 * and closes over 0.24 s; the plus turns into the minus over 0.2 s; the questions take the site's focus ring.
 */
const F = `${LANDING_ASSET}/faq`;
const PLUS = `${F}/plus.svg`; // "Vector" 18 x 18, the closed rows
const MINUS = `${F}/minus.svg`; // "Frame 203" 18 x 1.5, the open row

/** The site's accordion timings (its `f` constants, s): open, close, the answer's fade from closed */
const FAQ_MOTION = { open: 0.32, close: 0.24, textFade: 0.24 } as const;

type Lines = readonly string[];

interface Item {
	/** desktop and tablet set every question on one line */
	q: string;
	/** the phone's 268 px question box wraps two questions (the states board's open rows break them the same way) */
	qPhone: Lines;
	/** the answer in Figma's lines where Figma draws it open: the 586 px rows (desktop / tablet draw only the first open;
	 *  the other four are drawn open nowhere at this width, so they wrap in the row in Figma's open-row type) ... */
	aWide?: Lines;
	/** ... and the 306 px rows (the phone frame and the states board draw all five) */
	aPhone: Lines;
}

const FAQS: readonly Item[] = [
	{
		q: "What is STAK?",
		qPhone: ["What is STAK?"],
		aWide: [
			"STAK is a practice investing app for beginners. Discover stocks, learn what they do",
			"and practice trading them with zero real money. No jargon, no pressure, no finance",
			"degree needed.",
		],
		aPhone: [
			"STAK is a practice investing app for beginners.",
			"Discover stocks, learn what they do and practice",
			"trading them with zero real money. No jargon, no",
			"pressure, no finance degree needed.",
		],
	},
	{
		q: "How does STAK know what stocks to show me?",
		qPhone: ["How does STAK know what", "stocks to show me?"],
		aPhone: ["You take a quick risk quiz when you sign up. STAK", "uses your answers to match you with stocks that fit", "your goals and personality."],
	},
	{
		q: "Is STAK available to students?",
		qPhone: ["Is STAK available to students?"],
		aPhone: ["Yes. STAK is already active on the Fisk University", "campus in Nashville and is growing across college", "communities."],
	},
	{
		q: "What is “STAKing” a stock?",
		qPhone: ["What is “STAKing” a stock?"],
		aPhone: ["When you tap Save on a stock, you STAK it. It lands", "in My STAK, your personal list, so you can track it", "and practice trading it with zero real money."],
	},
	{
		q: "Do I need investing experience to use STAK?",
		qPhone: ["Do I need investing experience", "to use STAK?"],
		aPhone: ["None at all. STAK is built specifically for people", "who are new to investing. Everything is explained", "in plain English."],
	},
];

/** One frame's rows: desktop and tablet share Figma's 586 px rows; the phone's are 306 px */
interface Look {
	phone: boolean;
	width: number;
	/** between the rows */
	gap: number;
	question: number;
	answer: number;
	/** the 0.5 px #656060 rule under every row (583 px under the 586 px rows) */
	divider: { src: string; width: number };
}
const WIDE: Look = { phone: false, width: 586, gap: 32, question: 20, answer: 14, divider: { src: `${F}/divider-583.svg`, width: 583 } };
const PHONE: Look = { phone: true, width: 306, gap: 20, question: 16, answer: 12, divider: { src: `${F}/divider-306.svg`, width: 306 } };

/**
 * Section padding per frame: the desktop frame hugs its column (70 / 237); the tablet and phone frames place theirs at
 * (102.656, 110) / (41.5, 70) in a fixed 1236 / 1197 px frame. Their bottom padding is what that frame leaves under the
 * column with the first answer open (Figma's drawn state) as Chrome lays it out: Chrome rounds the pill's, the button's and the 83.805 gap's fractional sizes down
 * to 1/64 px, so the column comes out 1016 / 1045 px (Figma 1016.056 / 1045.056) and 110 / 82 keeps the frame's exact
 * height, the sections below exactly where they were checked.
 */
const PAD: Record<Layout, string> = {
	desktop: "px-[237px] py-[70px]",
	tablet: "pt-[110px] pb-[110px] pl-[102.65625px]",
	phone: "pt-[70px] pb-[82px] pl-[41.5px]",
};

export function Faq({ layout, actions }: SectionProps) {
	return (
		<SectionFrame layout={layout} section="faq" labelledBy={HEADING_ID.faq} height="auto" className={PAD[layout]}>
			{layout === "desktop" ? <Desktop onEmail={actions.email} /> : layout === "tablet" ? <Tablet onEmail={actions.email} /> : <Phone onEmail={actions.email} />}
		</SectionFrame>
	);
}

/** Lines joined by line breaks; the space before each break keeps the words apart for screen readers and copying */
function Broken({ lines }: { lines: Lines }) {
	return lines.map((line, i) => (
		<Fragment key={line}>
			{i > 0 && <br />}
			{line}
			{i < lines.length - 1 && " "}
		</Fragment>
	));
}

/**
 * The accordion: at most one answer open, none at load (the owner, 2026-12-06). The whole list rises in as one block (site). Every press
 * is counted: the site closes every other answer still open on a press, one still closing included, which starts its
 * close afresh from where it is (its N() calls a() on each). A word found in a closed answer by the browser's find opens
 * that answer (the site's <details name="faq"> does; its toggle handler then closes the others).
 */
function FaqList({ look }: { look: Look }) {
	const [open, setOpen] = useState<number | null>(null);
	const [presses, setPresses] = useState(0);
	return (
		<Reveal kind="up" className="flex shrink-0 flex-col items-start" style={{ width: look.width, gap: look.gap }}>
			{FAQS.map((item, i) => (
				<FaqRow
					key={item.q}
					item={item}
					look={look}
					open={open === i}
					presses={presses}
					onToggle={() => {
						setPresses((n) => n + 1);
						setOpen((cur) => (cur === i ? null : i));
					}}
					onFound={() => setOpen(i)}
				/>
			))}
		</Reveal>
	);
}

/** The answer box's height in frame px (the canvas is scaled, so not the bounding box), including a running animation's */
function boxHeight(el: HTMLElement): number {
	return Number.parseFloat(getComputedStyle(el).height) || 0;
}

/**
 * The site's accordion motion (its N()): opening animates the answer box from its current height (0 when closed) to its
 * full height over 0.32 s cubic-bezier(0.22, 1, 0.36, 1), the answer fading in over 0.24 s ease-out when it opens from
 * closed; closing animates it from its current height to 0 over 0.24 s cubic-bezier(0, 0, 0.58, 1), the answer staying in
 * place until then. A press mid-way turns the running animation around from where it is; a press on another question
 * while this answer is still closing starts its close afresh from where it is (the site's a() on every open <details>).
 * The box clips only while it moves. With motion off, or when the browser's find opens it (`instant`), it simply opens
 * and closes. A closed answer is `hidden="until-found"`: not laid out, read or focused, but the browser's find-in-page
 * still searches it, as it searches the site's closed <details>. Returns whether the answer is laid out (open, or still
 * closing).
 */
function useAccordion(
	open: boolean,
	presses: number,
	panel: RefObject<HTMLDivElement | null>,
	text: RefObject<HTMLParagraphElement | null>,
	instant: RefObject<boolean>,
): boolean {
	const [shown, setShown] = useState(open);
	if (open && !shown) setShown(true);
	const running = useRef<{ anim: Animation; closing: boolean } | null>(null);
	const was = useRef(open);
	const pressesSeen = useRef(presses);

	const stop = () => {
		running.current?.anim.cancel();
		running.current = null;
		panel.current?.style.removeProperty("overflow");
	};

	const close = (el: HTMLElement) => {
		const from = boxHeight(el);
		stop();
		if (!motionAllowed()) {
			setShown(false);
			return;
		}
		el.style.overflow = "clip";
		const anim = el.animate([{ height: `${from}px` }, { height: "0px" }], { duration: FAQ_MOTION.close * 1000, easing: EASE.out, fill: "forwards" });
		running.current = { anim, closing: true };
		/* the box stays shut (fill forwards) until the answer is hidden, then the animation goes (below) */
		anim.onfinish = () => {
			if (running.current?.anim === anim) setShown(false);
		};
	};

	/* the answer is laid out while shown; React never sets `hidden` here, so it is kept in step before the effect below measures */
	useLayoutEffect(() => {
		const el = panel.current;
		if (!el) return;
		if (shown) el.removeAttribute("hidden");
		else if (el.getAttribute("hidden") !== "until-found") el.setAttribute("hidden", "until-found");
	});

	useLayoutEffect(() => {
		const pressed = pressesSeen.current !== presses;
		pressesSeen.current = presses;
		const el = panel.current;
		if (was.current === open) {
			if (pressed && !open && running.current?.closing && el) close(el);
			return;
		}
		was.current = open;
		if (!el) return;
		if (open) {
			/* from where a close has got to, else from closed */
			const from = running.current ? boxHeight(el) : 0;
			stop();
			const found = instant.current;
			instant.current = false;
			if (found || !motionAllowed()) return;
			const to = boxHeight(el);
			el.style.overflow = "clip";
			const anim = el.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: FAQ_MOTION.open * 1000, easing: EASE.reveal });
			if (from === 0) text.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FAQ_MOTION.textFade * 1000, easing: "ease-out" });
			running.current = { anim, closing: false };
			anim.onfinish = () => {
				if (running.current?.anim === anim) stop();
			};
		} else close(el);
	});

	useLayoutEffect(() => {
		if (!shown) stop();
	});

	useEffect(() => () => running.current?.anim.cancel(), []);
	return shown;
}

/**
 * An answer's classes, as plain strings on purpose: with a template expression glued to the colour class (no space
 * between its closing bracket and the dollar sign) Tailwind does not see that class and makes no rule for it. This
 * one only had its rule because routes/splash.tsx names the same colour (found 2026-12-15, after the same mistake
 * left the taskbar logo 0 px wide: Nav.tsx TaskbarLogo; __tests__/hero.unit.test.tsx scans for it).
 */
const ANSWER = "lp-sora m-0 pt-[10px] font-light text-[rgba(255,255,255,0.7)]";
const ANSWER_BROKEN = "lp-sora m-0 pt-[10px] font-light text-[rgba(255,255,255,0.7)] whitespace-nowrap";

/**
 * One row as Figma builds it ("FAQ 1" / "FAQ 2"...): the question with its icon, the answer 10 px under it when open, and
 * the rule 17 px under that. The question row is the button (Figma's button also wraps the answer; here the answer is the
 * region it controls, so it reads and selects as text). The plus and the minus share one 18 px spot, as on the site.
 */
function FaqRow({
	item,
	look,
	open,
	presses,
	onToggle,
	onFound,
}: {
	item: Item;
	look: Look;
	open: boolean;
	presses: number;
	onToggle: () => void;
	onFound: () => void;
}) {
	const id = useId();
	const buttonId = `${id}q`;
	const panelId = `${id}a`;
	const panel = useRef<HTMLDivElement>(null);
	const text = useRef<HTMLParagraphElement>(null);
	const instant = useRef(false);
	const shown = useAccordion(open, presses, panel, text, instant);
	const answerLines = look.phone ? item.aPhone : item.aWide;

	/* find-in-page matched a word in this closed answer: the browser shows it at once and scrolls to it, so it opens without
	   the height animation (which would move the match after the scroll) */
	const found = useRef(onFound);
	found.current = onFound;
	useEffect(() => {
		const el = panel.current;
		if (!el) return;
		const onMatch = () => {
			instant.current = true;
			found.current();
		};
		el.addEventListener("beforematch", onMatch);
		return () => el.removeEventListener("beforematch", onMatch);
	}, []);
	return (
		<div className="flex w-full shrink-0 flex-col items-start gap-[17px]">
			<div className="flex w-full shrink-0 flex-col items-start">
				<h3 className="m-0 w-full">
					<button
						type="button"
						id={buttonId}
						aria-expanded={open}
						aria-controls={panelId}
						onClick={onToggle}
						className="lp-faq-q flex w-full cursor-pointer items-center justify-between text-left [-webkit-tap-highlight-color:transparent]"
					>
						<span className="lp-sora block shrink-0 font-semibold whitespace-nowrap text-white" style={{ fontSize: look.question, lineHeight: "25px" }}>
							{look.phone ? <Broken lines={item.qPhone} /> : item.q}
						</span>
						<span aria-hidden="true" data-open={open || undefined} className="lp-faq-icon relative block size-[18px] shrink-0">
							<img src={PLUS} alt="" className="lp-faq-plus absolute top-0 left-0 block size-[18px] max-w-none" />
							<img src={MINUS} alt="" className="lp-faq-minus absolute top-[8.25px] left-0 block h-[1.5px] w-[18px] max-w-none" />
						</span>
					</button>
				</h3>
				<div ref={panel} id={panelId} role="region" aria-labelledby={buttonId} className="w-full">
					<p
						ref={text}
						className={answerLines ? ANSWER_BROKEN : ANSWER}
						style={{ fontSize: look.answer, lineHeight: "25px" }}
					>
						{answerLines ? <Broken lines={answerLines} /> : item.aPhone.join(" ")}
					</p>
				</div>
			</div>
			<div aria-hidden="true" className="relative h-0 shrink-0" style={{ width: look.divider.width }}>
				<img src={look.divider.src} alt="" className="absolute top-[-0.25px] left-0 block h-[0.5px] w-full max-w-none" />
			</div>
		</div>
	);
}

/**
 * "Have more questions?" and "Email Us ->" (Frame 207): Figma's label box is 62 px wide, so the arrow sits where it draws
 * it. Figma sets the 18 px line's baseline 19 px into its 25 px line (Sora's 0.97 / 0.29 em ascent / descent centred
 * there put it at 18.62, which Figma rounds; measured on its renders, 1081.0 under a line at 1062); Chrome rounds the
 * ascent / descent to 17 / 5 px first and sets it at 18. So the text is lowered 1 px (layout unchanged).
 */
function More({ onEmail }: { onEmail: () => void }) {
	return (
		<div className="flex shrink-0 flex-col items-center justify-center gap-[30px]">
			<Reveal kind="up" as="p" className="lp-sora relative top-[1px] m-0 shrink-0 text-[18px] leading-[25px] font-light whitespace-nowrap text-white">
				Have more questions?
			</Reveal>
			<Reveal kind="up" className="flex shrink-0">
				<LandingButton label="Email Us" size="sm" arrow onClick={onEmail} className="[&>span]:min-w-[62px]" />
			</Reveal>
		</div>
	);
}

/* ---- Desktop 1:898 (1400 x 1219.453, hugging its column) ---- */

function Desktop({ onEmail }: { onEmail: () => void }) {
	return (
		<div className="flex w-[926px] flex-col items-center gap-[125px]">
			<div className="flex w-full flex-col items-center gap-[183px]">
				<div className="flex w-full flex-col items-center gap-[77px]">
					<Reveal kind="up" className="flex shrink-0">
						<SectionPill layout="desktop" label="STAK FAQ" labelWidth={70} />
					</Reveal>
					<div className="flex w-full flex-col items-center gap-[20px] text-center leading-[0] text-white [word-break:break-word]">
						<Reveal kind="lines" as="h2" id={HEADING_ID.faq} className="lp-squarish m-0 w-[min-content] min-w-full shrink-0 text-[40px]">
							<RevealLine className="block leading-[45px]">We’re Here to Answer</RevealLine>
							<RevealLine className="block leading-[45px]">All Your Questions.</RevealLine>
						</Reveal>
						<Reveal kind="up" className="lp-sora w-[720px] shrink-0 text-[20px] font-light">
							<p className="m-0 leading-[25px] whitespace-pre">{"If you are new to world of stocks and financial "}</p>
							<p className="m-0 leading-[25px]">discipline, STAK is built for you.</p>
						</Reveal>
					</div>
				</div>
				<FaqList look={WIDE} />
			</div>
			<More onEmail={onEmail} />
		</div>
	);
}

/* ---- Tablet 1:1585 (810 x 1236) ---- */

function Tablet({ onEmail }: { onEmail: () => void }) {
	return (
		<div className="flex w-[605.6827px] flex-col items-center gap-[183px]">
			<div className="flex w-full flex-col items-center gap-[60px]">
				<Reveal kind="up" className="flex shrink-0">
					<SectionPill layout="tablet" label="STAK FAQ" labelWidth={60} />
				</Reveal>
				<div className="flex w-full flex-col items-center gap-[20px] text-center leading-[0] text-white [word-break:break-word]">
					<Reveal kind="lines" as="h2" id={HEADING_ID.faq} className="lp-squarish m-0 w-[min-content] min-w-full shrink-0 text-[32px]">
						<RevealLine className="block leading-[45px]">We’re Here to Answer</RevealLine>
						<RevealLine className="block leading-[45px]">All Your Questions.</RevealLine>
					</Reveal>
					<Reveal kind="up" className="lp-sora shrink-0 text-[16px] font-light whitespace-nowrap">
						<p className="m-0 leading-[25px] whitespace-pre">{"If you are new to world of stocks and financial "}</p>
						<p className="m-0 leading-[25px] whitespace-pre">discipline, STAK is built for you.</p>
					</Reveal>
				</div>
			</div>
			<div className="flex w-full flex-col items-center gap-[83.805px]">
				<FaqList look={WIDE} />
				<More onEmail={onEmail} />
			</div>
		</div>
	);
}

/* ---- Phone 1:2146 (390 x 1197) ---- */

function Phone({ onEmail }: { onEmail: () => void }) {
	return (
		<div className="flex w-[308px] flex-col items-center gap-[120px]">
			<div className="flex w-full flex-col items-center gap-[60px]">
				<Reveal kind="up" className="flex shrink-0">
					<SectionPill layout="phone" label="STAK FAQ" labelWidth={60} />
				</Reveal>
				<div className="flex w-full flex-col items-center gap-[15px] text-center leading-[0] text-white [word-break:break-word]">
					{/* Figma wraps these in their boxes; a line that ends at a wrap is centred without its space, a line that ends
					    at Figma's own line break ("...STAK is built ") with it. The site's phone heading has no line break, so
					    the three lines rise as one block. */}
					<Reveal kind="lines" as="h2" id={HEADING_ID.faq} className="lp-squarish m-0 w-[298px] shrink-0 text-[30px]">
						<RevealLine className="block">
							<span className="block leading-[45px] whitespace-pre">We’re Here to</span>
							<span className="block leading-[45px] whitespace-pre">Answer All</span>
							<span className="block leading-[45px] whitespace-pre">Your Questions.</span>
						</RevealLine>
					</Reveal>
					<Reveal kind="up" className="lp-sora w-[308px] shrink-0 text-[16px] font-light">
						<p className="m-0 leading-[25px] whitespace-pre">If you are new to world of stocks and</p>
						<p className="m-0 leading-[25px] whitespace-pre">{"financial discipline, STAK is built "}</p>
						<p className="m-0 leading-[25px] whitespace-pre">for you.</p>
					</Reveal>
				</div>
			</div>
			<div className="flex shrink-0 flex-col items-center gap-[83.805px]">
				<FaqList look={PHONE} />
				<More onEmail={onEmail} />
			</div>
		</div>
	);
}
