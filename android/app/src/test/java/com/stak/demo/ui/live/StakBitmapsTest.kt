package com.stak.demo.ui.live

import com.stak.demo.R
import com.stak.demo.ui.components.StakBitmapPlan
import com.stak.demo.ui.components.Warmup
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Round 5, step 5c (owner, 2026-11-21: "All of them" to the lead's option 2, "No stutter when a screen first opens"; the
 * lead's M11, finish brief 5): the decoded-bitmap cache's plan - what the splash prepares, what is kept, what is let go -
 * and the files under it. The cache itself runs on Android's LruCache and BitmapFactory, which a JVM test cannot run;
 * whether a page now opens without its decode is walk 7's to measure (frame stats before and after).
 * Step 5d (lead rulings Z8 and Z9, finish brief 5d, 2026-11-22) adds the onboarding's pictures after a signed-out
 * splash, the article poster at the News tab's first open, and the memory levels that let the cache go.
 * Step 5e (lead ruling A3, finish brief 5e, 2026-11-22) adds the practice deck's three card arts to that signed-out
 * plan, 06 Preparing deck's plan for the new account, and the statement that the two fit the kept set together.
 */
class StakBitmapsTest {
	private val all: (String) -> Boolean = { true }
	private val none: (String) -> Boolean = { false }

	@Test
	fun theSplashPreparesThePagesItLeadsTo() {
		// Signed out it dissolves into Create account (C5): the watermark, nothing else.
		val out = StakBitmapPlan.launch(signedIn = false, persona = false, firstRun = false, pending = all)
		assertEquals(listOf(R.drawable.auth_watermark), out.first)
		assertEquals(emptyList<Int>(), out.later)
		// The persona's cold start: Home first (its loading frame, then its art), then the deck, the tabs and a stock page.
		val persona = StakBitmapPlan.launch(signedIn = true, persona = true, firstRun = false, pending = all)
		assertEquals(listOf(R.drawable.sk_home, R.drawable.sk_home_tabbar, R.drawable.home_caution_glass, R.drawable.home_banner_illustration), persona.first)
		assertEquals(
			listOf(
				R.drawable.sk_deck, R.drawable.sk_deck_tabbar, R.drawable.disc_peek_top, R.drawable.disc_peek_mid,
				R.drawable.disc_card_nvda, R.drawable.disc_card_aapl, R.drawable.disc_card_googl,
				R.drawable.ms_chart_line, R.drawable.ms_donut, R.drawable.sim_chart_line, R.drawable.sim_donut,
				R.drawable.sk_stock, R.drawable.sd_chart_line,
			),
			persona.later,
		)
		// A created account's first-run Home shows no Home · Loading (X7), and it draws its own charts, not the persona's.
		val created = StakBitmapPlan.launch(signedIn = true, persona = false, firstRun = true, pending = all)
		assertEquals(listOf(R.drawable.home_caution_glass, R.drawable.home_banner_illustration), created.first)
		val personaArt = setOf(R.drawable.ms_chart_line, R.drawable.ms_donut, R.drawable.sim_chart_line, R.drawable.sim_donut)
		assertTrue(created.later.none { it in personaArt })
		assertTrue(R.drawable.sk_deck in created.later && R.drawable.sk_stock in created.later)
		// The app relaunched in a process whose warm-ups are spent: no loading frame is prepared, for none would be shown.
		val warm = StakBitmapPlan.launch(signedIn = true, persona = true, firstRun = false, pending = none)
		assertTrue((warm.first + warm.later).none { it in StakBitmapPlan.FRAMES })
	}

	@Test
	fun everyPreparedPictureIsKeptOrLetGo() {
		// Nothing decoded ahead is held without an owner: a kept picture sits in the LRU, a loading frame's is let go by
		// Warmup.finish of the one warm-up it belongs to - and only a pending warm-up's frame is ever prepared.
		val keys = listOf(Warmup.HOME, Warmup.DECK, Warmup.STOCK)
		assertTrue(StakBitmapPlan.HOT.none { it in StakBitmapPlan.FRAMES })
		for (id in StakBitmapPlan.FRAMES) assertEquals(1, keys.count { id in Warmup.pictures(it) })
		for (signedIn in listOf(true, false)) for (persona in listOf(true, false)) for (firstRun in listOf(true, false)) {
			for (mask in 0 until 8) {
				val pending: (String) -> Boolean = { (mask shr keys.indexOf(it)) and 1 == 1 }
				val plan = StakBitmapPlan.launch(signedIn, persona, firstRun, pending)
				val ids = plan.first + plan.later
				val case = "signedIn=$signedIn persona=$persona firstRun=$firstRun pending=$mask"
				assertEquals(case, ids.size, ids.toSet().size)
				for (id in ids) assertTrue(case, id in StakBitmapPlan.HOT || id in StakBitmapPlan.FRAMES)
				for (key in keys) for (id in Warmup.pictures(key)) if (id in ids) assertTrue(case, pending(key))
			}
		}
	}

	@Test
	fun theKeptSetFitsItsBudget() {
		// ARGB_8888: four bytes a pixel. The kept set was 21,268,984 bytes decoded in step 5c; Z8 (finish brief 5d) adds the
		// article page's bundled poster, 908 x 605 = 2,197,360 bytes: 23,466,344 in all, still under the audit's 24 MB, so
		// the LRU never evicts one of its own.
		fun decoded(id: Int): Long = png(id).let { it.width.toLong() * it.height * 4 }
		val bytes = StakBitmapPlan.HOT.sumOf { decoded(it) }
		assertEquals(2_197_360L, decoded(R.drawable.news_hero_phone))
		assertEquals(21_268_984L, bytes - decoded(R.drawable.news_hero_phone))
		assertEquals(23_466_344L, bytes)
		assertTrue(bytes <= StakBitmapPlan.HOT_BYTES)
		assertEquals(24 * 1024 * 1024, StakBitmapPlan.HOT_BYTES)
	}

	@Test
	fun aNewAccountsPicturesFitTheKeptSetTogether() {
		// A3 d (lead ruling, finish brief 5e, 2026-11-22: "never more than its 24 MiB at one time; if a and c together
		// cannot fit, keep c and say what a gives up"). They fit, and a gives nothing up: everything a signed-out start
		// keeps (the watermark, and since A3 a the practice deck's three arts) and everything 06 Preparing deck keeps for
		// the new account (A3 c: Home's art, the deck's slabs and arts, the stock page's chart line) is one of the kept
		// set, whose whole - 23,466,344 bytes, the test above - is under the LRU's ceiling.
		fun decoded(id: Int): Long = png(id).let { it.width.toLong() * it.height * 4 }
		val signedOut = StakBitmapPlan.launch(signedIn = false, persona = false, firstRun = false, pending = all).let { it.first + it.later } +
			StakBitmapPlan.afterSplash(signedIn = false)
		val loader = StakBitmapPlan.launch(signedIn = true, persona = false, firstRun = true, pending = all).let { it.first + it.later }
		val keptBySignedOut = signedOut.filter { it in StakBitmapPlan.HOT }
		val keptByLoader = loader.filter { it in StakBitmapPlan.HOT }
		assertEquals(9_026_120L, StakBitmapPlan.afterSplash(signedIn = false).filter { it in StakBitmapPlan.HOT }.sumOf { decoded(it) })
		assertEquals(9_559_020L, keptBySignedOut.sumOf { decoded(it) })
		assertEquals(14_510_964L, keptByLoader.sumOf { decoded(it) })
		val together = (keptBySignedOut + keptByLoader).toSet()
		assertEquals(15_043_864L, together.sumOf { decoded(it) })
		assertTrue(together.sumOf { decoded(it) } <= StakBitmapPlan.HOT_BYTES)
		// What is not kept is held, with an owner that lets it go: the onboarding's pictures until the onboarding ends,
		// a loading frame until its warm-up is spent (the deck's and the stock page's here, 11,983,920 bytes).
		for (id in signedOut + loader) assertTrue(id in StakBitmapPlan.HOT || id in StakBitmapPlan.ONBOARDING || id in StakBitmapPlan.FRAMES)
		assertEquals(11_983_920L, loader.filter { it in StakBitmapPlan.FRAMES }.sumOf { decoded(it) })
	}

	@Test
	fun theLoaderPreparesWhatASignedInSplashDoes() {
		// A3 c (lead ruling, finish brief 5e, 2026-11-22: "06 Preparing deck queues what a signed-in start prepares after
		// its splash (Home's and the deck's pictures), so the new account's first Home and first Discover open decode
		// nothing on the main thread"): StakNavHost's loader page asks for the splash's own plan, for the account 09's
		// Proceed has just made - signed in, not the persona, its first run pending, every warm-up still to come.
		val plan = StakBitmapPlan.launch(signedIn = true, persona = false, firstRun = true, pending = all)
		// Home first, and handed to the GPU ahead: its two pieces of art. A first-run Home shows no Home · Loading (X7).
		assertEquals(listOf(R.drawable.home_caution_glass, R.drawable.home_banner_illustration), plan.first)
		// Then the first Discover open - Deck · Loading, the two slabs, the three card arts - and the stock page's.
		assertEquals(
			listOf(
				R.drawable.sk_deck, R.drawable.sk_deck_tabbar, R.drawable.disc_peek_top, R.drawable.disc_peek_mid,
				R.drawable.disc_card_nvda, R.drawable.disc_card_aapl, R.drawable.disc_card_googl,
				R.drawable.sk_stock, R.drawable.sd_chart_line,
			),
			plan.later,
		)
		// None of the onboarding's own (they leave when the loader does) and none of the persona's art.
		val personaArt = setOf(R.drawable.ms_chart_line, R.drawable.ms_donut, R.drawable.sim_chart_line, R.drawable.sim_donut)
		assertTrue((plan.first + plan.later).none { it in StakBitmapPlan.ONBOARDING || it in personaArt })
		// The three arts a signed-out start prepared for 03 Practice (A3 a) are in it too: the cache has them by now, and
		// what it has is not decoded again.
		assertTrue(StakBitmapPlan.afterSplash(signedIn = false).filter { it in StakBitmapPlan.HOT }.all { it in plan.later })
	}

	@Test
	fun aSignedOutStartPreparesTheOnboardingAfterTheSplash() {
		// Z8 (lead ruling, finish brief 5d): the splash's own plan is unchanged - signed out, the watermark and nothing
		// else, so its hold never waits for the onboarding's pictures ...
		val splash = StakBitmapPlan.launch(signedIn = false, persona = false, firstRun = false, pending = all)
		assertTrue((splash.first + splash.later).none { it in StakBitmapPlan.ONBOARDING })
		// ... which come once it has gone, in the order the onboarding asks: 01 Welcome's hero, then 03 Practice's slabs -
		// and, since A3 a (lead ruling, finish brief 5e, 2026-11-22), 03 Practice's three card arts in the order it draws
		// them: the front card's and the next card's at the push, the third at the first swipe.
		assertEquals(
			listOf(
				R.drawable.intro_hero_box, R.drawable.tutorial_card_googl, R.drawable.tutorial_card_aapl,
				R.drawable.disc_card_nvda, R.drawable.disc_card_aapl, R.drawable.disc_card_googl,
			),
			StakBitmapPlan.afterSplash(signedIn = false),
		)
		// The first three are the onboarding's own, held until it ends; the arts are kept pictures (the deck draws the same
		// cards), so nothing has to let them go.
		val arts = listOf(R.drawable.disc_card_nvda, R.drawable.disc_card_aapl, R.drawable.disc_card_googl)
		assertEquals(StakBitmapPlan.ONBOARDING, StakBitmapPlan.afterSplash(signedIn = false).filter { it !in StakBitmapPlan.HOT }.toSet())
		assertEquals(arts, StakBitmapPlan.afterSplash(signedIn = false).filter { it in StakBitmapPlan.HOT })
		// Every one has an owner: held for the onboarding, or kept in the LRU.
		for (id in StakBitmapPlan.afterSplash(signedIn = false)) assertTrue(id in StakBitmapPlan.ONBOARDING || id in StakBitmapPlan.HOT)
		// A start that is signed in prepares none of them.
		assertEquals(emptyList<Int>(), StakBitmapPlan.afterSplash(signedIn = true))
		for (persona in listOf(true, false)) for (firstRun in listOf(true, false)) {
			val plan = StakBitmapPlan.launch(signedIn = true, persona = persona, firstRun = firstRun, pending = all)
			assertTrue((plan.first + plan.later).none { it in StakBitmapPlan.ONBOARDING })
		}
		// They are held, not kept: 15,868,404 bytes decoded would not fit the kept set's budget beside it. So they have an
		// owner that lets them go - the onboarding's end - and belong to neither other class.
		val bytes = StakBitmapPlan.ONBOARDING.sumOf { id -> png(id).let { it.width.toLong() * it.height * 4 } }
		assertEquals(15_868_404L, bytes)
		assertTrue(23_466_344L + bytes > StakBitmapPlan.HOT_BYTES)
		assertTrue(StakBitmapPlan.ONBOARDING.none { it in StakBitmapPlan.HOT || it in StakBitmapPlan.FRAMES })
	}

	@Test
	fun theOnboardingsPicturesLeaveWhenItEnds() {
		// Z8: "drop them from the cache when the onboarding ends" - signed in, and 06 Preparing deck (the loader after 09's
		// Proceed, which draws the hero once more) no longer up.
		assertFalse(StakBitmapPlan.onboardingOver(signedIn = false, loaderUp = false))
		assertFalse(StakBitmapPlan.onboardingOver(signedIn = false, loaderUp = true))
		// Proceed has signed the new account in; the loader still draws the hero.
		assertFalse(StakBitmapPlan.onboardingOver(signedIn = true, loaderUp = true))
		// Home after the loader - or Home after a Sign in that left the onboarding.
		assertTrue(StakBitmapPlan.onboardingOver(signedIn = true, loaderUp = false))
	}

	@Test
	fun theNewsTabPreparesTheArticlePoster() {
		// Z8: "Prepare the article poster off the main thread when the News tab first opens" - the one bundled poster, kept
		// from then on; the splash does not prepare it for any launch.
		assertEquals(listOf(R.drawable.news_hero_phone), StakBitmapPlan.NEWS)
		assertTrue(StakBitmapPlan.NEWS.all { it in StakBitmapPlan.HOT })
		for (signedIn in listOf(true, false)) for (persona in listOf(true, false)) for (firstRun in listOf(true, false)) {
			val plan = StakBitmapPlan.launch(signedIn, persona, firstRun, all)
			assertTrue((plan.first + plan.later).none { it in StakBitmapPlan.NEWS })
		}
	}

	@Test
	fun theCacheIsLetGoOnlyWhenABackgroundedAppIsAskedForMemory() {
		// Z9 (lead ruling, finish brief 5d): onTrimMemory(level >= TRIM_MEMORY_BACKGROUND) lets the cache go ...
		assertEquals(40, android.content.ComponentCallbacks2.TRIM_MEMORY_BACKGROUND)
		for (level in listOf(40, 60, 80)) assertTrue("level $level", StakBitmapPlan.releasesOn(level))
		// ... a plain move to the background (TRIM_MEMORY_UI_HIDDEN, 20) keeps it, as do the levels of a running app
		// (5, 10, 15) and anything short of BACKGROUND.
		assertEquals(20, android.content.ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN)
		for (level in listOf(0, 5, 10, 15, 20, 39)) assertFalse("level $level", StakBitmapPlan.releasesOn(level))
	}

	@Test
	fun everyCachedPictureIsAPngBothDecodersReadAlike() {
		// The cache decodes with BitmapFactory (no density scaling); painterResource went through Resources' drawable
		// decoder. For a nodpi, 8-bit RGB or RGBA PNG without an embedded ICC profile both give the same ARGB_8888
		// premultiplied sRGB bitmap - no other file of the name in another density folder, no 16-bit depth (F16), no
		// profile to convert. A picture that breaks this must not join the cache. The onboarding's held pictures and the
		// article poster (Z8, finish brief 5d) are checked with the rest.
		val res = resFolder()
		assertTrue(R.drawable.news_hero_phone in StakBitmapPlan.HOT)
		for (id in StakBitmapPlan.HOT + StakBitmapPlan.FRAMES + StakBitmapPlan.ONBOARDING) {
			val name = nameOf(id)
			val files = res.listFiles { f -> f.isDirectory && f.name.startsWith("drawable") }!!
				.flatMap { dir -> dir.listFiles { f -> f.nameWithoutExtension == name }!!.toList() }
			assertEquals(name, listOf("drawable-nodpi/$name.png"), files.map { it.parentFile!!.name + "/" + it.name })
			val png = png(id)
			assertEquals(name, 8, png.bitDepth)
			assertTrue(name, png.colorType == 2 || png.colorType == 6)
			assertFalse(name, "iCCP" in png.chunks)
		}
	}

	private class Png(val width: Int, val height: Int, val bitDepth: Int, val colorType: Int, val chunks: Set<String>)

	private fun png(id: Int): Png {
		val bytes = File(resFolder(), "drawable-nodpi/${nameOf(id)}.png").readBytes()
		val signature = byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)
		assertTrue(nameOf(id), bytes.copyOfRange(0, 8).contentEquals(signature))
		fun int(at: Int): Int = ((bytes[at].toInt() and 0xFF) shl 24) or ((bytes[at + 1].toInt() and 0xFF) shl 16) or
			((bytes[at + 2].toInt() and 0xFF) shl 8) or (bytes[at + 3].toInt() and 0xFF)
		val chunks = mutableSetOf<String>()
		var at = 8
		while (at + 8 <= bytes.size) {
			val length = int(at)
			chunks += String(bytes, at + 4, 4, Charsets.ISO_8859_1)
			at += 12 + length
		}
		// IHDR is the first chunk: width, height, bit depth, colour type.
		return Png(width = int(16), height = int(20), bitDepth = bytes[24].toInt(), colorType = bytes[25].toInt(), chunks = chunks)
	}

	/** The drawable's resource name, from the app's own R class. */
	private fun nameOf(id: Int): String = R.drawable::class.java.fields.first { it.getInt(null) == id }.name

	/** The module's res folder: the test runs in android/app (Gradle), or in android/ from an IDE. */
	private fun resFolder(): File = listOf(File("src/main/res"), File("app/src/main/res")).first { it.isDirectory }
}
