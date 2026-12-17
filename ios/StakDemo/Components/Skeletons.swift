import SwiftUI

/// 11 · States — the loading frames (Chinedu_Mobile 1:6057 Home · Loading, 1:6189 Deck · Loading,
/// 1:6360 Stock detail · Loading, 2026-10-07). Each is the authored frame itself, baked from its 2x
/// export with the status bar cropped off (Sk* imagesets, drawn at the screen's width = the
/// artboard unit) and the tab bar split out so it anchors to the screen bottom like the live bar.
///
/// WHEN THEY SHOW (demo rule, the file authors no loading motion): the first time a page is
/// opened in a process it warms up behind its skeleton for `seconds(_:)` - Home and the deck
/// behind the whole-screen frames (tab bar included), a stock page behind the content frame
/// under its real top bar. Nothing is fetched in this build, so the window is the signal.
/// Mirrors android ui/components/Skeletons.kt.
enum Warmup {
	static let home = "home"
	static let deck = "deck"
	static let stock = "stock"
	/// The deck's and the stock page's warm-up, as before (finish brief 5, M9 keeps them).
	static let warmupSeconds: Double = 0.7
	/// Home's first-open warm-up, shortened for a quicker launch (owner ruling 2026-11-21, "All of them": item 17; M9 of
	/// finish brief 5: 700 -> 400 ms).
	static let homeWarmupSeconds: Double = 0.4
	/// When the window closes the frame crossfades out over 200 ms, ease-out (owner ruling 2026-11-21, "All of them":
	/// item 15, "Soft fades instead of hard cuts inside pages: loading screens, the toast and the Undo pill"; M7 of finish
	/// brief 5): the page beneath is drawn already, so the content comes in as the skeleton goes - it vanished in one
	/// frame. Android's Warmup.FADE_MILLIS (tween(200, EaseOut)).
	static let fadeSeconds: Double = 0.2
	private static var done: Set<String> = []

	static func pending(_ key: String) -> Bool { !done.contains(key) }
	static func finish(_ key: String) { done.insert(key) }
	/// How long the page behind `key` warms up: Home 0.4 s, the deck and a stock page 0.7 s (M9).
	static func seconds(_ key: String) -> Double { key == home ? homeWarmupSeconds : warmupSeconds }
}

/// Covers its parent with `skeleton` until the page's warm-up window closes, then crossfades it out (M7); nothing once
/// it has.
struct WarmupOverlay<Skeleton: View>: View {
	let key: String
	@ViewBuilder let skeleton: () -> Skeleton
	@State private var show: Bool

	init(_ key: String, @ViewBuilder skeleton: @escaping () -> Skeleton) {
		self.key = key
		self.skeleton = skeleton
		self._show = State(initialValue: Warmup.pending(key))
	}

	var body: some View {
		if show {
			ZStack {
				StakColors.bg.ignoresSafeArea()
				skeleton()
			}
			// The frame fades as one layer, its ground and picture together (M7: dissolves fade as ONE layer; I-05).
			.compositingGroup()
			// Above its siblings in the host's ZStack, so its fade out is not drawn under the page it covered (M7; review
			// of round 5, 2026-11-22): a view leaving a ZStack at its siblings' own zIndex of 0 goes beneath them, and the
			// 200 ms crossfade would have cut out in one frame. The sheets' hosts carry the same 1 for the same reason;
			// the hoisted tickets, later siblings at 1, still draw above the frame. Nothing changes at rest.
			.zIndex(1)
			.transition(.opacity)
			.task {
				try? await Task.sleep(nanoseconds: UInt64(Warmup.seconds(key) * 1_000_000_000))
				Warmup.finish(key)
				// M7: the crossfade out, where it cut. The UI work hops to the main queue, the house form after an await.
				DispatchQueue.main.async {
					withAnimation(.easeOut(duration: Warmup.fadeSeconds)) { show = false }
				}
			}
		}
	}
}

/// Home · Loading (1:6057): the greeting, mood deck, why-card and banner placeholders over the skeleton tab bar.
struct HomeLoadingSkeleton: View {
	var body: some View { BakedSkeleton(content: "SkHome", tabBar: "SkHomeTabbar") }
}

/// Deck · Loading (1:6189): the Discover header, ring, queue slabs, gesture hint and CTA ghosts over the skeleton tab bar.
struct DeckLoadingSkeleton: View {
	var body: some View { BakedSkeleton(content: "SkDeck", tabBar: "SkDeckTabbar") }
}

/// Stock detail · Loading (1:6360): everything under the real top bar - price hero, chart, modules, CTAs.
struct StockDetailLoadingSkeleton: View {
	var body: some View { BakedSkeleton(content: "SkStock", tabBar: nil, statusBar: false) }
}

private struct BakedSkeleton: View {
	let content: String
	let tabBar: String?
	var statusBar: Bool = true

	var body: some View {
		GeometryReader { proxy in
			VStack(spacing: 0) {
				Image(content)
					.resizable()
					.aspectRatio(contentMode: .fit)
					.frame(width: proxy.size.width)
					.frame(maxHeight: .infinity, alignment: .top)
					.clipped()
				if let tabBar {
					Image(tabBar)
						.resizable()
						.aspectRatio(contentMode: .fit)
						.frame(width: proxy.size.width)
						.background(Color(argb: 0xFF060C1D))
				}
			}
			.frame(width: proxy.size.width, height: proxy.size.height, alignment: .top)
		}
		.ignoresSafeArea(edges: statusBar ? .bottom : [.top, .bottom])
		.background(Color(argb: 0xFF060C1D).ignoresSafeArea(edges: .bottom))
	}
}
