import { act, cleanup, render, screen } from "@testing-library/react";
import { StrictMode, type ComponentType, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	search: {} as { mode?: string; oobCode?: string },
	verifyResetCode: vi.fn(), confirmReset: vi.fn(), applyActionCode: vi.fn(), navigate: vi.fn(), success: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
	createFileRoute: () => (options: object) => ({ ...options, useSearch: () => mocks.search }),
	useNavigate: () => mocks.navigate,
	Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ verifyResetCode: mocks.verifyResetCode, confirmReset: mocks.confirmReset }) }));
vi.mock("firebase/auth", () => ({ applyActionCode: mocks.applyActionCode }));
vi.mock("@/lib/firebase", () => ({ auth: {} }));
vi.mock("sonner", () => ({ toast: { success: mocks.success } }));
vi.mock("@/app/auth/ui", () => ({
	AuthLayout: ({ children }: { children: ReactNode }) => <main>{children}</main>,
	AuthHeading: ({ title }: { title: string }) => <h1>{title}</h1>,
	AuthInput: () => <input />,
	FieldError: () => null, FootRow: () => null, ShowToggle: () => null,
	passwordProblem: () => null, authErrorMessage: () => "Failed",
}));
vi.mock("@/app/ui/Button", () => ({ PrimaryButton: ({ children }: { children: ReactNode }) => <button>{children}</button> }));

import { Route } from "../../../routes/reset-password";
const Page = (Route as unknown as { component: ComponentType }).component;
const deferred = () => {
	let resolve!: () => void;
	let reject!: (error: Error) => void;
	const promise = new Promise<void>((yes, no) => { resolve = yes; reject = no; });
	return { promise, resolve, reject };
};
beforeEach(() => { vi.clearAllMocks(); mocks.search = {}; });
afterEach(cleanup);

describe("recovery link completion", () => {
	it("applies an email verification code once in StrictMode and ignores completion after leaving", async () => {
		const pending = deferred();
		mocks.search = { mode: "verifyEmail", oobCode: "code-one" };
		mocks.applyActionCode.mockReturnValue(pending.promise);
		const view = render(<StrictMode><Page /></StrictMode>);
		expect(mocks.applyActionCode).toHaveBeenCalledTimes(1);
		view.unmount();
		await act(async () => pending.resolve());
		expect(mocks.navigate).not.toHaveBeenCalled();
		expect(mocks.success).not.toHaveBeenCalled();
	});

	it("does not let an old reset-link failure replace the current valid form", async () => {
		const old = deferred();
		const current = deferred();
		mocks.search = { oobCode: "old" };
		mocks.verifyResetCode.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
		const view = render(<Page />);
		mocks.search = { oobCode: "current" };
		view.rerender(<Page />);
		await act(async () => current.resolve());
		expect(screen.getByRole("heading", { name: "Set a new password" })).toBeTruthy();
		await act(async () => old.reject(new Error("expired")));
		expect(screen.queryByRole("heading", { name: "Invalid link" })).toBeNull();
		expect(screen.getByRole("heading", { name: "Set a new password" })).toBeTruthy();
	});
});
