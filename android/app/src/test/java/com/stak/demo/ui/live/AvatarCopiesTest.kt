package com.stak.demo.ui.live

import com.stak.demo.ui.onboarding.AvatarCopyBook
import com.stak.demo.ui.onboarding.prunesOnDispose
import com.stak.demo.ui.onboarding.unsavedPhoto
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Round 5, step 5f (item F-A3, finish brief 5f; the lead's yes to step 5e's question: "A photo picked in Edit profile
 * must survive the lock gate"): the book of picked-photo copies. With a screen lock the picker stops the app, the return
 * raises the lock gate, and once the gate is up Edit profile leaves the composition; the copy used to run in the page's
 * own scope and was cancelled there. Now it runs in StakRoot's scope and its result waits in this book under the page's
 * saved key until the page takes it. The copy itself, the coroutine and the files are not on the JVM; the book's rules
 * are, with a plain map where the app keeps Compose state. What a phone shows is walk 7's to see, with a PIN set. It sits
 * beside the live tests because this is the app's one JVM test folder.
 */
class AvatarCopiesTest {
	private fun book() = AvatarCopyBook(mutableMapOf())

	@Test
	fun aPickIsOutFromThePickUntilThePageTakesIt() {
		val book = book()
		assertFalse(book.pending("edit"))
		val gen = book.begin("edit")
		// Still being made: Save waits (copying), and no result yet.
		assertTrue(book.pending("edit"))
		assertNull(book.pick("edit")?.landed)
		assertTrue(book.land("edit", gen, "file:///avatar_1.jpg"))
		// Landed, not yet taken: still out, so Save still waits and the dispose prune keeps the file.
		assertTrue(book.pending("edit"))
		assertEquals("file:///avatar_1.jpg", book.pick("edit")?.landed)
		book.take("edit", gen)
		assertFalse(book.pending("edit"))
		assertNull(book.pick("edit"))
	}

	@Test
	fun aCopyThatLandsUnderTheLockGateWaitsForThePage() {
		// The page asks for a copy, the gate goes up and the page leaves the composition - the book is untouched by that -
		// the copy lands meanwhile, and the unlock composes the page again: it finds its result under its saved key.
		val book = book()
		val key = "edit-page-key"
		val gen = book.begin(key)
		assertTrue(book.land(key, gen, "file:///avatar_2.jpg"))
		val found = book.pick(key)
		assertEquals(gen, found?.gen)
		assertEquals("file:///avatar_2.jpg", found?.landed)
		book.take(key, gen)
		assertFalse(book.pending(key))
		// The copy may also still be running when the page comes back: it is still out, and lands for the page then.
		val again = book.begin(key)
		assertTrue(book.pending(key))
		assertTrue(book.land(key, again, "file:///avatar_3.jpg"))
		assertEquals("file:///avatar_3.jpg", book.pick(key)?.landed)
	}

	@Test
	fun aLaterPickSupersedesAnUnfinishedOne() {
		// Codex review, PR #166: the last pick always wins; the older copy is refused and its caller deletes it.
		val book = book()
		val first = book.begin("edit")
		val second = book.begin("edit")
		assertFalse(book.land("edit", first, "file:///avatar_old.jpg"))
		assertNull(book.pick("edit")?.landed)
		assertTrue(book.land("edit", second, "file:///avatar_new.jpg"))
		assertEquals("file:///avatar_new.jpg", book.pick("edit")?.landed)
		// A landed pick lands once.
		assertFalse(book.land("edit", second, "file:///avatar_again.jpg"))
		assertEquals("file:///avatar_new.jpg", book.pick("edit")?.landed)
	}

	@Test
	fun leavingForGoodDropsThePick() {
		// The page's Back discards the unsaved pick: a copy still being made is refused as it lands (and deletes itself).
		val book = book()
		val gen = book.begin("setup")
		book.drop("setup")
		assertFalse(book.pending("setup"))
		assertFalse(book.land("setup", gen, "file:///avatar_4.jpg"))
		assertFalse(book.pending("setup"))
	}

	@Test
	fun aCancelledCopyLeavesNothingWaiting() {
		// Its scope cancelled (the activity recreated): the pick goes, so Save and Back are the page's own again.
		val book = book()
		val gen = book.begin("edit")
		book.abandon("edit", gen)
		assertFalse(book.pending("edit"))
		// A copy that landed is not abandoned: its result still waits for the page.
		val landed = book.begin("edit")
		book.land("edit", landed, "file:///avatar_5.jpg")
		book.abandon("edit", landed)
		assertTrue(book.pending("edit"))
		book.take("edit", landed)
		// An older copy ending never takes a newer pick with it.
		val old = book.begin("edit")
		val newer = book.begin("edit")
		book.abandon("edit", old)
		assertTrue(book.pending("edit"))
		assertEquals(newer, book.pick("edit")?.gen)
	}

	@Test
	fun takingAStaleResultKeepsTheNewerPick() {
		val book = book()
		val first = book.begin("edit")
		book.land("edit", first, "file:///avatar_6.jpg")
		val second = book.begin("edit")
		book.take("edit", first)
		assertTrue(book.pending("edit"))
		assertEquals(second, book.pick("edit")?.gen)
	}

	@Test
	fun theDisposePruneNeverDeletesACopyBeingMadeOrAResultWaiting() {
		// Z15's prune at dispose reads `copying` from the book as the page goes: while a pick is out it never prunes, even
		// on a page that shows the account's own photo - the copy being made, or landed and not yet taken, is not the
		// account's and would be deleted with every other copy.
		val book = book()
		val kept = "file:///avatar_kept.jpg"
		val gen = book.begin("edit")
		assertFalse(prunesOnDispose(shown = kept, kept = kept, copying = book.pending("edit")))
		book.land("edit", gen, "file:///avatar_7.jpg")
		assertFalse(prunesOnDispose(shown = kept, kept = kept, copying = book.pending("edit")))
		// And the system Back is the page's own meanwhile (M2's photo guard), so leaving discards the pick.
		assertTrue(unsavedPhoto(shown = kept, kept = kept, copying = book.pending("edit")))
		// Taken into the photo it is an unsaved pick - still no prune; only a clean page prunes.
		book.take("edit", gen)
		assertFalse(prunesOnDispose(shown = "file:///avatar_7.jpg", kept = kept, copying = book.pending("edit")))
		assertTrue(prunesOnDispose(shown = kept, kept = kept, copying = book.pending("edit")))
	}

	@Test
	fun twoPagesPicksDoNotMix() {
		val book = book()
		val edit = book.begin("edit")
		val setup = book.begin("setup")
		assertTrue(book.land("setup", setup, "file:///avatar_8.jpg"))
		assertNull(book.pick("edit")?.landed)
		assertFalse(book.land("setup", edit, "file:///avatar_9.jpg"))
		book.drop("edit")
		assertTrue(book.pending("setup"))
	}
}
