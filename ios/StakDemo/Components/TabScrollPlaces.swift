import SwiftUI

/// Where each tab page was left (owner, 2026-11-15; round 2 spec stage 2: "list/scroll positions survive
/// tab switches and returning from a pushed page" on Home, News, My STAK and Simulate).
/// MainTabsView rebuilds the tab page on every tab hop (`.id(tab)`), so a tab's ScrollView would start
/// again at the top: TabPageScroll records how far down each page is and goes back there when the tab
/// shows again, and TabStripScroll does the same along Home's Trending strip. The rest of a page's place
/// is kept here too (round 2 follow-up I7): the News search - open or not, and its words - the brief page
/// on screen, and the range pill picked on Simulate's portfolio card and on My STAK's performance card.
/// Returning from a pushed page needs nothing - the tab page stays mounted under the pushed pages. The
/// places last as long as the session: Session.applyAccount() clears them (sign-in, sign-out, delete), as
/// Android's MainShell starts each session with a new saveable state holder.
/// A plain class, never observed: it is written on every scroll frame and must re-render nothing.
/// Android twin: MainShell's rememberSaveableStateHolder (navigation/StakNavHost.kt), which keeps each tab's
/// saved state - the scroll, the open News search and its query, the brief pager's page, the Trending
/// strip's scroll and the range pills (rememberSaveable) - while another tab shows.
final class TabScrollPlaces {
	static let shared = TabScrollPlaces()

	/// Points scrolled below the top of each tab page, or along a strip, by key.
	private var offsets: [String: CGFloat] = [:]

	/// The News search as the user left it: open or not, and its words (follow-up I7).
	var newsSearching = false
	var newsQuery = ""
	/// The id of the brief on screen in TODAY'S BRIEF (follow-up I7).
	var newsBriefPage = 0
	/// The range pill picked on Simulate's portfolio card and on My STAK's performance card; "3M" is the
	/// authored default of both (1:3935, 1:3155; follow-up I7).
	var simulateRange = "3M"
	var myStakRange = "3M"

	func offset(_ place: String) -> CGFloat { offsets[place] ?? 0 }

	/// A rubber-band pull above the top counts as the top.
	func record(_ place: String, _ offset: CGFloat) { offsets[place] = max(0, offset) }

	/// A new session starts every tab at the top, with the authored defaults.
	func reset() {
		offsets = [:]
		newsSearching = false
		newsQuery = ""
		newsBriefPage = 0
		simulateRange = "3M"
		myStakRange = "3M"
	}

	private init() {}
}

/// Re-tapping the open tab (owner ruling 2026-11-21, "All of them": item 16; M8 of finish brief 5): its page scrolls
/// back to the top. MainTabsView names the page by its TabPageScroll key; that page's TabPageScroll, which observes
/// this, scrolls. Discover's re-tap stays its own (a finished deck restarts, 1:2330). Mirrors android MainShell's re-tap
/// count (navigation/StakNavHost.kt) and ScrollToTopOnRetap (ui/components/MainTabBar.kt), which calls
/// animateScrollTo(0) on the tab page's scroll state.
final class TabReselect: ObservableObject {
	static let shared = TabReselect()

	/// The page asked last (its TabPageScroll key).
	private(set) var place = ""
	/// One more for every re-tap, so the same page can be asked again.
	@Published private(set) var count = 0

	/// The scroll back to the top: android's animateScrollTo(0) runs Compose's default spring - damping ratio 1,
	/// stiffness 1500 (Spring.StiffnessMedium) - written as SwiftUI's spring of the same mass, stiffness and damping
	/// (damping = 2 x ratio x sqrt(stiffness) = 77.46; swiftui-ui 9).
	static let scroll: Animation = .interpolatingSpring(mass: 1, stiffness: 1500, damping: 77.46)

	/// Asks the page keyed `place` to scroll back to its top.
	func scrollToTop(_ place: String) {
		self.place = place
		count += 1
	}

	private init() {}
}

/// The scroll view's own space, which the page's top edge is measured in (iOS 17 API).
private let tabPlaceSpace = NamedCoordinateSpace.named("stak.tabPlace.space")

/// The page's top edge in `tabPlaceSpace`: minus the distance scrolled.
private struct TabPlaceTopKey: PreferenceKey {
	static let defaultValue: CGFloat = 0
	static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = nextValue() }
}

/// A tab page's vertical ScrollView that comes back where the user left it (owner, 2026-11-15; round 2
/// spec stage 2). It draws exactly what the bare `ScrollView` it replaces drew - no look change: it only
/// measures the page's top edge as it scrolls and, when the page is rebuilt, scrolls back to an
/// invisible one-point mark laid at the recorded depth (ScrollViewReader, iOS 14; the iOS 18 scroll
/// position APIs are past the iOS 17 target).
struct TabPageScroll<Content: View>: View {
	/// The tab this page belongs to: the key its place is kept under.
	let place: String
	/// As on the bare ScrollView it replaces (Simulate hides its indicator).
	var showsIndicators: Bool = true
	@ViewBuilder let content: () -> Content

	/// False until the kept place is back: the rebuilt page's first layout sits at the top and must not
	/// overwrite the place it is about to return to.
	@State private var recording = false
	/// Re-taps of the open tab (M8). Private wrapped state - not a memberwise argument.
	@ObservedObject private var reselect = TabReselect.shared

	var body: some View {
		let mark = "stak.tabPlace.mark." + place
		let topMark = "stak.tabPlace.top." + place
		ScrollViewReader { proxy in
			ScrollView(showsIndicators: showsIndicators) {
				content()
					.overlay(alignment: .top) {
						// The way back: an invisible one-point mark at the kept depth. An overlay never sizes
						// the page, and the mark takes no touches and no VoiceOver focus.
						Color.clear
							.frame(height: 1)
							.id(mark)
							.padding(.top, TabScrollPlaces.shared.offset(place))
							.allowsHitTesting(false)
							.accessibilityHidden(true)
					}
					.overlay(alignment: .top) {
						// The page's top, where a re-tap of the open tab scrolls back to (M8): the same invisible mark.
						Color.clear
							.frame(height: 1)
							.id(topMark)
							.allowsHitTesting(false)
							.accessibilityHidden(true)
					}
					.background {
						// The page's top edge in the scroll view's own space - minus the distance scrolled
						// (the tab pages sit under the top safe-area edge, so no content inset shifts it).
						GeometryReader { g in
							Color.clear.preference(key: TabPlaceTopKey.self, value: g.frame(in: tabPlaceSpace).minY)
						}
					}
			}
			.coordinateSpace(tabPlaceSpace)
			.onPreferenceChange(TabPlaceTopKey.self) { top in
				if recording { TabScrollPlaces.shared.record(place, -top) }
			}
			.onAppear {
				guard TabScrollPlaces.shared.offset(place) > 0 else {
					recording = true
					return
				}
				proxy.scrollTo(mark, anchor: .top)
				// Again one run-loop turn later, when the rebuilt page is laid out for certain; recording
				// resumes only from there.
				DispatchQueue.main.async {
					proxy.scrollTo(mark, anchor: .top)
					recording = true
				}
			}
			// A re-tap of this page's tab (M8): back to the top, animated; the place is recorded as the page moves.
			.onChange(of: reselect.count) { _, _ in
				guard reselect.place == place else { return }
				withAnimation(TabReselect.scroll) { proxy.scrollTo(topMark, anchor: .top) }
			}
		}
	}
}

/// The content's leading edge in a strip's own space: minus the distance scrolled along it. Its own key, so
/// a strip inside a tab page never mixes its reading into the page's TabPlaceTopKey.
private struct TabStripLeadingKey: PreferenceKey {
	static let defaultValue: CGFloat = 0
	static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = nextValue() }
}

/// A horizontal strip on a tab page that comes back where the user left it (round 2 follow-up I7: Home's
/// Trending strip, whose scroll android's saved state keeps). TabPageScroll's way along x: it draws exactly
/// what the bare horizontal ScrollView it replaces drew (no indicator), measures the content's leading edge as
/// it scrolls and, when the page is rebuilt, scrolls back to an invisible one-point mark laid at the recorded
/// distance.
struct TabStripScroll<Content: View>: View {
	/// The key its place is kept under ("home.trending").
	let place: String
	@ViewBuilder let content: () -> Content

	/// False until the kept place is back, as in TabPageScroll.
	@State private var recording = false

	var body: some View {
		let mark = "stak.tabStrip.mark." + place
		let space = NamedCoordinateSpace.named("stak.tabStrip.space." + place)
		ScrollViewReader { proxy in
			ScrollView(.horizontal, showsIndicators: false) {
				content()
					.overlay(alignment: .leading) {
						// The way back: an invisible one-point mark at the kept distance; no touches, no VoiceOver focus.
						Color.clear
							.frame(width: 1)
							.id(mark)
							.padding(.leading, TabScrollPlaces.shared.offset(place))
							.allowsHitTesting(false)
							.accessibilityHidden(true)
					}
					.background {
						// The content's leading edge in the strip's own space - minus the distance scrolled.
						GeometryReader { g in
							Color.clear.preference(key: TabStripLeadingKey.self, value: g.frame(in: space).minX)
						}
					}
			}
			.coordinateSpace(space)
			.onPreferenceChange(TabStripLeadingKey.self) { leading in
				if recording { TabScrollPlaces.shared.record(place, -leading) }
			}
			.onAppear {
				guard TabScrollPlaces.shared.offset(place) > 0 else {
					recording = true
					return
				}
				proxy.scrollTo(mark, anchor: .leading)
				// Again one run-loop turn later, when the rebuilt strip is laid out for certain; recording
				// resumes only from there.
				DispatchQueue.main.async {
					proxy.scrollTo(mark, anchor: .leading)
					recording = true
				}
			}
		}
	}
}
