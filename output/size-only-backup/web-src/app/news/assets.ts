/**
 * News section assets: Figma's own exports of the News frames (2:4359 listing, 2:4453 / 2:4555 article),
 * saved in public/figma/news as `<layer>__<node id>`. The thumbnails and the hero are the layers' original
 * image fills (byte for byte what Figma holds), drawn with the fills' FILL scale mode (object-cover).
 */
const base = "/figma/news";

export const N = {
	/** 2:4367, the 20px magnifier inside the 40px "Search" button (2:4366) */
	search: `${base}/search-frame__2-4367.svg`,
	/** 2:4385, the brief card's three page dots (three 6px ellipses, 6px apart) */
	dots: `${base}/dots-frame__2-4385.svg`,
	/**
	 * 2:4394 "Group 314", the Market Mood gauge: Figma's PNG export at 3x (202x101). Its SVG export stacks the three
	 * arcs on a full red half-ring, which bleeds pink through the grey arc's anti-aliased edges; Figma's render does not.
	 */
	gauge: `${base}/group-314__2-4394@3x.png`,
	/** 2:4458, the 22px chevron inside the 40px "Back" button (2:4457) */
	back: `${base}/back-frame__2-4458.svg`,
	/** 2:4465 "phone_centered_gradient 1", the hero's 908x605 image fill */
	hero: `${base}/phone-centered-gradient-1__2-4465.png`,
	/** 2:4469 "Polygon 1", the hero's play mark (rotated 90deg in the frame) */
	polygon: `${base}/polygon-1__2-4469.svg`,
	/** 2:4470 "icon/bookmark", the unsaved hero's outline bookmark */
	bookmark: `${base}/icon-bookmark__2-4470.svg`,
	/** 2:4572 "icon/bookmark", the filled bookmark of the saved hero's "Saved to My STAK" toast */
	bookmarkSaved: `${base}/icon-bookmark__2-4572.svg`,
	/** 2:4482 "icon/sparkle", The gist */
	sparkle: `${base}/icon-sparkle__2-4482.svg`,
	/** 2:4485 "icon/check-circle", one per gist line */
	check: `${base}/icon-check-circle__2-4485.svg`,
	/** 2:4505 "external link", next to Source */
	externalLink: `${base}/external-link__2-4505.svg`,
	/** 2:4517 "Vector", the unsaved ticker card's line */
	chart: `${base}/vector__2-4517.svg`,
	/** 2:4626 "Vector", the saved ticker card's line */
	chartSaved: `${base}/vector__2-4626.svg`,
	/** 2:4542 "Vector", the plus of Add to STAK */
	plus: `${base}/vector__2-4542.svg`,
	/** 2:4631 "Vector", the chevron of "View AAPL in My STAK" (drawn pointing down, turned -90deg) */
	chevron: `${base}/vector__2-4631.svg`,
	/** the six "Thumb" image fills of the listing's news cards */
	thumbs: {
		nvidia: `${base}/thumb__2-4409.jpg`,
		apple: `${base}/thumb__2-4416.jpg`,
		tesla: `${base}/thumb__2-4423.jpg`,
		jobs: `${base}/thumb__2-4433.jpg`,
		memory: `${base}/thumb__2-4440.jpg`,
		oil: `${base}/thumb__2-4447.png`,
	},
} as const;
