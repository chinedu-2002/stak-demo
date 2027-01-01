/**
 * The league photo picked on the website's Profile (finish brief 4, W3; owner 2026-11-21, answer 9). As the apps do
 * (design 7), the picture is re-encoded in this browser before it leaves: drawn centre-cropped to a square on a canvas
 * of at most 512 px, then encoded as JPEG at quality 0.85. A canvas carries no metadata, so the upload has no EXIF (no
 * GPS, no camera note, no thumbnail of the uncropped picture). Browsers draw a photo upright from its EXIF orientation
 * (CSS image-orientation: from-image, the default in every current engine), so the square is upright too.
 */

export const PHOTO_SIDE_MAX = 512;
export const PHOTO_QUALITY = 0.85;
/** A second, smaller encode when the first is over the server's limit (design 9.12: "re-encode smaller and retry once"). */
export const PHOTO_QUALITY_SMALLER = 0.6;
/** The server's limit (backend services/league/photos.ts PHOTO_MAX_BYTES, design 9.7): 300,000 bytes decoded. */
export const PHOTO_MAX_BYTES = 300_000;

/** Where the square is taken from a width x height picture (its centre), and the side it is drawn at: at most `max`. */
export function centreSquare(width: number, height: number, max = PHOTO_SIDE_MAX): { sx: number; sy: number; side: number; out: number } {
	const side = Math.max(1, Math.min(width, height));
	return {
		sx: Math.max(0, Math.floor((width - side) / 2)),
		sy: Math.max(0, Math.floor((height - side) / 2)),
		side,
		out: Math.max(1, Math.min(max, Math.round(side))),
	};
}

const OWN_PHOTO_PATH = /\/api\/league\/photos\/ph_[A-Za-z0-9]{20}\/?$/;

/**
 * A photo uploaded to the league (GET /api/league/photos/ph_...; backend services/league/names.ts isOwnPhotoUrl): the
 * one Remove photo clears. A Google account's own photo is not one.
 */
export function isLeaguePhoto(url: string | null | undefined): boolean {
	if (!url) return false;
	try {
		return OWN_PHOTO_PATH.test(new URL(url).pathname);
	} catch {
		return false;
	}
}

/** A Blob's bytes as base64 without a data: prefix (the upload's `data`). */
export function base64Of(blob: Blob): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => {
			const url = String(reader.result ?? "");
			resolve(url.slice(url.indexOf(",") + 1));
		};
		reader.onerror = () => reject(reader.error ?? new Error("The photo could not be read"));
		reader.readAsDataURL(blob);
	});
}

/** The picture could not be used: the browser cannot decode it, or even the smaller encode is over the limit. */
export class UnusablePhoto extends Error {
	constructor(message = "This picture cannot be used") {
		super(message);
		this.name = "UnusablePhoto";
	}
}

/** Draws `file` centre-cropped to a square of at most 512 px and encodes it as JPEG at `quality`. */
export async function squareJpeg(file: Blob, quality = PHOTO_QUALITY): Promise<Blob> {
	const url = URL.createObjectURL(file);
	try {
		const img = new Image();
		img.decoding = "async";
		img.src = url;
		try {
			await img.decode();
		} catch {
			throw new UnusablePhoto();
		}
		// a picture with no size of its own (an SVG without a width and a height) has no square to take: it would go up
		// as a single pixel
		if (!img.naturalWidth || !img.naturalHeight) throw new UnusablePhoto("The photo has no size");
		const { sx, sy, side, out } = centreSquare(img.naturalWidth, img.naturalHeight);
		const canvas = document.createElement("canvas");
		canvas.width = out;
		canvas.height = out;
		const ctx = canvas.getContext("2d");
		if (!ctx) throw new UnusablePhoto("No canvas to draw the photo on");
		// a transparent picture would turn black in a JPEG: it is laid on white
		ctx.fillStyle = "#ffffff";
		ctx.fillRect(0, 0, out, out);
		ctx.imageSmoothingQuality = "high";
		ctx.drawImage(img, sx, sy, side, side, 0, 0, out, out);
		const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
		if (!jpeg) throw new UnusablePhoto("The photo could not be encoded");
		return jpeg;
	} finally {
		URL.revokeObjectURL(url);
	}
}

/**
 * The PUT /api/league/me/photo body for a picked file (design 9.7): the square JPEG as base64, at most 300,000 bytes;
 * encoded once more, smaller, when the first encode is over that. `encode` is the canvas step (replaced in the tests).
 * Every step here runs in this browser, so any failure is the picture's (UnusablePhoto), never the network's.
 */
export async function leaguePhotoUpload(
	file: Blob,
	encode: (file: Blob, quality: number) => Promise<Blob> = squareJpeg,
): Promise<{ contentType: "image/jpeg"; data: string }> {
	try {
		let jpeg = await encode(file, PHOTO_QUALITY);
		if (jpeg.size > PHOTO_MAX_BYTES) jpeg = await encode(file, PHOTO_QUALITY_SMALLER);
		if (jpeg.size > PHOTO_MAX_BYTES) throw new UnusablePhoto("The photo is over the size limit");
		return { contentType: "image/jpeg", data: await base64Of(jpeg) };
	} catch (error) {
		// a canvas the browser will not export, a file it cannot read: "That picture can’t be used", not "Couldn’t reach STAK"
		throw error instanceof UnusablePhoto ? error : new UnusablePhoto();
	}
}

/** The apps' auth lines for no answer and for any other failure (android ui/live/FirebaseAuthErrors.kt NETWORK / OTHER). */
export const NETWORK_LINE = "Couldn’t reach STAK. Check your connection.";
export const OTHER_LINE = "Something went wrong. Try again.";
export const UNUSABLE_LINE = "That picture can’t be used. Try another one.";
export const PHOTO_LIMIT_LINE = "Too many photo changes. Try again later.";

/**
 * The line under the avatar when a photo change fails. The apps upload in the background and show none, so their
 * auth lines are reused where they fit (no answer, anything else); a picture the browser or the server cannot use
 * (400 invalid_photo, 413 photo_too_large) and the hourly cap (429 photo_limit) say so.
 */
export function photoErrorLine(error: unknown): string {
	if (error instanceof UnusablePhoto) return UNUSABLE_LINE;
	const e = (error ?? {}) as { status?: unknown; code?: unknown };
	if (typeof e.status !== "number") return NETWORK_LINE;
	if (e.code === "invalid_photo" || e.code === "photo_too_large" || e.status === 413) return UNUSABLE_LINE;
	if (e.code === "photo_limit") return PHOTO_LIMIT_LINE;
	return OTHER_LINE;
}
