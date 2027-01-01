import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { BottomNav } from "../BottomNav";

// Mock @tanstack/react-router
vi.mock("@tanstack/react-router", () => ({
	Link: ({ children, to, onClick, className, ...props }: any) => (
		<a href={to} onClick={onClick} className={className} data-testid={`nav-link-${to}`} {...props}>
			{children}
		</a>
	),
	useRouterState: vi.fn(() => ({
		location: { pathname: "/" },
	})),
}));

vi.mock("@/context/AccountContext", () => ({
	useAccount: () => ({ account: null }),
}));

import { useRouterState } from "@tanstack/react-router";

const mockedUseRouterState = vi.mocked(useRouterState);

describe("BottomNav", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mockedUseRouterState.mockReturnValue({
			location: { pathname: "/" },
		} as any);
	});

	it("renders all six nav items: Discover, My STAK, News, Playground, League, Profile", () => {
		render(<BottomNav />);
		expect(screen.getByText("Discover")).toBeInTheDocument();
		expect(screen.getByText("My STAK")).toBeInTheDocument();
		expect(screen.getByText("News")).toBeInTheDocument();
		expect(screen.getByText("Playground")).toBeInTheDocument();
		expect(screen.getByText("League")).toBeInTheDocument();
		expect(screen.getByText("Profile")).toBeInTheDocument();
	});

	it("puts League (/league) between Playground and Profile, in a six-column grid (owner, 2026-11-21)", () => {
		render(<BottomNav />);
		const links = screen.getAllByRole("link");
		expect(links.map((a) => a.getAttribute("href"))).toEqual(["/", "/my-stak", "/feed", "/playground", "/league", "/profile"]);
		expect(links[0].parentElement?.className).toContain("grid-cols-6");
	});

	it("shows League as active, with its tinted icon background, on /league and the League's own pages", () => {
		for (const pathname of ["/league", "/league/lineup"]) {
			mockedUseRouterState.mockReturnValue({ location: { pathname } } as any);
			const { unmount } = render(<BottomNav />);
			const league = screen.getByText("League").closest("a")!;
			expect(league.className).toContain("text-yellow-500");
			expect(league.getAttribute("aria-current")).toBe("page");
			expect(league.querySelector("div")?.className).toContain("bg-yellow-500/10");
			// only one tab is the current page
			expect(screen.getByText("Playground").closest("a")!.getAttribute("aria-current")).toBeNull();
			unmount();
		}
	});

	it("renders My STAK as a Link to /my-stak", () => {
		render(<BottomNav />);
		const stakLink = screen.getByText("My STAK").closest("a");
		expect(stakLink).toBeInTheDocument();
		expect(stakLink?.getAttribute("href")).toBe("/my-stak");
	});

	it("does NOT render a Search button in the nav", () => {
		render(<BottomNav />);
		expect(screen.queryByText("Search")).not.toBeInTheDocument();
	});

	it("shows Discover as active when on / path", () => {
		mockedUseRouterState.mockReturnValue({
			location: { pathname: "/" },
		} as any);
		render(<BottomNav />);
		const discoverLink = screen.getByText("Discover").closest("a")!;
		expect(discoverLink.className).toContain("text-cyan-500");
	});

	it("shows My STAK as active with a tinted icon background when on /my-stak path", () => {
		mockedUseRouterState.mockReturnValue({
			location: { pathname: "/my-stak" },
		} as any);
		render(<BottomNav />);
		const stakLink = screen.getByText("My STAK").closest("a")!;
		expect(stakLink.className).toContain("text-violet-500");
		const iconBg = stakLink.querySelector("div");
		expect(iconBg?.className).toContain("bg-violet-500/10");
	});

	it("calls onSearchClose when a nav item is clicked while search is active", () => {
		const onSearchClose = vi.fn();
		render(<BottomNav searchActive={true} onSearchClose={onSearchClose} />);
		fireEvent.click(screen.getByText("Discover").closest("a")!);
		expect(onSearchClose).toHaveBeenCalledTimes(1);
	});

	it("has z-[60] on the nav element to stay above search overlay", () => {
		render(<BottomNav />);
		const nav = screen.getByRole("navigation");
		expect(nav.className).toContain("z-[60]");
	});
});
