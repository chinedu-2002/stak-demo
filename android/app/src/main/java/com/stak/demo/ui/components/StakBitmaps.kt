package com.stak.demo.ui.components

import android.content.res.Resources
import android.graphics.BitmapFactory
import android.util.LruCache
import androidx.annotation.DrawableRes
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.painter.BitmapPainter
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.res.painterResource
import com.stak.demo.R
import java.lang.ref.WeakReference

/**
 * M11 (owner, 2026-11-21: "All of them" to the lead's option 2, "No stutter when a screen first opens. Today every first
 * open decodes its pictures at the moment its animation should start. They'd be prepared once, in the background, during
 * the splash."; lead, finish brief 5 M11; motion audit R2): the app's one cache of decoded pictures.
 *
 * Compose 1.7's painterResource keeps a PNG per call site only, so a page entering composition decoded its pictures on
 * the main thread in the very frame its push, dissolve or tab hop should start: each Discover entry about 9-10 MB, each
 * deck swipe up to three card arts, each My STAK or Simulate entry its chart line and donut again, the first stock page
 * its 7 MB loading frame (motion audit, "Bitmap decoding"). Here the [StakBitmapPlan.HOT] pictures are decoded once and
 * kept, in an LRU of [StakBitmapPlan.HOT_BYTES]; a loading frame is decoded ahead for its one showing and let go when its
 * warm-up is spent ([release], from Warmup.finish). The splash fills both on one background thread while it holds
 * ([prefill], with [StakBitmapPlan.launch]); the call sites draw through [painter]. Vectors stay on painterResource,
 * which already caches them app-wide.
 *
 * Z8 (lead ruling, finish brief 5d, 2026-11-22): a start that is signed out also prepares the onboarding's big pictures -
 * 01 Welcome's hero and the practice deck's two slabs ([StakBitmapPlan.ONBOARDING]) - once the splash has gone, and
 * holds them like a loading frame until the onboarding ends; the article page's bundled poster joins the kept set and is
 * prepared when the News tab first opens ([StakBitmapPlan.NEWS]). Z9 (same ruling): when the system asks a backgrounded
 * app for memory the whole cache is let go ([trim]) and decoded again, off the main thread, at the next foreground
 * ([refill]); a plain move to the background keeps it.
 *
 * A3 (lead ruling, finish brief 5e, 2026-11-22: "the first minutes of a new account are where the owner judges
 * smoothness"): a signed-out start also prepares the practice deck's three card arts ([StakBitmapPlan.afterSplash]);
 * the app's return to its signed-out pages prepares the onboarding's pictures again ([renew]); and 06 Preparing deck
 * prepares, with the splash's own plan, what a signed-in start does - Home's and the deck's pictures - so a new
 * account's first Home and first Discover open decode nothing on the main thread. The kept set's ceiling is unchanged:
 * everything kept is one of [StakBitmapPlan.HOT], 23.5 MB in a 24 MiB LRU.
 *
 * Same pixels: [painter] is the BitmapPainter painterResource builds, over an equal bitmap - BitmapFactory with no
 * density scaling, which for these nodpi 8-bit PNGs without an embedded colour profile is the ARGB_8888 premultiplied
 * sRGB bitmap Resources' own decoder makes (StakBitmapsTest reads the files' headers). Nothing at rest moves; only when
 * the decode happens.
 * No iOS twin: SwiftUI draws asset-catalog images through the system's own image cache (motion audit R2: no counterpart
 * mechanism).
 */
internal object StakBitmaps {
	/** The kept pictures, by drawable id; android.util.LruCache is itself thread-safe. */
	private val hot = object : LruCache<Int, ImageBitmap>(StakBitmapPlan.HOT_BYTES) {
		override fun sizeOf(key: Int, value: ImageBitmap): Int = value.asAndroidBitmap().allocationByteCount
	}

	/**
	 * Pictures decoded ahead for a showing that ends: a loading frame until its warm-up is spent, the onboarding's big
	 * pictures until the onboarding ends (Z8). Guarded by itself, as [spent], [trimmed] and [letGo] are: the fill thread
	 * writes, the main thread reads.
	 */
	private val held = mutableMapOf<Int, ImageBitmap>()

	/** Held pictures whose showing is over (under `held`'s lock): a decode that lands after [release] is dropped, not kept. */
	private val spent = mutableSetOf<Int>()

	/** Z9: what the cache had when [trim] let it go, in the order [refill] decodes it again (under `held`'s lock). */
	private var trimmed = emptyList<Int>()

	/**
	 * Z9: the pictures [trim] let go, weakly (under `held`'s lock). A page still composed keeps drawing the bitmap it
	 * holds; when the cache is asked for that picture again it takes the same bitmap back instead of decoding a second
	 * copy beside it.
	 */
	private val letGo = mutableMapOf<Int, WeakReference<ImageBitmap>>()

	/** Counts the [trim]s: a decode that was under way when the cache was let go is handed back but not kept. */
	@Volatile
	private var trims = 0

	/** What the fill thread still has to decode, in order: the picture, and whether it is also handed to the GPU ahead. Guarded by itself, with [filling]. */
	private val queue = mutableListOf<Pair<Int, Boolean>>()

	/** A fill thread is at work (under `queue`'s lock). */
	private var filling = false

	/**
	 * The decoded picture: from the cache, or decoded here and now on the calling thread - which is what painterResource
	 * always did - and kept from then on when it belongs to the cache.
	 */
	fun bitmap(res: Resources, @DrawableRes id: Int): ImageBitmap {
		hot.get(id)?.let { return it }
		synchronized(held) { held[id] }?.let { return it }
		val at = trims
		// Z9: a picture let go under memory pressure that a page is still drawing comes back as it is.
		val image = synchronized(held) { letGo.remove(id)?.get() } ?: decode(res, id)
		return if (at == trims) keep(id, image) else image
	}

	/** In place of painterResource for a nodpi PNG: the same BitmapPainter, its decode taken from the cache. */
	@Composable
	fun painter(@DrawableRes id: Int): Painter {
		val res = LocalContext.current.resources
		val image = remember(id) { bitmap(res, id) }
		return remember(image) { BitmapPainter(image) }
	}

	/**
	 * For a drawable that arrives as data - a story's bundled poster (Z8): [painter] when it is one of the kept pictures,
	 * painterResource as before for anything else (a vector, a picture outside the plan).
	 */
	@Composable
	fun painterOrResource(@DrawableRes id: Int): Painter = if (id in StakBitmapPlan.HOT) painter(id) else painterResource(id)

	/**
	 * Decodes [plan] on one thread below normal priority, so the main thread and the render thread keep theirs.
	 * [StakBitmapPlan.Launch.first] - the pictures of the page the splash dissolves into - are also handed to the GPU
	 * ahead (prepareToDraw), while the splash holds and the render thread has nothing to draw; the rest are only decoded.
	 * A picture a page asks for before its turn is decoded by the page itself, as before, and kept; the thread then finds
	 * it here and moves on. A call while the thread is at work adds to what it has left to do (Z8: the onboarding's
	 * pictures after the splash, the poster at the News tab's first open, Z9's refill); pictures the cache already has,
	 * and held ones whose showing is over, are not queued at all.
	 */
	fun prefill(res: Resources, plan: StakBitmapPlan.Launch) {
		val wanted = (plan.first.map { it to true } + plan.later.map { it to false }).filter { (id, _) -> !has(id) }
		synchronized(queue) {
			queue += wanted
			if (filling || queue.isEmpty()) return
			filling = true
		}
		kotlin.concurrent.thread(name = "StakBitmaps", isDaemon = true) {
			// One step above THREAD_PRIORITY_BACKGROUND: that value itself also puts the thread in the platform's background
			// scheduling group (AOSP libutils' androidSetThreadPriority; read, not measured here), which can hold it to the
			// small cores and leave Home's pictures undone when the 600 ms hold ends. Below normal, it still yields to the
			// main and render threads.
			runCatching { android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_BACKGROUND + android.os.Process.THREAD_PRIORITY_MORE_FAVORABLE) }
			while (true) {
				// The thread ends in the same step that finds nothing left, so a later call starts a new one.
				val next = synchronized(queue) {
					if (queue.isEmpty()) {
						filling = false
						null
					} else {
						queue.removeAt(0)
					}
				} ?: break
				// One picture that cannot be decoded costs only itself: its page decodes it, as before.
				runCatching {
					if (!has(next.first)) {
						val image = bitmap(res, next.first)
						if (next.second) image.prepareToDraw()
						// Z9: a trim that landed while this picture was being decoded let the cache go with it unkept, and it had
						// left the queue by then, so nothing noted it for the refill and its page decoded it on the main thread
						// (review, 2026-11-22). The thread notes it here, for the next return to the foreground.
						val id = next.first
						if (!has(id) && (id in StakBitmapPlan.HOT || id in StakBitmapPlan.FRAMES || id in StakBitmapPlan.ONBOARDING)) {
							synchronized(held) { trimmed = (trimmed + id).distinct() }
						}
					}
				}
			}
		}
	}

	/**
	 * A held picture's showing is over - a loading frame's warm-up is spent (Warmup.finish), the onboarding has ended
	 * (Z8): it is let go. The page still drawing its fade keeps its own reference.
	 */
	fun release(ids: Collection<Int>) {
		synchronized(held) {
			for (id in ids) {
				spent += id
				held.remove(id)
				letGo.remove(id)
			}
		}
	}

	/**
	 * A3 b (lead ruling, finish brief 5e, 2026-11-22: "Log out, Delete account and the forced delete queue the
	 * onboarding's pictures off the main thread exactly as a signed-out splash does"): held pictures whose showing begins
	 * again - the onboarding's, when the app returns to its signed-out pages - may be prepared and held once more. Without
	 * it [release] had spent them for the life of the process, so [prefill] passed over them and every page of a second
	 * onboarding decoded its own on the main thread. They have an owner again: the next onboarding's end releases them.
	 * A loading frame is never renewed - it shows once per process.
	 */
	fun renew(ids: Collection<Int>) {
		synchronized(held) { spent -= ids.toSet() }
	}

	/**
	 * Z9 (lead ruling, finish brief 5d, 2026-11-22): the system asks for memory (Application.onTrimMemory). At
	 * TRIM_MEMORY_BACKGROUND or above - the app is in the background and its process on the list to be killed
	 * ([StakBitmapPlan.releasesOn]) - every decoded picture is let go and the fill thread stops after the picture it is
	 * on; what the cache had, and what the thread had still to do, is noted for [refill] (the picture it is on, by the
	 * thread itself when that decode returns unkept - review, 2026-11-22). A plain move to the background
	 * (TRIM_MEMORY_UI_HIDDEN) and the levels of a running app keep it: releasing there would only put the decodes back on
	 * the main thread.
	 */
	fun trim(level: Int) {
		if (!StakBitmapPlan.releasesOn(level)) return
		// What the fill thread had not reached yet is still wanted when the app returns.
		val waiting = synchronized(queue) {
			val ids = queue.map { it.first }
			queue.clear()
			ids
		}
		synchronized(held) {
			trims++
			// The LRU's snapshot runs from the least to the most recently used: the latest drawn is decoded again first.
			val kept = hot.snapshot()
			for ((id, image) in kept) letGo[id] = WeakReference(image)
			for ((id, image) in held) letGo[id] = WeakReference(image)
			trimmed = (kept.keys.toList().asReversed() + held.keys + waiting + trimmed).distinct()
			held.clear()
		}
		hot.evictAll()
	}

	/**
	 * Z9: the app is in the foreground again (StakRoot's ON_START). What [trim] let go is decoded again on the fill
	 * thread - or taken back, undecoded, from a page that still draws it. Nothing happens when nothing was let go.
	 */
	fun refill(res: Resources) {
		val again = synchronized(held) {
			val ids = trimmed
			trimmed = emptyList()
			ids
		}
		if (again.isNotEmpty()) prefill(res, StakBitmapPlan.Launch(first = emptyList(), later = again))
	}

	/** The cache has [id], or never will again (a held picture whose showing is over, unless [renew] brings it back): nothing to prepare. */
	private fun has(id: Int): Boolean = hot.get(id) != null || synchronized(held) { id in held || id in spent }

	private fun keep(id: Int, image: ImageBitmap): ImageBitmap {
		if (id in StakBitmapPlan.HOT) {
			hot.put(id, image)
		} else if (id in StakBitmapPlan.FRAMES || id in StakBitmapPlan.ONBOARDING) {
			synchronized(held) { if (id !in spent) held[id] = image }
		}
		return image
	}

	/** BitmapFactory, never scaled (every picture here is nodpi); painterResource's own path for anything it cannot read. */
	private fun decode(res: Resources, id: Int): ImageBitmap =
		BitmapFactory.decodeResource(res, id, BitmapFactory.Options().apply { inScaled = false })?.asImageBitmap()
			?: ImageBitmap.imageResource(res, id)
}

/**
 * Which pictures [StakBitmaps] keeps and what the splash prepares (M11, 2026-11-21) - plain numbers, so the JVM tests
 * check them (StakBitmapsTest).
 */
internal object StakBitmapPlan {
	/** The kept set's budget (motion audit R2: about 24 MB). [HOT] decodes to 23.5 MB, so nothing in it is evicted. */
	const val HOT_BYTES = 24 * 1024 * 1024

	/**
	 * Kept for the process: what a page draws again on every entry - the deck's three card arts (Discover's deck and the
	 * practice deck draw the same cards) and its two queue slabs; Home's two pieces of art; the persona's chart lines and
	 * donuts (My STAK, Simulate and a pick); the stock page's chart line; the sign-up and sign-in pages' watermark; and,
	 * since Z8 (2026-11-22), the article page's bundled poster (21.3 MB before it, 23.5 MB with it).
	 */
	val HOT: Set<Int> = setOf(
		R.drawable.disc_card_nvda, R.drawable.disc_card_aapl, R.drawable.disc_card_googl,
		R.drawable.disc_peek_top, R.drawable.disc_peek_mid,
		R.drawable.home_caution_glass, R.drawable.home_banner_illustration,
		R.drawable.ms_chart_line, R.drawable.ms_donut, R.drawable.sim_chart_line, R.drawable.sim_donut,
		R.drawable.sd_chart_line,
		R.drawable.auth_watermark,
		R.drawable.news_hero_phone,
	)

	/** The three loading frames' pictures (11 · States), each shown once per process. */
	val FRAMES: Set<Int> = listOf(Warmup.HOME, Warmup.DECK, Warmup.STOCK).flatMap { Warmup.pictures(it) }.toSet()

	/**
	 * Z8 (lead ruling, finish brief 5d, 2026-11-22: "when the app starts SIGNED OUT, also prepare (off the main thread,
	 * after the splash, never delaying it) 01 Welcome's hero and the practice deck's slabs, and drop them from the cache
	 * when the onboarding ends"): the onboarding's big pictures - the hero 01 Welcome and 06 Preparing deck both draw,
	 * and the two slabs behind 03 Practice's front card. 15.9 MB decoded, so they are held, not kept: for the onboarding
	 * only ([onboardingOver]).
	 */
	val ONBOARDING: Set<Int> = setOf(R.drawable.intro_hero_box, R.drawable.tutorial_card_googl, R.drawable.tutorial_card_aapl)

	/** Z8: what the News tab's first open prepares - the article page's bundled poster (the authored story's), one of [HOT]. */
	val NEWS: List<Int> = listOf(R.drawable.news_hero_phone)

	/** What the splash prepares: [first], the page it dissolves into, also handed to the GPU; [later], decoded only. */
	class Launch(val first: List<Int>, val later: List<Int>)

	/**
	 * The splash's plan, in the order the pages ask. Signed in, it dissolves into Home (behind the lock gate when Account
	 * security is on; the gate's backdrop is the splash's own picture): first Home's art and, unless its warm-up is spent
	 * or skipped - a first-run Home shows no Home · Loading (X7) - Home's loading frame; then the deck's frame, its two
	 * slabs and three arts; the persona's chart lines and donuts (a created account draws its own); the stock page's
	 * frame and chart line. Signed out, it dissolves into Create account (lead ruling C5): its watermark only - the
	 * onboarding's pictures come after the splash ([afterSplash], Z8). A frame whose warm-up is spent is never planned:
	 * nothing would let it go.
	 * A3 c (lead ruling, finish brief 5e, 2026-11-22): 06 Preparing deck asks for this same plan for the account 09's
	 * Proceed has just made (signed in, not the persona, its first run pending), while it holds its 1800 ms.
	 */
	fun launch(signedIn: Boolean, persona: Boolean, firstRun: Boolean, pending: (String) -> Boolean): Launch {
		if (!signedIn) return Launch(first = listOf(R.drawable.auth_watermark), later = emptyList())
		fun frame(key: String): List<Int> = if (pending(key)) Warmup.pictures(key) else emptyList()
		val first = (if (firstRun) emptyList() else frame(Warmup.HOME)) +
			listOf(R.drawable.home_caution_glass, R.drawable.home_banner_illustration)
		val later = frame(Warmup.DECK) +
			listOf(R.drawable.disc_peek_top, R.drawable.disc_peek_mid, R.drawable.disc_card_nvda, R.drawable.disc_card_aapl, R.drawable.disc_card_googl) +
			(if (persona) listOf(R.drawable.ms_chart_line, R.drawable.ms_donut, R.drawable.sim_chart_line, R.drawable.sim_donut) else emptyList()) +
			frame(Warmup.STOCK) +
			listOf(R.drawable.sd_chart_line)
		return Launch(first, later)
	}

	/**
	 * Z8: what a start that is signed out prepares once the splash has gone - never while it holds or dissolves - in
	 * the order the onboarding asks: 01 Welcome's hero, then 03 Practice's two slabs. A signed-in start prepares none.
	 * A3 a (lead ruling, finish brief 5e, 2026-11-22: "A signed-out start also prepares 03 Practice's three card arts
	 * (they are kept pictures; today two decode on the main thread at the push and the third at the first swipe)"): then
	 * the practice deck's three card arts, in the order it draws them - the front card's, the next card's, the third at
	 * the first swipe. Those three are [HOT] (9,026,120 bytes decoded): kept from then on inside the kept set's budget,
	 * with nothing to let them go; the first three are [ONBOARDING], held until the onboarding ends.
	 * A3 b (same ruling): the app's return to its signed-out pages - Log out, Delete account, a forced delete or
	 * sign-out - prepares the same list again (StakRoot, with [StakBitmaps.renew]).
	 */
	fun afterSplash(signedIn: Boolean): List<Int> =
		if (signedIn) emptyList() else listOf(
			R.drawable.intro_hero_box, R.drawable.tutorial_card_googl, R.drawable.tutorial_card_aapl,
			R.drawable.disc_card_nvda, R.drawable.disc_card_aapl, R.drawable.disc_card_googl,
		)

	/**
	 * Z8: has the onboarding ended, so that [ONBOARDING] leaves the cache? When an account is signed in - a new one from
	 * 09's Proceed, or any Sign in - and 06 Preparing deck, the loader after Proceed that draws the hero once more, is no
	 * longer up ([loaderUp]).
	 */
	fun onboardingOver(signedIn: Boolean, loaderUp: Boolean): Boolean = signedIn && !loaderUp

	/**
	 * Z9 (lead ruling, finish brief 5d, 2026-11-22: "release it on onTrimMemory(level >= TRIM_MEMORY_BACKGROUND) ...
	 * keep it on a plain move to the background (UI_HIDDEN)"): does this onTrimMemory level let the cache go?
	 */
	fun releasesOn(level: Int): Boolean = level >= android.content.ComponentCallbacks2.TRIM_MEMORY_BACKGROUND
}
