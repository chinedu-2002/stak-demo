import { Component, type ReactNode } from "react";
import type { Layout, SectionKey } from "./frames";
import { SectionFrame } from "./ui";

/**
 * One landing section that throws while rendering leaves its band empty (at its Figma height, so the sections below keep
 * their places) instead of taking the whole page down; the error still reaches the console.
 */
export class SectionBoundary extends Component<{ layout: Layout; section: SectionKey; children: ReactNode }, { failed: boolean }> {
	state = { failed: false };

	static getDerivedStateFromError() {
		return { failed: true };
	}

	componentDidCatch(error: unknown) {
		console.error(`[landing] the ${this.props.section} section failed to render`, error);
	}

	render() {
		if (this.state.failed) return <SectionFrame layout={this.props.layout} section={this.props.section} label="" />;
		return this.props.children;
	}
}
