import type { Layout, SectionKey } from "./frames";

/** What the landing page's controls do. The page (routes/welcome.tsx) owns them; sections only call them. */
export interface LandingActions {
	/** Every "Get started", "Get early access", "Join our Community" and the phone / tablet "Explore STAK": the sign-up page. */
	signup: () => void;
	/** Nav, menu and footer links, and the desktop "Explore STAK" buttons: scroll the page to a section. */
	scrollTo: (key: SectionKey) => void;
	/** The FAQ's "Email Us": the contact address in the visitor's mail app. */
	email: () => void;
	/** The community and footer newsletter forms: the typed address to the newsletter inbox. */
	subscribe: (email: string) => void;
}

/** Every section component takes the active layout (which Figma frame it draws) and the page's actions. */
export interface SectionProps {
	layout: Layout;
	actions: LandingActions;
}
