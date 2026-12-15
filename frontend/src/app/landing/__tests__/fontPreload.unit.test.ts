/**
 * The landing's font preload (frontend/index.html, the inline script marked data-landing-fonts; the owner, 2026-12-15:
 * "yes add the font preload").
 *
 * The landing's first screen draws its text with three font files at every size (measured in Chrome at 390, 810, 1440
 * and 2560 px: Sora 300, Sora 400 and the headline's Squarish Sans CT SC). The CSS that names them belongs to the
 * landing's route chunk, so the browser used to learn of them only when that chunk had rendered: the text was laid out
 * in a fallback font, swapped, and the whole page laid out again as the hero's entrance started. The script asks for the
 * three files while the page itself is still arriving. Cold phone load at CPU x4, production build, four runs each: the
 * 0.1 s hitch at the start of the entrance is gone in every run and first paint comes about 0.1 s earlier
 * (.claude/tools/landing-2026-11/perf-1212/final). It runs only where the landing is the first page ("/" and
 * "/welcome") and not for a signed-in visitor, whom both routes send on to the app: every other route loads as before.
 *
 * These tests run the script itself, as index.html carries it, and hold its list to the files the CSS declares.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

/** the three files, in the order the script asks for them */
const FILES = ["/fonts/squarish-sans-ct-sc-kern.ttf", "/fonts/sora_light.ttf", "/fonts/sora_regular.ttf"];

let html = "";
let script = "";
let read: (path: string) => string = () => "";
let exists: (path: string) => boolean = () => false;

beforeAll(async () => {
	const fsModule = "node:fs";
	const fs = (await import(/* @vite-ignore */ fsModule)) as { readFileSync: (path: string, encoding: "utf8") => string; existsSync: (path: string) => boolean };
	/* vitest sets import.meta.dirname (this test's folder) when it runs a file; frontend/ is four folders up */
	const dir = (import.meta as { dirname?: string }).dirname;
	const root = dir ? `${dir}/../../../..` : ".";
	read = (path) => fs.readFileSync(`${root}/${path}`, "utf8");
	exists = (path) => fs.existsSync(`${root}/${path}`);
	html = read("index.html");
	script = /<script data-landing-fonts>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
});

/** runs index.html's script as the browser would on `path`, and returns the preloads it added */
function preloadsAt(path: string) {
	window.history.replaceState(null, "", path);
	new Function(script)();
	return Array.from(document.head.querySelectorAll<HTMLLinkElement>('link[rel="preload"]'));
}

afterEach(() => {
	/* first: one test makes storage unreadable */
	vi.restoreAllMocks();
	for (const link of Array.from(document.head.querySelectorAll('link[rel="preload"]'))) link.remove();
	window.localStorage.clear();
	window.history.replaceState(null, "", "/");
});

describe("index.html: the landing's font preload", () => {
	it("is an inline script in the head, ahead of every stylesheet (a pending stylesheet would hold it back)", () => {
		expect(script.trim()).not.toBe("");
		const at = html.indexOf("<script data-landing-fonts>");
		expect(at).toBeGreaterThan(html.indexOf("<head>"));
		expect(at).toBeLessThan(html.indexOf("</head>"));
		const firstSheet = html.search(/<link[^>]*rel="stylesheet"/);
		expect(firstSheet).toBeGreaterThan(-1);
		expect(at).toBeLessThan(firstSheet);
	});

	it.each(["/", "/welcome", "/welcome/"])("%s: asks for the first screen's three fonts, as fonts are fetched (anonymous CORS)", (path) => {
		const links = preloadsAt(path);
		expect(links.map((l) => l.getAttribute("href"))).toEqual(FILES);
		for (const link of links) {
			expect(link.getAttribute("as")).toBe("font");
			expect(link.getAttribute("type")).toBe("font/ttf");
			/* without it the browser would fetch each file twice: once for the preload, once for the @font-face rule */
			expect(link.getAttribute("crossorigin")).toBe("anonymous");
		}
	});

	it.each(["/home", "/login", "/signup", "/discover", "/welcome/more", "/stocks/NVDA"])("%s: asks for nothing (the app's routes load as before)", (path) => {
		expect(preloadsAt(path)).toEqual([]);
	});

	it.each(["/", "/welcome"])("%s, signed in: asks for nothing (both routes send a signed-in visitor on to the app)", (path) => {
		window.localStorage.setItem("firebase:authUser:some-api-key:[DEFAULT]", "{}");
		expect(preloadsAt(path)).toEqual([]);
	});

	it("other things kept in storage do not count as signed in", () => {
		window.localStorage.setItem("last-user-uid", "abc");
		window.localStorage.setItem("onboardingCompleted", "true");
		expect(preloadsAt("/welcome").map((l) => l.getAttribute("href"))).toEqual(FILES);
	});

	it("storage that cannot be read counts as not signed in", () => {
		vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
			throw new DOMException("denied", "SecurityError");
		});
		expect(preloadsAt("/welcome").map((l) => l.getAttribute("href"))).toEqual(FILES);
	});

	it("names only files that exist and that the page's own @font-face rules load, for the faces the first screen uses", () => {
		const css = `${read("src/styles.css")}\n${read("src/app/landing/landing.css")}`;
		const faces = Array.from(css.matchAll(/@font-face\s*\{([^}]*)\}/g)).map((m) => ({
			family: /font-family:\s*"([^"]+)"/.exec(m[1])?.[1],
			weight: /font-weight:\s*([^;]+);/.exec(m[1])?.[1].trim(),
			url: /src:\s*url\("([^"]+)"\)/.exec(m[1])?.[1],
		}));
		const faceOf = (url: string) => faces.filter((f) => f.url === url).map((f) => `${f.family} ${f.weight}`);
		expect(FILES.map((file) => exists(`public${file}`))).toEqual([true, true, true]);
		expect(FILES.map(faceOf)).toEqual([["Squarish Sans CT SC 400 800"], ["Sora 300"], ["Sora 400"]]);
	});
});
