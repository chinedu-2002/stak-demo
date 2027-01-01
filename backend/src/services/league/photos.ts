// Profile photo checks for PUT /api/league/me/photo (design.md 7 and 9.7): base64
// JPEG or PNG, at most 300,000 bytes decoded and 1024 px a side, read from the JPEG
// SOF / PNG IHDR header. A small marker walker (no image library) keeps the picture and
// what changes how it is drawn, and drops the rest: a player's photo is public.
// JPEG, before the first scan: the JFIF header stays without the thumbnail that followed
// it (a thumbnail can show the picture as it was before a crop), and so does the ICC
// colour profile (APP2 "ICC_PROFILE", every part); every other APP0 (a JFXX thumbnail
// too), every other APP1-APP15 (EXIF, GPS, XMP, IPTC, MPF, Adobe) and COM go. The walk
// goes on through every scan to the end-of-image marker: an APPn or COM segment between
// the scans of a progressive file is dropped too, and nothing after the end of the image
// (a second picture, a video, a camera's trailer) is kept. A JPEG with no scan has a size
// and no picture: it is refused.
// PNG: the critical chunks and the ones that change how the picture is drawn stay, every
// other chunk goes (text, eXIf, tIME, private chunks, ...), nothing after IEND is kept,
// and a PNG with no IDAT chunk is refused.
import { LeagueError, invalidRequest } from "./errors.js";

export const PHOTO_MAX_BYTES = 300_000;
export const PHOTO_MAX_SIDE = 1024;

export type PhotoType = "image/jpeg" | "image/png";

export interface CleanPhoto {
	bytes: Buffer;
	contentType: PhotoType;
	width: number;
	height: number;
}

interface Parsed {
	bytes: Buffer;
	width: number;
	height: number;
}

const BASE64_RE = /^[A-Za-z0-9+/_-]+={0,2}$/;

function invalidPhoto(reason: "type" | "decode" | "dimensions", message: string): LeagueError {
	return new LeagueError(400, "invalid_photo", message, { reason });
}

function tooLarge(): LeagueError {
	return new LeagueError(413, "photo_too_large", `Photos are at most ${PHOTO_MAX_BYTES} bytes`, { maxBytes: PHOTO_MAX_BYTES });
}

export function preparePhoto(contentType: unknown, data: unknown): CleanPhoto {
	if (contentType !== "image/jpeg" && contentType !== "image/png") {
		throw invalidPhoto("type", "contentType must be image/jpeg or image/png");
	}
	if (typeof data !== "string") throw invalidRequest("data", "data must be a base64 string");
	const b64 = data.replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
	if (b64.length > Math.ceil(PHOTO_MAX_BYTES / 3) * 4 + 4) throw tooLarge();
	if (!b64 || !BASE64_RE.test(b64)) throw invalidPhoto("decode", "data is not base64");
	const raw = Buffer.from(b64, "base64");
	if (raw.length === 0) throw invalidPhoto("decode", "data is empty");
	if (raw.length > PHOTO_MAX_BYTES) throw tooLarge();
	const parsed = contentType === "image/jpeg" ? cleanJpeg(raw) : cleanPng(raw);
	if (!parsed) throw invalidPhoto("decode", `data is not a readable ${contentType}`);
	if (parsed.width < 1 || parsed.height < 1 || parsed.width > PHOTO_MAX_SIDE || parsed.height > PHOTO_MAX_SIDE) {
		throw invalidPhoto("dimensions", `Photos are at most ${PHOTO_MAX_SIDE} px a side`);
	}
	return { bytes: parsed.bytes, contentType, width: parsed.width, height: parsed.height };
}

// SOF0-SOF15 carry the frame size; C4 (DHT), C8 (JPG) and CC (DAC) share the range but do not.
const isSof = (m: number): boolean => m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;
const isStripped = (m: number): boolean => (m >= 0xe1 && m <= 0xef) || m === 0xfe;
// Past the first scan no decoder needs an application segment: every APPn goes there, APP0 too.
const isAppOrCom = (m: number): boolean => (m >= 0xe0 && m <= 0xef) || m === 0xfe;
// What an FF inside scan data may be followed by: 00 (a stuffed FF), RST0-RST7, or TEM, which has no length either.
const isScanData = (m: number): boolean => m === 0x00 || (m >= 0xd0 && m <= 0xd7) || m === 0x01;
const JPEG_EOI = Buffer.from([0xff, 0xd9]);
const APP0 = 0xe0;
const APP2 = 0xe2;
const JFIF_ID = Buffer.from("JFIF\0", "latin1");
const ICC_ID = Buffer.from("ICC_PROFILE\0", "latin1");
// A JFIF APP0 with no thumbnail, from its length field on: the length (2 bytes), "JFIF\0", the
// version (2), the units (1), the two densities (2 + 2) and the thumbnail's width and height (1 + 1).
const JFIF_HEADER_BYTES = 16;

/**
 * An APP0 segment before the first scan, from its length field on, as it is stored; null when
 * none of it is. Only a JFIF header is stored (lead's rulings B4, 2026-11-16, and B6,
 * 2026-11-21; a player's photo is public):
 *   - JFIF keeps its header and loses what follows it, a thumbnail of 3 bytes a pixel that can
 *     show the picture as it was before a crop: the header is stored with a thumbnail size of
 *     0 by 0 and the length of a header alone;
 *   - every other APP0 is dropped whole: JFXX (the JFIF extension, only ever a thumbnail), CIFF,
 *     AVI1, a JFIF segment too short to be a header, anything else.
 * The upload's own bytes are never written to: a header that changes is a copy.
 */
function cleanApp0(segment: Buffer): Buffer | null {
	if (!segment.subarray(2, 7).equals(JFIF_ID) || segment.length < JFIF_HEADER_BYTES) return null;
	if (segment.length === JFIF_HEADER_BYTES && segment[14] === 0 && segment[15] === 0) return segment; // no thumbnail: as it is
	const header = Buffer.from(segment.subarray(0, JFIF_HEADER_BYTES));
	header.writeUInt16BE(JFIF_HEADER_BYTES, 0);
	header[14] = 0; // Xthumbnail
	header[15] = 0; // Ythumbnail
	return header;
}

/**
 * Whether an APP2 segment (from its length field on) is a part of an ICC colour profile: it
 * starts with "ICC_PROFILE\0" (then its part number and the number of parts). Kept before the
 * first scan, every part where it stands (lead's ruling B8, 2026-11-21): without its profile a
 * wide-colour photo (Display P3 from an iPhone) is shown duller than it was taken.
 */
function isIccProfile(segment: Buffer): boolean {
	return segment.subarray(2, 2 + ICC_ID.length).equals(ICC_ID);
}

/**
 * The scans, from the first scan's data at `start` to the end of the image. Scan data is
 * copied as it is, and so is every segment between two scans (the next scan's tables and
 * header) except APPn and COM. A segment is passed over by its length, never searched: a
 * table's bytes can look like markers. The walk stops at the end-of-image marker, so nothing
 * after it is copied. A file that stops before that marker keeps what it has, less a marker
 * or segment the cut went through. False when malformed: a segment length under 2, or a
 * second start-of-image marker.
 */
function copyScans(buf: Buffer, start: number, out: Buffer[]): boolean {
	let from = start; // the first byte not copied yet
	let at = start; // where the search for the next marker goes on
	for (;;) {
		const ff = buf.indexOf(0xff, at);
		if (ff < 0) {
			out.push(buf.subarray(from)); // the file stops inside scan data: kept to its end
			return true;
		}
		let code = ff + 1;
		while (code < buf.length && buf[code] === 0xff) code++; // fill bytes
		if (code < buf.length) {
			const marker = buf[code];
			if (isScanData(marker)) {
				at = code + 1;
				continue;
			}
			if (marker === 0xd9) {
				out.push(buf.subarray(from, ff), JPEG_EOI);
				return true;
			}
			if (marker === 0xd8) return false; // a second image starts inside this one
			if (code + 3 <= buf.length) {
				const len = buf.readUInt16BE(code + 1); // counts its own two bytes
				if (len < 2) return false;
				const end = code + 1 + len;
				if (end <= buf.length) {
					if (isAppOrCom(marker)) {
						out.push(buf.subarray(from, ff));
						from = end;
					}
					at = end;
					continue;
				}
			}
		}
		// The file stops inside this marker or its segment: neither is copied.
		out.push(buf.subarray(from, ff));
		return true;
	}
}

/**
 * Walks the JPEG markers to the end of the image and takes bytes out: before the first scan,
 * every APP0 but a JFIF header, and the thumbnail behind that header (cleanApp0), every
 * APP1-APP15 but the parts of an ICC profile (isIccProfile), and COM; every APPn and COM between
 * scans; and everything after the end-of-image marker. Nothing is added, and the one thing
 * rewritten is a JFIF header that carried a thumbnail (its length and its thumbnail size).
 * Null when malformed, and when there is no scan: a frame header alone gives a size and no
 * picture (lead's ruling B5, 2026-11-16).
 */
export function cleanJpeg(buf: Buffer): Parsed | null {
	if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
	const out: Buffer[] = [Buffer.from([0xff, 0xd8])];
	let i = 2;
	let width = 0;
	let height = 0;
	let scan = false;
	while (i < buf.length) {
		if (buf[i] !== 0xff) return null;
		while (i < buf.length && buf[i] === 0xff) i++; // fill bytes
		if (i >= buf.length) return null;
		const marker = buf[i++];
		if (marker === 0xd9) {
			out.push(Buffer.from([0xff, 0xd9]));
			break;
		}
		if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
			out.push(Buffer.from([0xff, marker]));
			continue;
		}
		if (i + 2 > buf.length) return null;
		const len = buf.readUInt16BE(i);
		if (len < 2 || i + len > buf.length) return null;
		if (isSof(marker)) {
			if (len < 7) return null;
			height = buf.readUInt16BE(i + 3);
			width = buf.readUInt16BE(i + 5);
		}
		if (marker === APP0) {
			const kept = cleanApp0(buf.subarray(i, i + len));
			if (kept) out.push(Buffer.from([0xff, marker]), kept);
		} else if (!isStripped(marker) || (marker === APP2 && isIccProfile(buf.subarray(i, i + len)))) {
			out.push(Buffer.from([0xff, marker]), buf.subarray(i, i + len));
		}
		i += len;
		if (marker === 0xda) {
			// Start of scan: from here the walk follows the scans to the end of the image.
			if (!copyScans(buf, i, out)) return null;
			scan = true;
			break;
		}
	}
	if (!width || !height || !scan) return null;
	return { bytes: Buffer.concat(out), width, height };
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// The chunks a PNG is stored with (lead's ruling B7, 2026-11-21): the critical ones, and the
// ancillary ones that change how the picture is drawn, PNG's third edition's colour space and HDR
// levels (cICP, mDCV, cLLI) among them. Every other chunk goes: text, eXIf, tIME, hIST, sPLT,
// private chunks and any other. A chunk's name is case-sensitive.
const PNG_KEPT = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "iCCP", "sBIT", "bKGD", "pHYs", "cICP", "mDCV", "cLLI"]);

/**
 * Reads IHDR and copies the chunks in PNG_KEPT, in order, up to IEND: nothing after it. Null
 * when malformed, and when there is no IDAT chunk: a header alone gives a size and no picture
 * (lead's ruling B7, 2026-11-21, the twin of B5).
 */
export function cleanPng(buf: Buffer): Parsed | null {
	if (buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) return null;
	if (buf.toString("latin1", 12, 16) !== "IHDR") return null;
	const width = buf.readUInt32BE(16);
	const height = buf.readUInt32BE(20);
	const out: Buffer[] = [PNG_SIGNATURE];
	let picture = false;
	let i = 8;
	while (i + 12 <= buf.length) {
		const len = buf.readUInt32BE(i);
		const type = buf.toString("latin1", i + 4, i + 8);
		const end = i + 12 + len;
		if (end > buf.length) return null;
		if (PNG_KEPT.has(type)) out.push(buf.subarray(i, end));
		if (type === "IDAT") picture = true;
		i = end;
		if (type === "IEND") return picture ? { bytes: Buffer.concat(out), width, height } : null;
	}
	return null;
}
