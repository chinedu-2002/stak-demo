import { describe, expect, it } from "vitest";
import { swipedCount, swipedLabel } from "../ring";

describe("Discover's ring counts the cards swiped (owner, 2026-11-21)", () => {
	it("reads 0/12 before any swipe, k/12 after k, and 12/12 at the end", () => {
		expect(swipedCount(0, 12)).toBe(0);
		expect(swipedCount(1, 12)).toBe(1);
		expect(swipedCount(11, 12)).toBe(11);
		expect(swipedCount(12, 12)).toBe(12);
	});

	it("never reads below 0 or past the deck", () => {
		expect(swipedCount(-1, 12)).toBe(0);
		expect(swipedCount(20, 12)).toBe(12);
	});

	it("is announced as swiped cards", () => {
		expect(swipedLabel(0, 12)).toBe("0 of 12 swiped");
		expect(swipedLabel(5, 12)).toBe("5 of 12 swiped");
		expect(swipedLabel(12, 12)).toBe("12 of 12 swiped");
	});
});
