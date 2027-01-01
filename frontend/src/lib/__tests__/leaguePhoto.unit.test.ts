/**
 * The website's league photo (finish brief 4, W3): the centre square at most 512 px, the base64 body of the upload,
 * the one smaller re-encode, which photos Remove photo may clear, and the words of a failed change.
 */
import { describe, expect, it, vi } from "vitest";
import {
	base64Of,
	centreSquare,
	isLeaguePhoto,
	leaguePhotoUpload,
	NETWORK_LINE,
	OTHER_LINE,
	PHOTO_LIMIT_LINE,
	PHOTO_MAX_BYTES,
	photoErrorLine,
	squareJpeg,
	UNUSABLE_LINE,
	UnusablePhoto,
} from "../leaguePhoto";

describe("the centre square", () => {
	it("takes the middle of a landscape or portrait picture and draws it at most 512 px a side", () => {
		expect(centreSquare(4000, 3000)).toEqual({ sx: 500, sy: 0, side: 3000, out: 512 });
		expect(centreSquare(3024, 4032)).toEqual({ sx: 0, sy: 504, side: 3024, out: 512 });
		expect(centreSquare(300, 600)).toEqual({ sx: 0, sy: 150, side: 300, out: 300 });
		expect(centreSquare(512, 512)).toEqual({ sx: 0, sy: 0, side: 512, out: 512 });
		// an odd difference starts on a whole pixel
		expect(centreSquare(301, 200)).toEqual({ sx: 50, sy: 0, side: 200, out: 200 });
		// never a zero-sized canvas
		expect(centreSquare(0, 0).out).toBe(1);
	});

	it("is not taken from a picture with no size of its own (an SVG without a width and a height)", async () => {
		// jsdom decodes and draws nothing: a stand-in image that decodes with no natural size, and a stand-in object URL
		class NoSizeImage {
			decoding = "";
			src = "";
			naturalWidth = 0;
			naturalHeight = 0;
			decode() {
				return Promise.resolve();
			}
		}
		const before = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
		const revoke = vi.fn();
		URL.createObjectURL = () => "blob:stak-test";
		URL.revokeObjectURL = revoke;
		vi.stubGlobal("Image", NoSizeImage);
		const created = vi.spyOn(document, "createElement");
		try {
			const svg = new Blob(['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"/>'], { type: "image/svg+xml" });
			await expect(squareJpeg(svg)).rejects.toBeInstanceOf(UnusablePhoto);
			// refused before anything is drawn: no one-pixel square goes up as the photo
			expect(created).not.toHaveBeenCalledWith("canvas");
			expect(revoke).toHaveBeenCalledWith("blob:stak-test");
		} finally {
			created.mockRestore();
			URL.createObjectURL = before.create;
			URL.revokeObjectURL = before.revoke;
			vi.unstubAllGlobals();
		}
	});
});

describe("which photo is the league's own", () => {
	it("is a photo served by GET /api/league/photos/ph_<20>, never a Google account photo", () => {
		expect(isLeaguePhoto("https://api.example.com/api/league/photos/ph_q7Rk2V9sXbA1mN4cT8yD")).toBe(true);
		expect(isLeaguePhoto("http://10.0.2.2:3001/api/league/photos/ph_q7Rk2V9sXbA1mN4cT8yD/")).toBe(true);
		expect(isLeaguePhoto("https://lh3.googleusercontent.com/a/ACg8ocK")).toBe(false);
		expect(isLeaguePhoto("https://api.example.com/api/league/photos/ph_short")).toBe(false);
		expect(isLeaguePhoto("not a url")).toBe(false);
		expect(isLeaguePhoto(null)).toBe(false);
		expect(isLeaguePhoto(undefined)).toBe(false);
	});
});

describe("the upload's body", () => {
	it("is the JPEG's bytes as base64 with no data: prefix", async () => {
		await expect(base64Of(new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" }))).resolves.toBe("/9j/");
	});

	it("is a JPEG encoded at quality 0.85 from the picked file", async () => {
		const file = new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" });
		const encode = vi.fn(async () => new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" }));
		await expect(leaguePhotoUpload(file, encode)).resolves.toEqual({ contentType: "image/jpeg", data: "/9j/" });
		expect(encode).toHaveBeenCalledTimes(1);
		expect(encode).toHaveBeenCalledWith(file, 0.85);
	});

	it("is encoded once more, smaller, when the first encode is over the server's 300,000 bytes", async () => {
		const file = new Blob([new Uint8Array([1])]);
		const big = new Blob([new Uint8Array(PHOTO_MAX_BYTES + 1)]);
		const small = new Blob([new Uint8Array([0xff, 0xd8, 0xff])]);
		const encode = vi.fn().mockResolvedValueOnce(big).mockResolvedValueOnce(small);
		await expect(leaguePhotoUpload(file, encode)).resolves.toEqual({ contentType: "image/jpeg", data: "/9j/" });
		expect(encode.mock.calls.map((call) => call[1])).toEqual([0.85, 0.6]);
	});

	it("is not sent when even the smaller encode is over the limit", async () => {
		const big = new Blob([new Uint8Array(PHOTO_MAX_BYTES + 1)]);
		await expect(leaguePhotoUpload(new Blob([]), vi.fn().mockResolvedValue(big))).rejects.toBeInstanceOf(UnusablePhoto);
	});
});

describe("the line under the avatar when a change fails", () => {
	it("reuses the apps' auth lines, word for word", () => {
		expect(NETWORK_LINE).toBe("Couldn’t reach STAK. Check your connection.");
		expect(OTHER_LINE).toBe("Something went wrong. Try again.");
	});

	it("says what went wrong", () => {
		expect(photoErrorLine(new UnusablePhoto())).toBe(UNUSABLE_LINE);
		expect(photoErrorLine({ status: 400, code: "invalid_photo" })).toBe(UNUSABLE_LINE);
		expect(photoErrorLine({ status: 413, code: "photo_too_large" })).toBe(UNUSABLE_LINE);
		expect(photoErrorLine({ status: 413, code: null })).toBe(UNUSABLE_LINE);
		expect(photoErrorLine({ status: 429, code: "photo_limit" })).toBe(PHOTO_LIMIT_LINE);
		expect(photoErrorLine(new TypeError("Failed to fetch"))).toBe(NETWORK_LINE);
		expect(photoErrorLine({ status: 500, code: "internal" })).toBe(OTHER_LINE);
		expect(photoErrorLine({ status: 429, code: null })).toBe(OTHER_LINE);
		expect(UNUSABLE_LINE).toBe("That picture can’t be used. Try another one.");
		expect(PHOTO_LIMIT_LINE).toBe("Too many photo changes. Try again later.");
	});

	it("says the picture can't be used, never the network line, when this browser cannot make the upload", async () => {
		const file = new Blob([new Uint8Array([1])]);
		const tainted = vi.fn().mockRejectedValue(new DOMException("The canvas has been tainted by cross-origin data.", "SecurityError"));
		const failure = await leaguePhotoUpload(file, tainted).catch((e: unknown) => e);
		expect(failure).toBeInstanceOf(UnusablePhoto);
		expect(photoErrorLine(failure)).toBe(UNUSABLE_LINE);
		const unreadable = vi.fn().mockRejectedValue(new TypeError("Failed to execute 'readAsDataURL'"));
		expect(photoErrorLine(await leaguePhotoUpload(file, unreadable).catch((e: unknown) => e))).toBe(UNUSABLE_LINE);
	});
});
