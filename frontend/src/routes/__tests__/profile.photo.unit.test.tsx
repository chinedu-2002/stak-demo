/**
 * The Profile avatar and the league photo picker (finish brief 4, W3; owner 2026-11-21): the avatar shows the board's
 * photo, then the Google photo, then the initial; Change photo uploads a square JPEG made in this browser (the canvas
 * step is mocked here: jsdom draws nothing) and Remove photo clears a photo uploaded to the league. The API is mocked.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentType } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const OWN = "https://api.example.com/api/league/photos/ph_q7Rk2V9sXbA1mN4cT8yD";
const NEW = "https://api.example.com/api/league/photos/ph_N3wPh0toAAAAAAAAAAAA";
const GOOGLE = "https://lh3.googleusercontent.com/a/emeka";

const mocks = vi.hoisted(() => ({
	user: null as null | Record<string, unknown>,
	api: {
		getLeagueMe: vi.fn(),
		getLeagueLeaderboard: vi.fn(),
		uploadLeaguePhoto: vi.fn(),
		clearLeaguePhoto: vi.fn(),
	},
	upload: vi.fn(),
	reload: vi.fn(async () => undefined),
	toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@tanstack/react-router", () => ({
	createFileRoute: () => (opts: unknown) => opts,
	useNavigate: () => vi.fn(),
}));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ user: mocks.user, loading: false, logout: vi.fn() }) }));
vi.mock("@/context/AccountContext", () => ({ useAccount: () => ({ account: { stakBrandIds: [] }, updatePreferences: vi.fn() }) }));
vi.mock("@/hooks/useBrandsList", () => ({ useBrandsList: () => ({ data: [] }) }));
vi.mock("@/components/ThemeProvider", () => ({ useTheme: () => ({ resolvedTheme: "dark", setTheme: vi.fn() }) }));
vi.mock("@/lib/api", () => mocks.api);
vi.mock("@/lib/firebase", () => ({ auth: { currentUser: { reload: mocks.reload } } }));
vi.mock("@/lib/leaguePhoto", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/leaguePhoto")>()),
	leaguePhotoUpload: mocks.upload,
}));
vi.mock("sonner", () => ({ toast: mocks.toast }));

function meWithPhoto(photoURL: string | null) {
	return {
		joined: true,
		player: { id: "p_me", displayName: "Emeka O.", initial: "E", photoURL },
		account: {},
		positions: [],
		realized: [],
		asOf: "2026-11-21T15:00:00.000Z",
		market: { session: "regular", tradable: true, nextOpen: null },
	};
}

let client: QueryClient;

async function renderProfile() {
	const mod = (await import("../profile")) as unknown as { Route: { component: ComponentType } };
	const Page = mod.Route.component;
	client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	return render(
		<QueryClientProvider client={client}>
			<Page />
		</QueryClientProvider>,
	);
}

const avatar = () => screen.queryByRole("img", { name: "Profile" }) as HTMLImageElement | null;
const photoInput = () => screen.getByTestId("profile-photo-input") as HTMLInputElement;

beforeEach(() => {
	vi.clearAllMocks();
	mocks.user = {
		uid: "uid-me",
		displayName: "Emeka Okafor",
		email: "emeka@example.com",
		photoURL: OWN,
		providerData: [{ providerId: "google.com", photoURL: GOOGLE }],
	};
	mocks.api.getLeagueMe.mockResolvedValue(meWithPhoto(OWN));
});

afterEach(() => {
	cleanup();
	client?.clear();
});

describe("the Profile avatar's photo", () => {
	it("shows the leaderboard's photo, with Remove photo for a photo uploaded to the league", async () => {
		await renderProfile();
		await waitFor(() => expect(avatar()?.getAttribute("src")).toBe(OWN));
		expect(screen.getByRole("button", { name: "Change photo" })).toBeInTheDocument();
		expect(await screen.findByRole("button", { name: "Remove photo" })).toBeInTheDocument();
	});

	it("falls back to the Google photo, then the initial, when a photo does not load", async () => {
		await renderProfile();
		await waitFor(() => expect(avatar()?.getAttribute("src")).toBe(OWN));
		fireEvent.error(avatar()!);
		expect(avatar()?.getAttribute("src")).toBe(GOOGLE);
		fireEvent.error(avatar()!);
		expect(avatar()).toBeNull();
		expect(screen.getByText("E")).toBeInTheDocument();
	});

	it("has no Remove photo for a Google account's own photo", async () => {
		mocks.api.getLeagueMe.mockResolvedValue(meWithPhoto(GOOGLE));
		await renderProfile();
		await waitFor(() => expect(mocks.api.getLeagueMe).toHaveBeenCalled());
		await waitFor(() => expect(avatar()?.getAttribute("src")).toBe(GOOGLE));
		expect(screen.queryByRole("button", { name: "Remove photo" })).toBeNull();
	});

	it("shows the account's photo until the league answers", async () => {
		mocks.user = { ...mocks.user, photoURL: GOOGLE };
		mocks.api.getLeagueMe.mockReturnValue(new Promise(() => {}));
		await renderProfile();
		expect(avatar()?.getAttribute("src")).toBe(GOOGLE);
	});
});

describe("Change photo and Remove photo", () => {
	it("uploads the square JPEG made from the picked file and shows the new photo", async () => {
		mocks.api.getLeagueMe.mockResolvedValue(meWithPhoto(null));
		mocks.user = { ...mocks.user, photoURL: null, providerData: [{ providerId: "password", photoURL: null }] };
		mocks.upload.mockResolvedValue({ contentType: "image/jpeg", data: "/9j/2w==" });
		mocks.api.uploadLeaguePhoto.mockResolvedValue({ photoURL: NEW });
		await renderProfile();
		await waitFor(() => expect(mocks.api.getLeagueMe).toHaveBeenCalled());
		expect(avatar()).toBeNull();
		expect(screen.queryByRole("button", { name: "Remove photo" })).toBeNull();

		const file = new File([new Uint8Array([1, 2, 3])], "me.heic", { type: "image/heic" });
		await act(async () => {
			fireEvent.change(photoInput(), { target: { files: [file] } });
		});
		expect(mocks.upload).toHaveBeenCalledWith(file);
		expect(mocks.api.uploadLeaguePhoto).toHaveBeenCalledWith({ contentType: "image/jpeg", data: "/9j/2w==" });
		await waitFor(() => expect(avatar()?.getAttribute("src")).toBe(NEW));
		expect(screen.getByRole("button", { name: "Remove photo" })).toBeInTheDocument();
		// the league's own answer for this player carries the new photo too
		expect(client.getQueryData<{ player: { photoURL: string } }>(["league", "me", "uid-me"])?.player.photoURL).toBe(NEW);
		expect(mocks.reload).toHaveBeenCalled();
	});

	it("removes a league photo: the avatar falls back to the Google photo", async () => {
		mocks.api.clearLeaguePhoto.mockResolvedValue({ photoURL: null });
		await renderProfile();
		fireEvent.click(await screen.findByRole("button", { name: "Remove photo" }));
		await waitFor(() => expect(mocks.api.clearLeaguePhoto).toHaveBeenCalledTimes(1));
		await waitFor(() => expect(avatar()?.getAttribute("src")).toBe(GOOGLE));
		expect(screen.queryByRole("button", { name: "Remove photo" })).toBeNull();
	});

	it("says why under the avatar when the change fails, and keeps the photo", async () => {
		mocks.upload.mockResolvedValue({ contentType: "image/jpeg", data: "/9j/" });
		mocks.api.uploadLeaguePhoto.mockRejectedValue({ status: 429, code: "photo_limit" });
		await renderProfile();
		await waitFor(() => expect(avatar()?.getAttribute("src")).toBe(OWN));
		await act(async () => {
			fireEvent.change(photoInput(), { target: { files: [new File([new Uint8Array([1])], "me.jpg", { type: "image/jpeg" })] } });
		});
		expect(await screen.findByRole("alert")).toHaveTextContent("Too many photo changes. Try again later.");
		expect(avatar()?.getAttribute("src")).toBe(OWN);
	});
});
