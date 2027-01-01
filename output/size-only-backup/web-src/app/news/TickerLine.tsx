import { useEffect, useState } from "react";

/**
 * The ticker card's line (Figma 2:4517 unsaved / 2:4626 saved): a 270.4 x 72.8 vector, stroke #2FD08A 6.24 CENTER,
 * round caps and joins, at the left of the card's 320 content column. Figma exports it as a 276.641 x 79.0415 SVG:
 * the line's box plus half the stroke (3.12077 x 3.1208) on every side.
 *
 * Above 1440 the card stretches (its rail keeps its 360 : 720 share of the column), and the line keeps its share of
 * the card, 270.4 / 320 = 84.5%, like every chart line of the app: its points spread while its stroke stays 6.24 and
 * its height stays 72.8. An <img> would widen the stroke with the points, so Figma's file is drawn inline with a
 * non-scaling stroke once it has loaded (the <img> draws it until then; at 1440 both are the frame's picture). The
 * export's side margins are a share of the line's width, so the path's own ends land on the slot's edges at any width.
 */
const LINE_W = 270.4;
const PAD_X = 3.12077;
const PAD_Y = 3.1208;
const SIDE = `${((-PAD_X / LINE_W) * 100).toFixed(5)}%`;

const markupCache = new Map<string, Promise<string>>();

/** Figma's exported SVG as markup (same bytes, same drawing), so the page can draw the file itself inline. */
function useSvgMarkup(url: string): string | null {
	const [markup, setMarkup] = useState<string | null>(null);
	useEffect(() => {
		let alive = true;
		let request = markupCache.get(url);
		if (!request) {
			request = fetch(url).then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))));
			request.catch(() => markupCache.delete(url));
			markupCache.set(url, request);
		}
		request
			.then((text) => {
				// only a plain SVG document from our own folder is ever inlined
				if (alive && /^\s*<svg[\s>]/.test(text) && !/<script|<foreignObject|\son[a-z]+\s*=/i.test(text)) setMarkup(text);
			})
			.catch(() => {
				/* the <img> keeps drawing the file */
			});
		return () => {
			alive = false;
		};
	}, [url]);
	return markup;
}

export function TickerLine({ src }: { src: string }) {
	const markup = useSvgMarkup(src);
	return (
		<div className="relative h-[72.8px] w-[84.5%] shrink-0" aria-hidden="true">
			<div className="absolute" style={{ top: -PAD_Y, bottom: -PAD_Y, left: SIDE, right: SIDE }}>
				{markup ? (
					<div
						className="size-full [&>svg]:block [&>svg]:size-full [&_path]:[vector-effect:non-scaling-stroke]"
						// biome-ignore lint/security/noDangerouslySetInnerHtml: Figma's exported line file, same origin, checked above
						dangerouslySetInnerHTML={{ __html: markup }}
					/>
				) : (
					<img alt="" src={src} width={276.641} height={79.0415} className="block size-full max-w-none" />
				)}
			</div>
		</div>
	);
}
