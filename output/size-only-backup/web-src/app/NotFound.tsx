import { Link } from "@tanstack/react-router";
import { A } from "./assets";
import { fillHeight } from "./FitCanvas";
import { PrimaryButton } from "./ui/Button";

/**
 * The empty-state block of section 10 (empty box, Sora 26 title, 460-wide body, 240 button), for a path that does not exist.
 * Below 1024 it reflows (SPEC R3): the body is the column's width up to its 460, inside the 24 (tablet) / 16 (phone)
 * gutters, and the block centres in the window rather than in a 1024-tall frame. This <main> is the page's one main
 * landmark: the root route's error boundary around it is a plain div on the 404 (src/routes/__root.tsx).
 */
export function NotFound() {
	return (
		<main
			className="flex w-full flex-col items-center justify-center bg-[#0a1020] font-geist text-[#f2f6fc] antialiased max-lg:min-h-svh! max-lg:px-[24px] max-sm:px-[16px]"
			style={{ minHeight: fillHeight }}
		>
			<div className="flex flex-col items-center overflow-clip max-lg:w-full">
				<div className="relative h-[151px] w-[121.143px]">
					<img alt="" src={A.emptyBox} className="absolute left-[-5.26px] top-0 block h-[165.355px] w-[135.091px] max-w-none" />
				</div>
				<div className="h-[28px] w-[10px]" />
				<h1 className="whitespace-nowrap text-center font-sora text-[26px] font-semibold leading-[33px] text-white">Nothing here</h1>
				<div className="size-[10px]" />
				<p className="w-[460px] text-center font-geist text-[15px] leading-[22px] text-[#819abb] max-lg:w-full max-lg:max-w-[460px]">
					That page does not exist, or it moved. Your saves and your paper portfolio are where you left them.
				</p>
				<div className="h-[28px] w-[10px]" />
				<Link to="/home" className="block w-[240px]">
					<PrimaryButton as="span">Go home</PrimaryButton>
				</Link>
			</div>
		</main>
	);
}
