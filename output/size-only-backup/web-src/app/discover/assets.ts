/**
 * Figma assets for section 04 · Discover. Every file is Figma's own export of the layer it is named after
 * (public/figma/discover/<layer name>__<node id>.<ext>), downloaded with download_assets on the layer's parent and
 * saved as given (2026-10-19: 2:2959 the deck column, 2:2951 the ring, 2:3206 the Saved chip, 2:3425 the completion
 * ring, 2:3234 the toast).
 *
 * Byte identity: Figma serialises an SVG two ways. download_assets (and get_design_context's asset URLs taken the same
 * night) write a path's `stroke` before `stroke-width` and the ring's circle from (26.4,48); the serialiser behind the
 * stock group's copy of the chevron 2:3570 (public/figma/stock/frame__2-3570.svg) writes `stroke` after
 * `stroke-linejoin` and the circle from (48,26.4). The path data, colours, widths, caps and gradient stops are the
 * same, so the drawings are identical; a byte comparison must be made against the same export path as the saved file.
 * A gradient's id (paint0_linear_0_N) and a filter's (filter0_f_0_N) are counters Figma assigns per export, so no two
 * exports of the beam or the box vector share bytes; everything else in them does.
 */
const figma = "/figma/discover";

export const D = {
	ring: `${figma}/frame__2-2952.svg`, // "Ring" 2:2951 > "Frame" 2:2952: the 52.8 ring, #2A3346 track and the 1/12 arc
	ringDone: `${figma}/frame__2-3426.svg`, // "Completion ring" 2:3425 > "Frame" 2:3426: the 79.2 full ring (12/12)
	/**
	 * 22px chevron-left (Back, Nav · Previous; rotated for Next): Figma's export of the deck's own arrow layer, "Frame"
	 * 2:3079 inside "Nav · Previous" 2:3078, the same drawing as 2:3082 (Next), the receipt's Back 2:3454 and the stock
	 * page's 2:3570 (download_assets 2026-10-18, confirmed byte for byte against download_assets on 2026-10-19).
	 */
	chevron: `${figma}/frame__2-3079.svg`,
	bookmark: `${figma}/icon-bookmark__2-3063.svg`, // Save pill glyph "icon/bookmark" 2:3063 (12.733 at 1x, #AEAEAE outline)
	bookmarkSaved: `${figma}/icon-bookmark__2-3208.svg`, // Saved pill glyph 2:3208 (the #D9D9D9 filled bookmark)
	toastBookmark: `${figma}/icon-bookmark__2-3235.svg`, // 17px white glyph in the "Saved to My STAK" toast 2:3234 > 2:3235
	/**
	 * The card illustration's layers (2:3044 "Frame 1618869052"): the open box and the light beam.
	 * The box ("Group 1000002777" 2:3045) as Figma renders it: Figma's exportAsync({ format PNG, scale 2, contentsOnly })
	 * of the layer, 545 x 258 px = 272.5 x 129 (7742 bytes, FNV-1a 7ea67164 on 2026-10-19, byte for byte this file),
	 * cut where the clipping frame 2:3043 cuts it (the layer's render bounds, 272.152 x 128.6 from (-26.514, 78.595) in
	 * the art frame) on a transparent ground, so the same file serves the three cards' three fills. Figma draws the
	 * box's abutting faces without seams; a browser rasterising the vector (group-1000002777__2-3045.svg, saved beside
	 * it) leaves a hairline of the card showing along every shared edge, so the cards use Figma's raster.
	 * group-1000002777_2-3045@2x-export.png is download_assets' 2x export of the same layer: the same drawing with the
	 * front card's #142844 frame fill and the clip's half-covered last row baked in. It fits that one card only (the
	 * side frames are #253a59 / #2f486e) and would cut the clipped row twice, so nothing draws it.
	 */
	deckBoxRaster: `${figma}/group-1000002777_2-3045@2x.png`,
	deckBeam: `${figma}/vector-7__2-3058.svg`, // "Vector 7" 2:3058, 142.687 x 153.394 at (37.146, -5.306): Figma's SVG export
} as const;

/**
 * The glass company coins Figma draws (500 x 500 source images, FILL into a square layer). The deck frames use three
 * of them (2:3060 "6 nvidia 1", 2:3020 "Image" = 7 apple 1, 2:2981 "Image" = 3 google 1; download_assets on 2:2959
 * returned the three raw images byte for byte these files on 2026-10-19); the onboarding hero (2:5712, 1:180 on the
 * phone page) holds the same set plus Amazon, Shopify and Twitch. `rotate` is the layer's Figma rotation (degrees,
 * counter-clockwise): Figma sets the Google coin at 49.532 in the deck (2:2979) and 50 in the hero. Twitch ("1 twitch
 * 1") has no listed ticker. Every other company has no Figma coin: its card shows the box and the beam alone, nothing
 * drawn in its place (ruling of 2026-10-19: the user decides between coin art in the Figma and a narrower deck).
 */
type Coin = { src: string; rotate: number };
const COINS: Record<string, Coin> = {
	NVDA: { src: `${figma}/6-nvidia-1_2-3060.png`, rotate: 0 },
	AAPL: { src: `${figma}/7-apple-1_2-5740.png`, rotate: 0 },
	GOOGL: { src: `${figma}/3-google-1_2-5732.png`, rotate: 49.532 },
	GOOG: { src: `${figma}/3-google-1_2-5732.png`, rotate: 49.532 },
	AMZN: { src: `${figma}/5-amazon-1_2-5725.png`, rotate: 0 },
	SHOP: { src: `${figma}/4-shopify-1_2-5735.png`, rotate: 0 },
};

export const companyCoin = (ticker: string): Coin | null => COINS[ticker.trim().toUpperCase()] ?? null;
