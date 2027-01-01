/**
 * Discover's ring counts the cards swiped (owner, 2026-11-21: "Count swipes: 0/12 (Recommended)", on both apps and the
 * website; finish brief 4, W4): 0/12 before any swipe, with the ring empty, k/12 after k swipes, 12/12 at the end (the
 * receipt). A swipe moves past a card: Pass (›, →, or a sideways swipe on a touch screen), so the count is the deck's
 * pointer. A Save, a practice buy and a Save made on the card's own page keep the card in front and leave the count
 * where it is; Previous brings the card before back, and the count with it.
 * Before, the ring named the card in front (index + 1, coordinator ruling N29a), as Figma draws it: 1/12 over the first
 * card (2:2944, 2:3239) and 2/12 over a saved first card (2:3089). Those figures are the old rule's; no address of the
 * deck draws them now, its frame previews included.
 */
export function swipedCount(index: number, total: number): number {
	return Math.max(0, Math.min(total, Math.floor(index)));
}

/** What assistive technology hears for the ring: "0 of 12 swiped" (the brief's words for both apps and the website). */
export function swipedLabel(count: number, total: number): string {
	return `${count} of ${total} swiped`;
}
