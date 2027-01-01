import type { CSSProperties } from "react";
import { companyCoin } from "@/app/discover/assets";
import { cn } from "@/lib/utils";

type Props = { ticker: string; size: number; className?: string; style?: CSSProperties };

/**
 * A company's mark as Figma draws it: the glass coin image of that company (NVIDIA, Apple, Google, Amazon, Shopify),
 * at Figma's rotation, scaled into a `size` square the way an image FILL covers its layer. Figma has no mark for any
 * other company, so nothing renders for them (no stand-in letter, no fetched logo, no code-drawn coin).
 */
export function CompanyLogo({ ticker, size, className, style }: Props) {
	const coin = companyCoin(ticker);
	if (!coin) return null;
	return (
		<img
			alt=""
			src={coin.src}
			width={size}
			height={size}
			decoding="async"
			draggable={false}
			className={cn("block max-w-none select-none object-cover", className)}
			// Figma's rotation is counter-clockwise; CSS turns clockwise
			style={{ width: size, height: size, transform: coin.rotate ? `rotate(${-coin.rotate}deg)` : undefined, ...style }}
		/>
	);
}

export const hasCompanyLogo = (ticker: string): boolean => companyCoin(ticker) !== null;
