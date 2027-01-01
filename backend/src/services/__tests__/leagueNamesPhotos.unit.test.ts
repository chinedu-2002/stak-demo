import { describe, expect, it } from "vitest";
import { LeagueError } from "../league/errors.js";
import { boardPhoto, checkProfileName, initialOf, photoUrl, publicName } from "../league/names.js";
import { cleanJpeg, cleanPng, preparePhoto, type CleanPhoto } from "../league/photos.js";
import {
	REAL_ICC_JPEG, REAL_PNG, REAL_PROGRESSIVE_JPEG, REAL_THUMBNAIL_JPEG, iccSegments, jfifSegment, jpegSegment, makeJpeg, makePng, makeProgressiveJpeg,
	makeScanlessJpeg, pngChunk, pngOf,
} from "./leagueFakes.js";

function refusal(fn: () => unknown): LeagueError {
	try {
		fn();
	} catch (error) {
		if (error instanceof LeagueError) return error;
		throw error;
	}
	throw new Error("expected a LeagueError");
}

/**
 * The marker segments of a JPEG up to and including its first start-of-scan header: each one's
 * marker, the offset of its FF, and its bytes from the length field on. For files with no fill
 * bytes before a marker: an encoder's own file, the kit's, and whatever the strip returns.
 */
function headSegments(bytes: Buffer): Array<{ marker: number; at: number; segment: Buffer }> {
	const found: Array<{ marker: number; at: number; segment: Buffer }> = [];
	let at = 2;
	while (at + 4 <= bytes.length && bytes[at] === 0xff) {
		const marker = bytes[at + 1];
		if (marker === 0xd9) break;
		if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
			at += 2; // no length
			continue;
		}
		const segment = bytes.subarray(at + 2, at + 2 + bytes.readUInt16BE(at + 2));
		found.push({ marker, at, segment });
		if (marker === 0xda) break;
		at += 2 + segment.length;
	}
	return found;
}

/** The APP0 segments before the first scan, each from its length field on. */
const headApp0s = (bytes: Buffer): Buffer[] => headSegments(bytes).filter((s) => s.marker === 0xe0).map((s) => s.segment);

describe("publicName", () => {
	it("shows First L. for two or more words and capitalizes like the apps", () => {
		expect(publicName("emeka okafor")).toBe("Emeka O.");
		expect(publicName("  Maya   Jane  adeyemi ")).toBe("Maya A.");
		expect(publicName("hamza")).toBe("Hamza");
	});

	it("falls back to STAK User for empty names, emails and links", () => {
		expect(publicName("")).toBe("STAK User");
		expect(publicName(null)).toBe("STAK User");
		expect(publicName("emeka@example.com")).toBe("STAK User");
		expect(publicName("visit www.spam.biz")).toBe("STAK User");
		expect(publicName("https://x.y")).toBe("STAK User");
	});

	it("drops control characters and keeps at most 24 characters", () => {
		expect(publicName("Ade\u0000​ola Bello")).toBe("Adeola B.");
		expect(publicName("Supercalifragilisticexpialidocious")).toHaveLength(24);
		expect(Array.from(publicName("Supercalifragilisticexpialidocious Smith"))).toHaveLength(24);
	});

	it("gives one upper-case letter for the avatar", () => {
		expect(initialOf("emeka O.")).toBe("E");
		expect(initialOf("STAK User")).toBe("S");
		expect(initialOf("Ọlá")).toBe("Ọ");
	});
});

describe("checkProfileName", () => {
	it("accepts letters of any script, digits, spaces, . ' - and capitalizes", () => {
		expect(checkProfileName("emeka okafor")).toEqual({ ok: true, name: "Emeka Okafor" });
		expect(checkProfileName("o’brien-smith jr.")).toEqual({ ok: true, name: "O'brien-smith Jr." });
		expect(checkProfileName("Zoë Ọlá 2")).toEqual({ ok: true, name: "Zoë Ọlá 2" });
	});

	it("refuses with the reason the client shows", () => {
		expect(checkProfileName("   ")).toEqual({ ok: false, reason: "length" });
		expect(checkProfileName("x".repeat(41))).toEqual({ ok: false, reason: "length" });
		expect(checkProfileName("me@mail.com")).toEqual({ ok: false, reason: "link" });
		expect(checkProfileName("www.me")).toEqual({ ok: false, reason: "link" });
		expect(checkProfileName("Emeka <b>")).toEqual({ ok: false, reason: "characters" });
		expect(checkProfileName("Emeka 🚀")).toEqual({ ok: false, reason: "characters" });
	});
});

describe("board photos", () => {
	const own = "https://api.thestak.org/api/league/photos/ph_q7Rk2V9sXbA1mN4cT8yD";

	it("passes our own photo only when it is the one this account uploaded", () => {
		expect(boardPhoto(own, { photoId: "ph_q7Rk2V9sXbA1mN4cT8yD", photoHidden: false })).toEqual({ own: "ph_q7Rk2V9sXbA1mN4cT8yD" });
		expect(boardPhoto(own, { photoId: "ph_otherOTHERother1234", photoHidden: false })).toBeNull();
		expect(boardPhoto(own, { photoId: "ph_q7Rk2V9sXbA1mN4cT8yD", photoHidden: true })).toBeNull();
	});

	it("passes Google account photos and nothing else", () => {
		expect(boardPhoto("https://lh3.googleusercontent.com/a/abc=s96-c", null)).toEqual({ url: "https://lh3.googleusercontent.com/a/abc=s96-c" });
		expect(boardPhoto("http://lh3.googleusercontent.com/a/abc", null)).toBeNull();
		expect(boardPhoto("https://evil.example/tracker.png", null)).toBeNull();
		expect(boardPhoto("not a url", null)).toBeNull();
	});

	it("builds own photo URLs on the caller's API base", () => {
		expect(photoUrl({ own: "ph_q7Rk2V9sXbA1mN4cT8yD" }, "http://10.0.2.2:3001")).toBe("http://10.0.2.2:3001/api/league/photos/ph_q7Rk2V9sXbA1mN4cT8yD");
		expect(photoUrl(null, "http://10.0.2.2:3001")).toBeNull();
	});
});

describe("preparePhoto", () => {
	it("strips EXIF (APP1) and comments from a JPEG and keeps the image data", () => {
		const jpeg = makeJpeg(512, 384);
		expect(jpeg.includes(Buffer.from("GPS-LATITUDE"))).toBe(true);
		const photo = preparePhoto("image/jpeg", jpeg.toString("base64"));
		expect(photo).toMatchObject({ contentType: "image/jpeg", width: 512, height: 384 });
		expect(photo.bytes.includes(Buffer.from("GPS-LATITUDE"))).toBe(false);
		expect(photo.bytes.includes(Buffer.from("taken at home"))).toBe(false);
		expect(photo.bytes.includes(Buffer.from("JFIF"))).toBe(true);
		expect(photo.bytes.subarray(-7)).toEqual(Buffer.from([0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd9]));
		expect(cleanJpeg(photo.bytes)?.bytes).toEqual(photo.bytes); // already clean
	});

	it("reads PNG dimensions and drops text chunks", () => {
		const photo = preparePhoto("image/png", makePng(300, 200).toString("base64"));
		expect(photo).toMatchObject({ contentType: "image/png", width: 300, height: 200 });
		expect(photo.bytes.includes(Buffer.from("Lagos"))).toBe(false);
		expect(photo.bytes.includes(Buffer.from("IDAT"))).toBe(true);
	});

	it("refuses other types, undecodable data, oversized images and too many bytes", () => {
		expect(refusal(() => preparePhoto("image/gif", "R0lGOD")).body()).toMatchObject({ code: "invalid_photo", reason: "type" });
		expect(refusal(() => preparePhoto("image/jpeg", "not base64!!")).body()).toMatchObject({ code: "invalid_photo", reason: "decode" });
		expect(refusal(() => preparePhoto("image/jpeg", makePng(10, 10).toString("base64"))).body()).toMatchObject({ reason: "decode" });
		expect(refusal(() => preparePhoto("image/jpeg", makeJpeg(2048, 100).toString("base64"))).body()).toMatchObject({ reason: "dimensions" });
		const huge = Buffer.concat([makeJpeg(100, 100), Buffer.alloc(300_001)]).toString("base64");
		const err = refusal(() => preparePhoto("image/jpeg", huge));
		expect(err.status).toBe(413);
		expect(err.body()).toMatchObject({ code: "photo_too_large", maxBytes: 300_000 });
	});
});

// The strip goes on past the first scan (lead's ruling B2, 2026-11-16): APPn and COM between
// the scans of a progressive file go, and so does everything after the end of the image.
describe("photo metadata past the first scan and after the end of the image", () => {
	const EOI = Buffer.from([0xff, 0xd9]);
	const hex = (bytes: Buffer | undefined): string | undefined => bytes?.toString("hex");
	/** What the kit plants in its uploads. */
	const PLANTED = ["GPS-LATITUDE", "taken at home", "GPS-BETWEEN-SCANS", "comment between scans", "IPTC-BETWEEN-SCANS", "THUMBNAIL-BETWEEN-SCANS"];
	const found = (bytes: Buffer, planted: string[] = PLANTED): string[] => planted.filter((s) => bytes.includes(Buffer.from(s)));
	const count = (bytes: Buffer, marker: number[]): number => {
		const needle = Buffer.from(marker);
		let n = 0;
		for (let at = bytes.indexOf(needle); at >= 0; at = bytes.indexOf(needle, at + 1)) n++;
		return n;
	};
	/** The kit's JPEG as it is stored, and the same without its end-of-image marker: SOI ... the scan data. */
	const storedJpeg = (): { full: Buffer; scans: Buffer } => {
		const full = cleanJpeg(makeJpeg(512, 384))!.bytes;
		return { full, scans: full.subarray(0, full.length - 2) };
	};

	it("keeps every scan, table and header of a progressive JPEG and drops each APPn and COM between the scans", () => {
		const { bytes, clean } = makeProgressiveJpeg(640, 480);
		expect(found(bytes)).toEqual(PLANTED);

		const photo = preparePhoto("image/jpeg", bytes.toString("base64"));

		expect(photo).toMatchObject({ contentType: "image/jpeg", width: 640, height: 480 });
		expect(hex(photo.bytes)).toBe(hex(clean));
		expect(found(photo.bytes)).toEqual([]);
		expect(count(photo.bytes, [0xff, 0xda])).toBe(3); // the three scans
		expect(photo.bytes.subarray(-5)).toEqual(Buffer.from([0x21, 0x43, 0x65, 0xff, 0xd9])); // the last scan, then the end of the image
		expect(hex(cleanJpeg(photo.bytes)?.bytes)).toBe(hex(photo.bytes)); // already clean
	});

	it("returns a real progressive JPEG (libjpeg-turbo, 10 scans) as its encoder wrote it, less the metadata", () => {
		const planted = ["EXIF-MAKE-IN-HEAD", "COMMENT-IN-HEAD", "GPS-BETWEEN-SCANS", "COMMENT-BETWEEN-SCANS", "AFTER-THE-END-OF-IMAGE", "GPS-AFTER-THE-END"];
		expect(found(Buffer.from(REAL_PROGRESSIVE_JPEG.upload, "base64"), planted)).toEqual(planted);

		const photo = preparePhoto("image/jpeg", REAL_PROGRESSIVE_JPEG.upload);

		expect(photo).toMatchObject({ width: REAL_PROGRESSIVE_JPEG.width, height: REAL_PROGRESSIVE_JPEG.height });
		expect(photo.bytes.toString("base64")).toBe(REAL_PROGRESSIVE_JPEG.clean);
		expect(found(photo.bytes, planted)).toEqual([]);
		expect(count(photo.bytes, [0xff, 0xda])).toBe(REAL_PROGRESSIVE_JPEG.scans);
	});

	it("stores nothing after the end of the image: what follows a JPEG's EOI or a PNG's IEND is dropped", () => {
		const jpeg = makeJpeg(512, 384);
		const stored = preparePhoto("image/jpeg", jpeg.toString("base64")).bytes;
		expect(stored.subarray(-2)).toEqual(EOI);
		const trailers = [
			Buffer.from("trailing bytes"),
			makeJpeg(64, 64), // a second picture with its own EXIF, as a phone stores a depth map or a motion photo
			Buffer.concat([jpegSegment(0xe1, "Exif\0\0GPS-AFTER-THE-END"), EOI]),
			Buffer.alloc(300, 0xff),
		];
		for (const trailer of trailers) {
			const photo = preparePhoto("image/jpeg", Buffer.concat([jpeg, trailer]).toString("base64"));
			expect(hex(photo.bytes)).toBe(hex(stored));
		}
		// A progressive file ends at its own EOI: not at the FF D9 inside one of its tables, not at the trailer's.
		const progressive = makeProgressiveJpeg(640, 480, Buffer.concat([Buffer.from("GPS-AFTER-THE-END"), EOI]));
		expect(hex(cleanJpeg(progressive.bytes)?.bytes)).toBe(hex(progressive.clean));

		const png = makePng(300, 200);
		const storedPng = preparePhoto("image/png", png.toString("base64")).bytes;
		expect(storedPng.toString("latin1", storedPng.length - 8, storedPng.length - 4)).toBe("IEND");
		const withTrailer = Buffer.concat([png, Buffer.from("Lagos, after the end"), makePng(8, 8)]);
		expect(hex(preparePhoto("image/png", withTrailer.toString("base64")).bytes)).toBe(hex(storedPng));
	});

	it("never throws on a file cut short: every cut is refused as undecodable or cleans to the start of the whole file's result", () => {
		const uploads: Array<{ type: "image/jpeg" | "image/png"; whole: Buffer }> = [
			{ type: "image/jpeg", whole: makeJpeg(512, 384) },
			{ type: "image/jpeg", whole: makeProgressiveJpeg(640, 480).bytes },
			{ type: "image/jpeg", whole: Buffer.from(REAL_PROGRESSIVE_JPEG.upload, "base64") },
			{ type: "image/png", whole: Buffer.concat([makePng(300, 200), Buffer.from("after the end")]) },
		];
		for (const { type, whole } of uploads) {
			const full = preparePhoto(type, whole.toString("base64")).bytes;
			let accepted = 0;
			for (let n = 0; n < whole.length; n++) {
				let photo: CleanPhoto;
				try {
					photo = preparePhoto(type, whole.subarray(0, n).toString("base64"));
				} catch (error) {
					// A refusal the client can show (400 invalid_photo), never a crash (500).
					expect(error).toBeInstanceOf(LeagueError);
					expect((error as LeagueError).body()).toMatchObject({ code: "invalid_photo", reason: "decode" });
					continue;
				}
				accepted++;
				expect(photo.bytes.length).toBeLessThanOrEqual(n);
				expect(full.subarray(0, photo.bytes.length).equals(photo.bytes)).toBe(true);
			}
			expect(accepted).toBeGreaterThan(0);
		}
	});

	it("keeps a cut JPEG up to the cut, makes up no end-of-image marker, and drops the marker or segment the cut went through", () => {
		const jpeg = makeJpeg(512, 384); // ... the SOS header, 12 34 FF 00 56 (scan data), FF D9
		const { scans } = storedJpeg();
		// Cut right after the scan data: all of it stays, and nothing is added.
		expect(hex(cleanJpeg(jpeg.subarray(0, jpeg.length - 2))?.bytes)).toBe(hex(scans));
		// Cut through the end-of-image marker: the lone FF goes.
		expect(hex(cleanJpeg(jpeg.subarray(0, jpeg.length - 1))?.bytes)).toBe(hex(scans));
		// Cut through the stuffed FF 00 inside the scan data: the lone FF goes, 12 34 stays.
		expect(hex(cleanJpeg(jpeg.subarray(0, jpeg.length - 4))?.bytes)).toBe(hex(scans.subarray(0, scans.length - 3)));
		// Cut through an APP1 after the scan: none of it is kept, however much of it arrived.
		const exif = jpegSegment(0xe1, "Exif\0\0GPS-BETWEEN-SCANS");
		for (const n of [1, 2, 3, 4, 12, exif.length - 1]) {
			expect(hex(cleanJpeg(Buffer.concat([scans, exif.subarray(0, n)]))?.bytes)).toBe(hex(scans));
		}
		// Cut through the next scan's table: half a table is dropped too, the scan before it stays.
		const table = jpegSegment(0xc4, Buffer.alloc(20, 0x01));
		expect(hex(cleanJpeg(Buffer.concat([scans, table.subarray(0, 9)]))?.bytes)).toBe(hex(scans));
		// Cut before the first scan: there is no image yet.
		expect(cleanJpeg(jpeg.subarray(0, 30))).toBeNull();
	});

	it("passes fill bytes before a marker: a dropped segment takes them along, and the end of the image is found behind them", () => {
		const { full, scans } = storedJpeg();
		const fill = Buffer.from([0xff, 0xff, 0xff]);
		const upload = Buffer.concat([scans, fill, jpegSegment(0xe1, "Exif\0\0GPS-BETWEEN-SCANS"), fill, EOI, Buffer.from("trailing bytes")]);
		expect(hex(cleanJpeg(upload)?.bytes)).toBe(hex(full));
	});

	it("refuses a JPEG that is malformed past its first scan", () => {
		const { scans } = storedJpeg();
		const malformed = [
			Buffer.concat([scans, Buffer.from([0xff, 0xc4, 0x00, 0x01]), EOI]), // a segment length under 2
			Buffer.concat([scans, makeJpeg(8, 8)]), // a second image starts inside this one, with no end-of-image marker before it
		];
		for (const upload of malformed) {
			expect(cleanJpeg(upload)).toBeNull();
			expect(refusal(() => preparePhoto("image/jpeg", upload.toString("base64"))).body()).toMatchObject({ code: "invalid_photo", reason: "decode" });
		}
	});

	it("never throws on a corrupted upload, and cleaning its result again changes nothing (2,000 seeded mutations)", () => {
		const seeds = [makeJpeg(512, 384), makeProgressiveJpeg(640, 480).bytes, Buffer.from(REAL_PROGRESSIVE_JPEG.upload, "base64")];
		const hot = [0xff, 0x00, 0xd8, 0xd9, 0xda, 0xe0, 0xe1, 0xfe, 0xc4, 0xd0, 0x01]; // the bytes the walker decides on
		let state = 20261116;
		const next = (n: number): number => {
			state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
			return (state >>> 8) % n;
		};
		let accepted = 0;
		for (let round = 0; round < 2000; round++) {
			const upload = Buffer.from(seeds[round % seeds.length]);
			for (let k = 1 + next(3); k > 0; k--) upload[next(upload.length)] = next(4) === 0 ? next(256) : hot[next(hot.length)];
			const sent = next(3) === 0 ? upload.subarray(0, next(upload.length)) : upload;
			try {
				preparePhoto("image/jpeg", sent.toString("base64"));
			} catch (error) {
				expect(error).toBeInstanceOf(LeagueError);
			}
			const result = cleanJpeg(sent);
			if (!result) continue;
			accepted++;
			expect(result.bytes.length).toBeLessThanOrEqual(sent.length);
			expect(hex(cleanJpeg(result.bytes)?.bytes)).toBe(hex(result.bytes));
		}
		expect(accepted).toBeGreaterThan(500);
	});
});

// A thumbnail in APP0 goes too (lead's ruling B4, 2026-11-16): a player's photo is public, and
// a thumbnail can show the picture as it was before a crop. A JFXX segment is dropped whole; a
// JFIF header stays, without the thumbnail that followed it.
describe("photo thumbnails in APP0 (JFIF and JFXX)", () => {
	const SOI = Buffer.from([0xff, 0xd8]);
	const hex = (bytes: Buffer | undefined): string | undefined => bytes?.toString("hex");
	const latin1 = (text: string): Buffer => Buffer.from(text, "latin1");
	/** The kit's JPEG (512 x 384: EXIF, a comment, the picture) with `segments` where its own JFIF header stands. */
	const withApp0 = (...segments: Buffer[]): Buffer => Buffer.concat([SOI, ...segments, makeJpeg(512, 384).subarray(20)]);
	/** What must be stored of withApp0(...) when `segments` is all that stays of its APP0 segments: they, then the picture. */
	const storedWith = (...segments: Buffer[]): Buffer => Buffer.concat([SOI, ...segments, cleanJpeg(makeJpeg(512, 384))!.bytes.subarray(20)]);
	/** What the kit plants in thumbnailUpload(). */
	const PLANTED = ["THUMBNAIL-BEFORE-CROP", "PALETTE-THUMBNAIL", "RGB-THUMBNAIL-5", "GPS-LATITUDE", "taken at home"];
	const found = (bytes: Buffer): string[] => PLANTED.filter((s) => bytes.includes(Buffer.from(s)));
	/** Every carrier in one upload: a JFIF header with a 7 x 1 thumbnail behind it, and a JFXX segment of each of its three kinds. */
	const thumbnailUpload = (): Buffer => withApp0(
		jfifSegment(7, 1, "THUMBNAIL-BEFORE-CROP"),
		jpegSegment(0xe0, Buffer.concat([latin1("JFXX\0\x10"), makeJpeg(8, 8)])), // a JPEG stream: its own SOI, EXIF and EOI, inside the segment
		jpegSegment(0xe0, Buffer.concat([latin1("JFXX\0\x11\x11\x01"), Buffer.alloc(768, 0x7f), latin1("PALETTE-THUMBNAIL")])), // 17 x 1, a byte a pixel behind its palette
		jpegSegment(0xe0, "JFXX\0\x13\x05\x01RGB-THUMBNAIL-5"), // 5 x 1, three bytes a pixel
	);

	it("drops every JFXX segment and cuts the thumbnail off a JFIF header: the header and the picture are what is stored", () => {
		const upload = thumbnailUpload();
		expect(found(upload)).toEqual(PLANTED);
		expect(headApp0s(upload)).toHaveLength(4);

		const photo = preparePhoto("image/jpeg", upload.toString("base64"));

		expect(photo).toMatchObject({ contentType: "image/jpeg", width: 512, height: 384 });
		// Byte for byte what the same picture is stored as when it never had a thumbnail.
		expect(hex(photo.bytes)).toBe(hex(cleanJpeg(makeJpeg(512, 384))?.bytes));
		expect(found(photo.bytes)).toEqual([]);
		expect(headApp0s(photo.bytes).map(hex)).toEqual([hex(jfifSegment().subarray(2))]); // the 16-byte header: no thumbnail
		expect(photo.bytes.includes(latin1("JFXX"))).toBe(false);
		expect(hex(cleanJpeg(photo.bytes)?.bytes)).toBe(hex(photo.bytes)); // already clean
	});

	it("returns a real JPEG (libjpeg-turbo) as its encoder wrote it, without the two thumbnails of the picture before its crop", () => {
		const upload = Buffer.from(REAL_THUMBNAIL_JPEG.upload, "base64");
		const { width, height } = REAL_THUMBNAIL_JPEG.thumbnail;
		// What it carries: a JFIF header saying 16 x 12 with that many RGB pixels behind it, then a JFXX segment holding a JPEG stream.
		const [jfif, jfxx] = headApp0s(upload);
		expect(hex(jfif.subarray(0, 16))).toBe(hex(Buffer.concat([Buffer.from([0x02, 0x50]), latin1("JFIF\0\x01\x02\0\0\x01\0\x01"), Buffer.from([width, height])])));
		expect(jfif.length).toBe(16 + 3 * width * height);
		expect(hex(jfxx.subarray(2, 10))).toBe(hex(Buffer.concat([latin1("JFXX\0\x10"), SOI])));

		const photo = preparePhoto("image/jpeg", REAL_THUMBNAIL_JPEG.upload);

		expect(photo).toMatchObject({ contentType: "image/jpeg", width: REAL_THUMBNAIL_JPEG.width, height: REAL_THUMBNAIL_JPEG.height });
		expect(photo.bytes.toString("base64")).toBe(REAL_THUMBNAIL_JPEG.clean);
		// The header is the upload's own (its version, its density) in a segment of 16 bytes that says 0 x 0.
		expect(headApp0s(photo.bytes).map(hex)).toEqual([hex(Buffer.concat([Buffer.from([0x00, 0x10]), jfif.subarray(2, 14), Buffer.from([0, 0])]))]);
		// Nothing else went: the thumbnail's pixels and the JFXX segment (its marker, then its length field and payload).
		expect(upload.length - photo.bytes.length).toBe(3 * width * height + 2 + jfxx.length);
		expect(hex(cleanJpeg(photo.bytes)?.bytes)).toBe(hex(photo.bytes)); // already clean
	});

	it("keeps the JFIF header itself: what it says of the picture stays, only its length and thumbnail size change, and the upload is never written to", () => {
		// Version 1.01 at 300 dots per inch, not the kit's header: what is kept is seen to be the upload's own.
		const header = (width: number, height: number): Buffer => Buffer.concat([latin1("JFIF\0\x01\x01\x01\x01\x2c\x01\x2c"), Buffer.from([width, height])]);
		const bare = jpegSegment(0xe0, header(0, 0));
		const carriers = [
			jpegSegment(0xe0, Buffer.concat([header(3, 2), latin1("18-BYTES-OF-PIXELS")])), // a whole 3 x 2 thumbnail
			jpegSegment(0xe0, header(3, 2)), // a size and no pixels
			jpegSegment(0xe0, Buffer.concat([header(0, 0), latin1("BYTES-BEHIND-A-HEADER-THAT-SAYS-0-BY-0")])),
			jpegSegment(0xe0, Buffer.concat([header(255, 255), latin1("FEWER-BYTES-THAN-THE-SIZE-SAYS")])),
		];
		for (const app0 of carriers) {
			const upload = withApp0(app0);
			const sent = Buffer.from(upload);
			expect(hex(cleanJpeg(upload)?.bytes)).toBe(hex(storedWith(bare)));
			expect(upload.equals(sent)).toBe(true);
		}
		// A header with no thumbnail is stored as it is.
		expect(hex(cleanJpeg(withApp0(bare))?.bytes)).toBe(hex(storedWith(bare)));
	});

	it("cleans every APP0 before the first scan, wherever it stands: a second JFIF header, a JFXX segment behind other segments, fill bytes in front", () => {
		const table = jpegSegment(0xdb, Buffer.alloc(65, 0x10));
		const upload = Buffer.concat([
			SOI,
			jfifSegment(),
			table,
			Buffer.from([0xff, 0xff]), // fill bytes
			jfifSegment(7, 1, "THUMBNAIL-BEFORE-CROP"), // a second JFIF header, this one with a thumbnail
			jpegSegment(0xe1, "Exif\0\0GPS-LATITUDE-51.5072"),
			Buffer.from([0xff]),
			jpegSegment(0xe0, "JFXX\0\x13\x05\x01RGB-THUMBNAIL-5"),
			makeJpeg(512, 384).subarray(20),
		]);
		expect(found(upload)).toEqual(PLANTED.filter((s) => s !== "PALETTE-THUMBNAIL"));

		const result = cleanJpeg(upload)?.bytes;

		expect(hex(result)).toBe(hex(storedWith(jfifSegment(), table, jfifSegment())));
		expect(found(result!)).toEqual([]);
	});

	it("drops every APP0 that is not a JFIF header (CIFF, AVI1, a malformed JFXX, anything else): B6 keeps the JFIF header alone", () => {
		// Flipped by the lead's ruling B6 (finish brief 3b, 2026-11-21); B4 had stored these as they were.
		const others = [
			jpegSegment(0xe0, "AVI1\0\0\0\0\0\0\0\0\0\0"), // a Motion JPEG frame's APP0
			jpegSegment(0xe0, "II\x1a\0\0\0HEAPJPGMCIFF-OWNER-NAME"), // a CIFF block, the kind older Canon cameras put in APP0
			jpegSegment(0xe0, "JFIF\0\x01\x02\0\0"), // named JFIF and too short to be a header (9 of its 14 bytes)
			jpegSegment(0xe0, "JFXX"), // a malformed JFXX: no terminating zero
			jpegSegment(0xe0, "JFIF1\x01\x02\0\0\x01\0\x01\x03\x02NOT-THE-JFIF-IDENTIFIER"), // nor is this the JFIF identifier: a 1 where its zero belongs
			jpegSegment(0xe0, ""),
		];
		for (const app0 of others) {
			expect(hex(cleanJpeg(withApp0(app0))?.bytes)).toBe(hex(storedWith())); // the only APP0: no APP0 is stored
			expect(hex(cleanJpeg(withApp0(app0, jfifSegment(), app0))?.bytes)).toBe(hex(storedWith(jfifSegment()))); // around a JFIF header: the header alone
		}
	});

	it("never throws on a cut through a thumbnail and stores no part of one: every cut is refused or cleans to the start of the whole file's result", () => {
		for (const whole of [thumbnailUpload(), Buffer.from(REAL_THUMBNAIL_JPEG.upload, "base64")]) {
			const full = preparePhoto("image/jpeg", whole.toString("base64")).bytes;
			let accepted = 0;
			for (let n = 0; n < whole.length; n++) {
				let photo: CleanPhoto;
				try {
					photo = preparePhoto("image/jpeg", whole.subarray(0, n).toString("base64"));
				} catch (error) {
					expect(error).toBeInstanceOf(LeagueError);
					expect((error as LeagueError).body()).toMatchObject({ code: "invalid_photo", reason: "decode" });
					continue;
				}
				accepted++;
				expect(full.subarray(0, photo.bytes.length).equals(photo.bytes)).toBe(true);
			}
			expect(accepted).toBeGreaterThan(0);
		}
	});

	it("stores no JFXX segment and no JFIF thumbnail whatever the upload looks like (2,000 seeded mutations of thumbnail uploads)", () => {
		const seeds = [thumbnailUpload(), Buffer.from(REAL_THUMBNAIL_JPEG.upload, "base64")];
		// The bytes the walker decides on, and the ones the two identifiers and the thumbnail kinds are made of.
		const hot = [0xff, 0x00, 0xe0, 0xe1, 0xd8, 0xd9, 0xda, 0x4a, 0x46, 0x49, 0x58, 0x10, 0x11, 0x13, 0x02, 0x50];
		let state = 20261117;
		const next = (n: number): number => {
			state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
			return (state >>> 8) % n;
		};
		let accepted = 0;
		let withJfif = 0;
		for (let round = 0; round < 2000; round++) {
			const upload = Buffer.from(seeds[round % seeds.length]);
			// Half of the hits land in the first 40 bytes: the JFIF header and the start of what follows it.
			for (let k = 1 + next(3); k > 0; k--) upload[next(next(2) === 0 ? 40 : upload.length)] = next(4) === 0 ? next(256) : hot[next(hot.length)];
			const sent = next(4) === 0 ? upload.subarray(0, next(upload.length)) : upload;
			try {
				preparePhoto("image/jpeg", sent.toString("base64"));
			} catch (error) {
				expect(error).toBeInstanceOf(LeagueError);
			}
			const result = cleanJpeg(sent);
			if (!result) continue;
			accepted++;
			expect(result.bytes.length).toBeLessThanOrEqual(sent.length);
			expect(hex(cleanJpeg(result.bytes)?.bytes)).toBe(hex(result.bytes));
			for (const app0 of headApp0s(result.bytes)) {
				const id = app0.toString("latin1", 2, 7);
				expect(id).not.toBe("JFXX\0");
				if (id !== "JFIF\0" || app0.length < 16) continue;
				withJfif++;
				expect(hex(app0.subarray(14))).toBe("0000"); // 16 bytes in all, and a thumbnail of 0 x 0
			}
		}
		expect(accepted).toBeGreaterThan(1000);
		expect(withJfif).toBeGreaterThan(900);
	});
});

// A frame header with no scan gives a size and no picture (lead's ruling B5, 2026-11-16).
describe("a JPEG with no scan", () => {
	const SOI = Buffer.from([0xff, 0xd8]);
	const EOI = Buffer.from([0xff, 0xd9]);

	it("is refused as undecodable (400 invalid_photo, reason decode): a frame header alone is not a photo", () => {
		const scanless = makeScanlessJpeg(64, 48); // SOI, APP0, SOF0, EOI
		const real = Buffer.from(REAL_THUMBNAIL_JPEG.clean, "base64");
		const firstScan = headSegments(real).find((s) => s.marker === 0xda)!.at;
		const noScan = [
			scanless,
			Buffer.concat([SOI, scanless.subarray(20)]), // SOI, SOF0, EOI
			scanless.subarray(0, -2), // cut at a segment boundary: no end-of-image marker either
			Buffer.concat([scanless.subarray(0, -2), jpegSegment(0xdb, Buffer.alloc(65, 0x10)), jpegSegment(0xc4, Buffer.alloc(20, 0x01)), EOI]), // the tables of a scan, and no scan
			Buffer.concat([real.subarray(0, firstScan), EOI]), // a real encoder's file up to its last table, then the end-of-image marker
			real.subarray(0, firstScan),
		];
		for (const upload of noScan) {
			expect(cleanJpeg(upload)).toBeNull();
			const error = refusal(() => preparePhoto("image/jpeg", upload.toString("base64")));
			expect(error.status).toBe(400);
			expect(error.body()).toMatchObject({ code: "invalid_photo", reason: "decode" });
		}
		// With its scan, the same real file is a photo.
		expect(headSegments(real).map((s) => s.marker).filter((m) => m === 0xc0 || m === 0xda)).toEqual([0xc0, 0xda]);
		expect(preparePhoto("image/jpeg", real.toString("base64"))).toMatchObject({ width: REAL_THUMBNAIL_JPEG.width, height: REAL_THUMBNAIL_JPEG.height });
	});
});

/** A seeded generator for the mutation loops below: the same draws on every run. */
function seeded(seed: number): (n: number) => number {
	let state = seed;
	return (n: number): number => {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
		return (state >>> 8) % n;
	};
}

// Only a JFIF header stays in APP0 (the lead's ruling B6, finish brief 3b, 2026-11-21): before the
// first scan every other APP0 goes too, whatever it is (CIFF, AVI1, a malformed JFXX, anything else).
describe("APP0: a JFIF header and nothing else (B6)", () => {
	const SOI = Buffer.from([0xff, 0xd8]);
	const hex = (bytes: Buffer | undefined): string | undefined => bytes?.toString("hex");
	/** APP0 segments that are not a JFIF header. */
	const NOT_JFIF = [
		jpegSegment(0xe0, "AVI1\0\0\0\0\0\0\0\0\0\0"), // a Motion JPEG frame's
		jpegSegment(0xe0, "II\x1a\0\0\0HEAPJPGMCIFF-OWNER-NAME"), // a CIFF block, the kind older Canon cameras put in APP0
		jpegSegment(0xe0, "Ocad$Rev: 14797 $\0OCAD-NOTE"), // an editor's
		jpegSegment(0xe0, "JFXX\x01\x10NOT-THE-JFXX-IDENTIFIER"), // a malformed JFXX: a 1 where its zero belongs
		jpegSegment(0xe0, "JFIF\0\x01\x02\0\0"), // a JFIF header cut short (9 of its 14 bytes)
	];
	const PLANTED = ["CIFF-OWNER-NAME", "OCAD-NOTE", "NOT-THE-JFXX-IDENTIFIER"];

	it("stores a real encoder's file as it wrote it, whatever other APP0 the upload carries and wherever it stands before the first scan", () => {
		const real = Buffer.from(REAL_THUMBNAIL_JPEG.clean, "base64"); // libjpeg-turbo's own file: SOI, its JFIF header, two tables, the frame, ...
		const head = headSegments(real);
		expect(head.slice(0, 4).map((s) => s.marker)).toEqual([0xe0, 0xdb, 0xdb, 0xc0]);
		const [jfif, table, , frame] = head;
		const frameEnd = frame.at + 2 + frame.segment.length;
		const upload = Buffer.concat([
			SOI,
			NOT_JFIF[0], // before the JFIF header
			real.subarray(2, table.at),
			NOT_JFIF[1], // behind it
			NOT_JFIF[2],
			real.subarray(table.at, frame.at),
			Buffer.from([0xff, 0xff]), // fill bytes
			NOT_JFIF[3], // between the tables and the frame
			real.subarray(frame.at, frameEnd),
			NOT_JFIF[4], // behind the frame
			real.subarray(frameEnd),
		]);
		expect(PLANTED.filter((s) => upload.includes(Buffer.from(s, "latin1")))).toEqual(PLANTED);

		const photo = preparePhoto("image/jpeg", upload.toString("base64"));

		expect(photo.bytes.toString("base64")).toBe(REAL_THUMBNAIL_JPEG.clean);
		expect(headApp0s(photo.bytes).map(hex)).toEqual([hex(jfif.segment)]); // the encoder's JFIF header, nothing else
	});

	it("stores no APP0 but a whole JFIF header saying 0 x 0, whatever the upload looks like (2,000 seeded mutations)", () => {
		const seeds = [
			Buffer.concat([SOI, ...NOT_JFIF, Buffer.from(REAL_THUMBNAIL_JPEG.upload, "base64").subarray(2)]), // every kind above, then a real file with two thumbnails
			Buffer.from(REAL_ICC_JPEG.upload, "base64"),
		];
		// The bytes the walker decides on, and the ones the identifiers are made of.
		const hot = [0xff, 0x00, 0xe0, 0xe1, 0xd8, 0xd9, 0xda, 0x4a, 0x46, 0x49, 0x58, 0x41, 0x56, 0x31, 0x10, 0x01];
		const next = seeded(20261121);
		let accepted = 0;
		let withJfif = 0;
		for (let round = 0; round < 2000; round++) {
			const upload = Buffer.from(seeds[round % seeds.length]);
			// Half of the hits land in the first 120 bytes, where the APP0 segments stand.
			for (let k = 1 + next(3); k > 0; k--) upload[next(next(2) === 0 ? 120 : upload.length)] = next(4) === 0 ? next(256) : hot[next(hot.length)];
			const sent = next(4) === 0 ? upload.subarray(0, next(upload.length)) : upload;
			try {
				preparePhoto("image/jpeg", sent.toString("base64"));
			} catch (error) {
				expect(error).toBeInstanceOf(LeagueError);
			}
			const result = cleanJpeg(sent);
			if (!result) continue;
			accepted++;
			expect(hex(cleanJpeg(result.bytes)?.bytes)).toBe(hex(result.bytes));
			for (const app0 of headApp0s(result.bytes)) {
				expect(app0.toString("latin1", 2, 7)).toBe("JFIF\0");
				expect(hex(app0.subarray(0, 2))).toBe("0010"); // 16 bytes in all
				expect(hex(app0.subarray(14))).toBe("0000"); // and a thumbnail of 0 x 0
				withJfif++;
			}
		}
		expect(accepted).toBeGreaterThan(1200);
		expect(withJfif).toBeGreaterThan(1100);
	});
});

// The colour profile stays (the lead's ruling B8, finish brief 3b, 2026-11-21): before the first scan an
// APP2 segment that starts with "ICC_PROFILE\0" is kept, every part in the order they come; every other
// APP1-APP15 still goes. Without its profile a Display P3 photo from an iPhone looks duller on the board.
describe("JPEG colour profile: ICC_PROFILE in APP2 stays (B8)", () => {
	const hex = (bytes: Buffer | undefined): string | undefined => bytes?.toString("hex");
	const latin1 = (text: string): Buffer => Buffer.from(text, "latin1");
	const ICC_ID = latin1("ICC_PROFILE\0");
	const profile = Buffer.from(REAL_ICC_JPEG.profile, "base64");
	const clean = Buffer.from(REAL_ICC_JPEG.clean, "base64");
	/** What the kit plants in REAL_ICC_JPEG.upload. */
	const PLANTED = ["PHONE-MAKE-IN-EXIF", "PHONE-MODEL-IN-EXIF", "XMP-GPS-51.5072", "COMMENT-IN-HEAD", "MPF\0"];
	const found = (bytes: Buffer): string[] => PLANTED.filter((s) => bytes.includes(latin1(s)));
	/** The APP1-APP15 segments before the first scan. */
	const headApps = (bytes: Buffer) => headSegments(bytes).filter((s) => s.marker >= 0xe1 && s.marker <= 0xef);
	const isIcc = (s: { marker: number; segment: Buffer }): boolean => s.marker === 0xe2 && s.segment.subarray(2, 14).equals(ICC_ID);
	/** The profile put back together from the ICC parts before the first scan, in the order they stand. */
	const profileIn = (bytes: Buffer): Buffer => Buffer.concat(headApps(bytes).filter(isIcc).map((s) => s.segment.subarray(16)));
	/** The encoder's file has the profile in one APP2 segment, behind its JFIF header. */
	const icc = headSegments(clean)[1];
	const theProfile = clean.subarray(icc.at, icc.at + 2 + icc.segment.length);
	/** The encoder's file with `segments` where its profile's segment stands. */
	const withProfileAs = (...segments: Buffer[]): Buffer => Buffer.concat([clean.subarray(0, icc.at), ...segments, clean.subarray(icc.at + theProfile.length)]);

	it("stores a phone's photo as its encoder wrote it, colour profile and all: EXIF, XMP, the MPF index, the comment and the depth map go (a real file)", () => {
		const upload = Buffer.from(REAL_ICC_JPEG.upload, "base64");
		expect(found(upload)).toEqual(PLANTED);
		expect(profileIn(upload).equals(profile)).toBe(true);
		expect(hex(theProfile)).toBe(hex(iccSegments(profile)[0])); // the encoder wrote the profile as the kit writes one part

		const photo = preparePhoto("image/jpeg", REAL_ICC_JPEG.upload);

		expect(photo).toMatchObject({ contentType: "image/jpeg", width: REAL_ICC_JPEG.width, height: REAL_ICC_JPEG.height });
		expect(photo.bytes.toString("base64")).toBe(REAL_ICC_JPEG.clean);
		expect(headApps(photo.bytes).map((s) => hex(s.segment.subarray(2, 16)))).toEqual([hex(Buffer.concat([ICC_ID, Buffer.from([1, 1])]))]); // one APP2: part 1 of 1
		expect(profileIn(photo.bytes).equals(profile)).toBe(true);
		expect(found(photo.bytes)).toEqual([]);
		expect(hex(cleanJpeg(photo.bytes)?.bytes)).toBe(hex(photo.bytes)); // already clean
	});

	it("keeps every part of a profile split over several APP2 segments, in the order they come, and drops what stands between them", () => {
		const parts = iccSegments(profile, 3);
		const upload = withProfileAs(
			parts[0],
			jpegSegment(0xe1, "Exif\0\0GPS-LATITUDE-51.5072"),
			parts[1],
			jpegSegment(0xfe, "taken at home"),
			jpegSegment(0xe2, "MPF\0MM\0*\0\0\0\x08MPF-INDEX-OF-A-DEPTH-MAP"),
			parts[2],
		);

		const stored = cleanJpeg(upload)?.bytes;

		expect(hex(stored)).toBe(hex(withProfileAs(...parts)));
		expect(profileIn(stored!).equals(profile)).toBe(true);
	});

	it("drops every other APP1-APP15, other APP2 segments too: an MPF index, FlashPix, a name that is not the identifier, XMP, IPTC, Adobe", () => {
		const others = [
			jpegSegment(0xe2, "MPF\0MM\0*\0\0\0\x08MPF-INDEX-OF-A-DEPTH-MAP"),
			jpegSegment(0xe2, "FPXR\0\0\x01FLASHPIX-THUMBNAIL"),
			jpegSegment(0xe2, Buffer.concat([latin1("ICC_PROFILE\x01\x01"), profile])), // a 1 where the identifier's zero belongs
			jpegSegment(0xe2, Buffer.concat([latin1("icc_profile\0\x01\x01"), profile])), // nor in lower case
			jpegSegment(0xe2, "ICC_PROFILE"), // the name cut short
			jpegSegment(0xe2, ""),
			jpegSegment(0xe1, Buffer.concat([ICC_ID, Buffer.from([1, 1]), profile])), // the identifier in APP1: only an APP2 segment is a profile's part
			jpegSegment(0xe1, "http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>XMP-GPS</x:xmpmeta>"),
			jpegSegment(0xed, "Photoshop 3.0\x008BIM\x04\x04IPTC-BYLINE"),
			jpegSegment(0xee, "Adobe\0\x64\0\0\0\0\x01"),
			jpegSegment(0xef, "APP15-NOTE"),
		];
		for (const other of others) {
			expect(hex(cleanJpeg(withProfileAs(other, theProfile))?.bytes)).toBe(hex(clean));
			expect(hex(cleanJpeg(withProfileAs(theProfile, other))?.bytes)).toBe(hex(clean));
		}
		expect(hex(cleanJpeg(withProfileAs(...others, theProfile, ...others))?.bytes)).toBe(hex(clean));
	});

	it("keeps a profile before the first scan only: between the scans of a real progressive file it goes, as every APPn there (B2)", () => {
		const progressive = Buffer.from(REAL_PROGRESSIVE_JPEG.clean, "base64"); // libjpeg-turbo's file, 10 scans
		const head = headSegments(progressive);
		const behindJfif = head[1].at;
		const sos = head.find((s) => s.marker === 0xda)!;
		let scanEnd = sos.at + 2 + sos.segment.length; // the first scan's data, to the marker that ends it
		while (scanEnd + 1 < progressive.length && (progressive[scanEnd] !== 0xff || progressive[scanEnd + 1] === 0x00 || (progressive[scanEnd + 1] >= 0xd0 && progressive[scanEnd + 1] <= 0xd7))) scanEnd++;
		const parts = iccSegments(profile, 2);
		const upload = Buffer.concat([progressive.subarray(0, behindJfif), ...parts, progressive.subarray(behindJfif, scanEnd), ...parts, progressive.subarray(scanEnd)]);

		const stored = cleanJpeg(upload)?.bytes;

		expect(hex(stored)).toBe(hex(Buffer.concat([progressive.subarray(0, behindJfif), ...parts, progressive.subarray(behindJfif)])));
		expect(profileIn(stored!).equals(profile)).toBe(true);
	});

	it("stores no APPn but a JFIF header and ICC parts, whatever the upload looks like, and the profile comes through (2,000 seeded mutations)", () => {
		const parts = iccSegments(profile, 2);
		const seeds = [
			Buffer.from(REAL_ICC_JPEG.upload, "base64"),
			withProfileAs(parts[0], jpegSegment(0xe2, "FPXR\0\0\x01FLASHPIX-THUMBNAIL"), parts[1], jpegSegment(0xe1, "Exif\0\0GPS-LATITUDE-51.5072")),
		];
		// The bytes the walker decides on, and the ones the identifier is made of.
		const hot = [0xff, 0x00, 0xe0, 0xe1, 0xe2, 0xd8, 0xd9, 0xda, 0x49, 0x43, 0x5f, 0x50, 0x52, 0x4f, 0x46, 0x4c, 0x45, 0x01, 0x02];
		const next = seeded(20261122);
		let accepted = 0;
		let withProfile = 0;
		for (let round = 0; round < 2000; round++) {
			const upload = Buffer.from(seeds[round % seeds.length]);
			// Half of the hits land in the first 120 bytes: the JFIF header and the head of the next segments.
			for (let k = 1 + next(3); k > 0; k--) upload[next(next(2) === 0 ? 120 : upload.length)] = next(4) === 0 ? next(256) : hot[next(hot.length)];
			const sent = next(4) === 0 ? upload.subarray(0, next(upload.length)) : upload;
			try {
				preparePhoto("image/jpeg", sent.toString("base64"));
			} catch (error) {
				expect(error).toBeInstanceOf(LeagueError);
			}
			const result = cleanJpeg(sent);
			if (!result) continue;
			accepted++;
			expect(result.bytes.length).toBeLessThanOrEqual(sent.length);
			expect(hex(cleanJpeg(result.bytes)?.bytes)).toBe(hex(result.bytes));
			for (const s of headSegments(result.bytes)) {
				if (s.marker === 0xe0) expect(s.segment.length === 16 && s.segment.toString("latin1", 2, 7) === "JFIF\0").toBe(true);
				else if (s.marker >= 0xe1 && s.marker <= 0xef) expect(isIcc(s)).toBe(true);
			}
			if (profileIn(result.bytes).equals(profile)) withProfile++;
		}
		expect(accepted).toBeGreaterThan(1200);
		expect(withProfile).toBeGreaterThan(600);
	});
});

// PNG keeps the chunks that draw the picture and needs a picture (the lead's ruling B7, finish brief 3b,
// 2026-11-21; the PNG twin of B4 and B5): the critical chunks (IHDR, PLTE, IDAT, IEND) and the ancillary
// ones that change how the picture is drawn (tRNS, gAMA, cHRM, sRGB, iCCP, sBIT, bKGD, pHYs, and PNG's
// third edition's cICP, mDCV, cLLI) stay; every other chunk goes, private ones included; a PNG with no
// IDAT chunk is refused.
describe("PNG: the chunks that draw the picture, and a picture to draw (B7)", () => {
	const hex = (bytes: Buffer | undefined): string | undefined => bytes?.toString("hex");
	const KEPT = ["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "iCCP", "sBIT", "bKGD", "pHYs", "cICP", "mDCV", "cLLI"];
	/** What the kit plants in REAL_PNG.upload. */
	const PLANTED = ["Lagos-IN-TEXT", "XMP-IN-ITXT", "SPLT-PALETTE-NAME", "PRIVATE-BEFORE-IDAT", "CONTENT-CREDENTIALS-AFTER-IDAT", "PHONE-MAKE-IN-EXIF"];
	const found = (bytes: Buffer): string[] => PLANTED.filter((s) => bytes.includes(Buffer.from(s, "latin1")));
	/** The chunks of a PNG up to IEND: each one's type, offset and bytes (length, type, data, CRC). */
	const chunksOf = (bytes: Buffer): Array<{ type: string; at: number; bytes: Buffer }> => {
		const chunks: Array<{ type: string; at: number; bytes: Buffer }> = [];
		for (let at = 8; at + 12 <= bytes.length; ) {
			const end = at + 12 + bytes.readUInt32BE(at);
			const type = bytes.toString("latin1", at + 4, at + 8);
			chunks.push({ type, at, bytes: bytes.subarray(at, end) });
			if (type === "IEND") break;
			at = end;
		}
		return chunks;
	};
	const types = (bytes: Buffer): string[] => chunksOf(bytes).map((c) => c.type);
	const real = Buffer.from(REAL_PNG.clean, "base64");
	/** A 300 x 200 RGB header. */
	const ihdr = ((): Buffer => {
		const data = Buffer.alloc(13);
		data.writeUInt32BE(300, 0);
		data.writeUInt32BE(200, 4);
		data[8] = 8; // bit depth
		data[9] = 2; // RGB
		return pngChunk("IHDR", data);
	})();

	it("stores a real encoder's PNG as it wrote the picture: text, XMP, EXIF, time, a suggested palette, a histogram and private chunks go", () => {
		const upload = Buffer.from(REAL_PNG.upload, "base64");
		expect(found(upload)).toEqual(PLANTED);
		expect(types(upload)).toEqual(["IHDR", "iCCP", "gAMA", "cHRM", "sBIT", "tIME", "tEXt", "zTXt", "iTXt", "sPLT", "prVt", "PLTE", "tRNS", "pHYs", "bKGD", "hIST", "eXIf", "IDAT", "caBX", "IEND"]);

		const photo = preparePhoto("image/png", REAL_PNG.upload);

		expect(photo).toMatchObject({ contentType: "image/png", width: REAL_PNG.width, height: REAL_PNG.height });
		expect(photo.bytes.toString("base64")).toBe(REAL_PNG.clean);
		expect(types(photo.bytes)).toEqual(["IHDR", "iCCP", "gAMA", "cHRM", "sBIT", "PLTE", "tRNS", "pHYs", "bKGD", "IDAT", "IEND"]);
		expect(found(photo.bytes)).toEqual([]);
		expect(hex(cleanPng(photo.bytes)?.bytes)).toBe(hex(photo.bytes)); // already clean
	});

	it("keeps the four critical chunks and the ones that change how the picture is drawn, in order, and drops every other chunk, private ones included", () => {
		// cICP, mDCV and cLLI are kept (lead, 2026-11-21: they change how the picture is drawn); their test follows this one.
		const others = ["eXIf", "tEXt", "zTXt", "iTXt", "tIME", "hIST", "sPLT", "oFFs", "pCAL", "sCAL", "sTER", "dSIG", "acTL", "fcTL", "fdAT", "vpAg", "gIFg", "orNT",
			"iDOT", "prVt", "caBX", "idat", "IDAt", "iccp", "srgb", "iend"].map((type) => pngChunk(type, `${type}-DATA`));
		// The real file's own chunks with every other kind between them, before its IDAT and after it.
		const own = chunksOf(real).map((c) => c.bytes);
		const upload = pngOf(own[0], ...others.slice(0, 12), ...own.slice(1, -2), ...others.slice(12, 20), own[own.length - 2], ...others.slice(20), own[own.length - 1]);
		expect(hex(cleanPng(upload)?.bytes)).toBe(hex(real));
		// sRGB (the real file has a profile instead) and a picture in three IDAT chunks.
		const srgb = pngChunk("sRGB", Buffer.from([0]));
		const gama = pngChunk("gAMA", Buffer.from([0x00, 0x00, 0xb1, 0x8f]));
		const idat = [pngChunk("IDAT", Buffer.from([0x78, 0x9c, 0x01])), pngChunk("IDAT", Buffer.from([0x02, 0x03])), pngChunk("IDAT", Buffer.from([0x04]))];
		const iend = pngChunk("IEND");
		const synthetic = pngOf(ihdr, ...others.slice(0, 3), srgb, gama, others[19], idat[0], others[3], idat[1], idat[2], ...others.slice(20), iend);
		expect(hex(cleanPng(synthetic)?.bytes)).toBe(hex(pngOf(ihdr, srgb, gama, ...idat, iend)));
		expect(cleanPng(synthetic)).toMatchObject({ width: 300, height: 200 });
	});

	it("keeps PNG's third-edition colour space and HDR levels (cICP, mDCV, cLLI), in order: without them an HDR picture is drawn as sRGB", () => {
		// cICP: BT.2020 primaries, PQ transfer, RGB (matrix 0), full range. mDCV: the mastering display's
		// primaries, white point and luminance range. cLLI: the content's maximum and frame-average light levels.
		const cicp = pngChunk("cICP", Buffer.from([9, 16, 0, 1]));
		const mdcvData = Buffer.alloc(24);
		[35400, 14600, 8500, 39850, 6550, 2300, 15635, 16450].forEach((v, k) => mdcvData.writeUInt16BE(v, k * 2));
		mdcvData.writeUInt32BE(10000000, 16);
		mdcvData.writeUInt32BE(1, 20);
		const mdcv = pngChunk("mDCV", mdcvData);
		const clliData = Buffer.alloc(8);
		clliData.writeUInt32BE(10000000, 0);
		clliData.writeUInt32BE(4000000, 4);
		const clli = pngChunk("cLLI", clliData);
		const idat = pngChunk("IDAT", Buffer.from([0x78, 0x9c, 0x01]));
		const iend = pngChunk("IEND");
		const upload = pngOf(ihdr, pngChunk("tEXt", "Location\0Lagos"), cicp, mdcv, pngChunk("prVt", "PRIVATE"), clli, idat, pngChunk("eXIf", "PHONE-MAKE"), iend);
		const clean = pngOf(ihdr, cicp, mdcv, clli, idat, iend);
		expect(hex(cleanPng(upload)?.bytes)).toBe(hex(clean));
		const photo = preparePhoto("image/png", upload.toString("base64"));
		expect(types(photo.bytes)).toEqual(["IHDR", "cICP", "mDCV", "cLLI", "IDAT", "IEND"]);
		expect(hex(photo.bytes)).toBe(hex(clean));
	});

	it("refuses a PNG with no IDAT chunk (400 invalid_photo, reason decode): a header has a size and no picture", () => {
		const iend = pngChunk("IEND");
		const noPicture = [
			pngOf(ihdr, iend),
			pngOf(ihdr, pngChunk("tEXt", "Location\0Lagos"), iend),
			pngOf(ihdr, pngChunk("idat", Buffer.from([0x78, 0x9c, 0x01])), iend), // not IDAT: the case of a chunk's letters is part of its name
			pngOf(ihdr, pngChunk("acTL", Buffer.alloc(8)), pngChunk("fcTL", Buffer.alloc(26)), pngChunk("fdAT", Buffer.alloc(8)), iend), // animation frames and no image
			pngOf(...chunksOf(real).filter((c) => c.type !== "IDAT").map((c) => c.bytes)), // a real encoder's file less its IDAT
		];
		for (const upload of noPicture) {
			expect(cleanPng(upload)).toBeNull();
			const error = refusal(() => preparePhoto("image/png", upload.toString("base64")));
			expect(error.status).toBe(400);
			expect(error.body()).toMatchObject({ code: "invalid_photo", reason: "decode" });
		}
		// With its IDAT, the same real file is a photo.
		expect(preparePhoto("image/png", REAL_PNG.clean)).toMatchObject({ width: REAL_PNG.width, height: REAL_PNG.height });
	});

	it("never throws on a corrupted PNG, and what it stores has an IDAT and only the chunks it keeps (2,000 seeded mutations)", () => {
		const seeds = [Buffer.from(REAL_PNG.upload, "base64"), pngOf(...chunksOf(real).map((c) => c.bytes).slice(0, -1), pngChunk("tEXt", "Location\0Lagos"), pngChunk("IEND"))];
		/** Where each seed's chunk lengths and types stand: half of the hits land there. */
		const spots = seeds.map((seed) => chunksOf(seed).flatMap((c) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => c.at + k)));
		// The bytes chunk names are made of, in both cases, and the ones a length is likely to hold.
		const hot = [0x00, 0xff, 0x49, 0x44, 0x41, 0x54, 0x45, 0x4e, 0x48, 0x52, 0x69, 0x64, 0x61, 0x74, 0x50, 0x4c, 0x70, 0x01];
		const next = seeded(20261123);
		let accepted = 0;
		for (let round = 0; round < 2000; round++) {
			const seed = round % seeds.length;
			const upload = Buffer.from(seeds[seed]);
			for (let k = 1 + next(3); k > 0; k--) {
				const at = next(2) === 0 ? spots[seed][next(spots[seed].length)] : next(upload.length);
				upload[at] = next(4) === 0 ? next(256) : hot[next(hot.length)];
			}
			const sent = next(4) === 0 ? upload.subarray(0, next(upload.length)) : upload;
			try {
				preparePhoto("image/png", sent.toString("base64"));
			} catch (error) {
				expect(error).toBeInstanceOf(LeagueError);
			}
			const result = cleanPng(sent);
			if (!result) continue;
			accepted++;
			expect(result.bytes.length).toBeLessThanOrEqual(sent.length);
			expect(hex(cleanPng(result.bytes)?.bytes)).toBe(hex(result.bytes));
			const kept = types(result.bytes);
			expect(kept.filter((t) => !KEPT.includes(t))).toEqual([]);
			expect(kept).toContain("IDAT");
		}
		expect(accepted).toBeGreaterThan(500);
	});
});
