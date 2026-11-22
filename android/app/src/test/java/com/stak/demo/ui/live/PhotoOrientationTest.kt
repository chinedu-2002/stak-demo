package com.stak.demo.ui.live

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Which way up a picked photo is (review, 2026-11-16): the upload turns the pixels by the file's EXIF orientation,
 * because the platform decoder ignores it and the server only strips it. The files here are hand-built heads - the
 * markers a camera writes before the picture data - in both byte orders; no image is decoded.
 */
class PhotoOrientationTest {
	/** Start of image. */
	private val soi = bytes(0xFF, 0xD8)

	/** The JFIF block most files open with (APP0, 16 bytes of payload and length). */
	private val jfif = bytes(0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00)

	/** The picture data begins: nothing after it is read. */
	private val sos = bytes(0xFF, 0xDA, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3F, 0x00)

	private fun bytes(vararg values: Int): ByteArray = ByteArray(values.size) { values[it].toByte() }

	private fun u16(value: Int, little: Boolean): ByteArray =
		if (little) bytes(value and 0xFF, (value shr 8) and 0xFF) else bytes((value shr 8) and 0xFF, value and 0xFF)

	private fun u32(value: Int, little: Boolean): ByteArray =
		if (little) u16(value and 0xFFFF, true) + u16((value shr 16) and 0xFFFF, true) else u16((value shr 16) and 0xFFFF, false) + u16(value and 0xFFFF, false)

	/** One directory entry: tag, type, count, then the value in the first bytes of its four-byte field. */
	private fun entry(tag: Int, type: Int, count: Int, value: Int, little: Boolean): ByteArray {
		val field = if (type == 3) u16(value, little) + bytes(0, 0) else u32(value, little)
		return u16(tag, little) + u16(type, little) + u32(count, little) + field
	}

	/** An APP1 "Exif" block whose first directory holds `entries`. */
	private fun exif(little: Boolean, vararg entries: ByteArray): ByteArray {
		val order = if (little) bytes(0x49, 0x49) else bytes(0x4D, 0x4D)
		var directory = u16(entries.size, little)
		entries.forEach { directory += it }
		val tiff = order + u16(42, little) + u32(8, little) + directory + u32(0, little)
		val payload = bytes(0x45, 0x78, 0x69, 0x66, 0x00, 0x00) + tiff
		return bytes(0xFF, 0xE1) + u16(payload.size + 2, false) + payload
	}

	private fun orientation(value: Int, little: Boolean, type: Int = 3): ByteArray = entry(0x0112, type, 1, value, little)

	@Test
	fun aPortraitShotStoredSidewaysSaysHowToTurnIt() {
		// The usual camera file: little-endian EXIF straight after the start marker, orientation 6 (turn 90 clockwise).
		assertEquals(6, PhotoOrientation.of(soi + exif(true, orientation(6, true)) + sos))
		// The other byte order, behind a JFIF block.
		assertEquals(8, PhotoOrientation.of(soi + jfif + exif(false, orientation(8, false)) + sos))
		assertEquals(3, PhotoOrientation.of(soi + exif(false, orientation(3, false)) + sos))
	}

	@Test
	fun theOrientationIsFoundAmongOtherEntries() {
		// Make (0x010F) and Model (0x0110) before it, the resolution unit (0x0128) after it.
		val little = true
		val head = soi + jfif + exif(little, entry(0x010F, 2, 1, 0x41, little), entry(0x0110, 2, 1, 0x42, little), orientation(6, little), entry(0x0128, 3, 1, 2, little)) + sos
		assertEquals(6, PhotoOrientation.of(head))
	}

	@Test
	fun aLongValueIsReadToo() {
		assertEquals(6, PhotoOrientation.of(soi + exif(true, orientation(6, true, type = 4)) + sos))
		assertEquals(8, PhotoOrientation.of(soi + exif(false, orientation(8, false, type = 4)) + sos))
	}

	@Test
	fun anXmpBlockIsNotTheExifBlock() {
		// XMP shares the APP1 marker: "http://ns.adobe.com/xap/1.0/" and a zero byte.
		val text = "http://ns.adobe.com/xap/1.0/".toByteArray(Charsets.US_ASCII) + bytes(0x00, 0x3C, 0x78, 0x3E)
		val xmp = bytes(0xFF, 0xE1) + u16(text.size + 2, false) + text
		assertEquals(6, PhotoOrientation.of(soi + xmp + exif(true, orientation(6, true)) + sos))
		assertEquals(PhotoOrientation.NORMAL, PhotoOrientation.of(soi + xmp + sos))
	}

	@Test
	fun fillBytesBeforeAMarkerAreSkipped() {
		assertEquals(6, PhotoOrientation.of(soi + bytes(0xFF, 0xFF) + exif(true, orientation(6, true)) + sos))
	}

	@Test
	fun aPictureWithNoNoteStandsAsItIs() {
		// No EXIF block before the picture data.
		assertEquals(PhotoOrientation.NORMAL, PhotoOrientation.of(soi + jfif + sos))
		// An EXIF block with no orientation entry.
		assertEquals(PhotoOrientation.NORMAL, PhotoOrientation.of(soi + exif(true, entry(0x010F, 2, 1, 0x41, true)) + sos))
		// An EXIF block after the picture data began is never reached.
		assertEquals(PhotoOrientation.NORMAL, PhotoOrientation.of(soi + sos + exif(true, orientation(6, true))))
		// Orientation 1 is upright.
		assertEquals(1, PhotoOrientation.of(soi + exif(true, orientation(1, true)) + sos))
	}

	@Test
	fun whatIsNoJpegOrCannotBeReadStandsAsItIs() {
		assertEquals(PhotoOrientation.NORMAL, PhotoOrientation.of(ByteArray(0)))
		assertEquals(PhotoOrientation.NORMAL, PhotoOrientation.of(soi))
		// A PNG's signature.
		assertEquals(PhotoOrientation.NORMAL, PhotoOrientation.of(bytes(0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D)))
		// Values EXIF does not define, and a count that is not one.
		assertEquals(PhotoOrientation.NORMAL, PhotoOrientation.of(soi + exif(true, orientation(0, true)) + sos))
		assertEquals(PhotoOrientation.NORMAL, PhotoOrientation.of(soi + exif(true, orientation(9, true)) + sos))
		assertEquals(PhotoOrientation.NORMAL, PhotoOrientation.of(soi + exif(true, entry(0x0112, 3, 2, 6, true)) + sos))
		// A type that holds no orientation (ASCII).
		assertEquals(PhotoOrientation.NORMAL, PhotoOrientation.of(soi + exif(true, entry(0x0112, 2, 1, 6, true)) + sos))
	}

	@Test
	fun aBlockCutShortIsNeverReadPastItsEnd() {
		val whole = soi + exif(true, orientation(6, true)) + sos
		// Every shorter head of the same file: no crash, and never a wrong turn.
		for (size in 0 until whole.size) {
			val got = PhotoOrientation.of(whole.copyOf(size))
			assertTrue("head of $size bytes read $got", got == PhotoOrientation.NORMAL || got == 6)
		}
		// A directory that claims more entries than the block holds, and an offset pointing past the block.
		val little = true
		val order = bytes(0x49, 0x49)
		val tooMany = order + u16(42, little) + u32(8, little) + u16(200, little) + entry(0x010F, 2, 1, 0x41, little)
		val farAway = order + u16(42, little) + u32(0x7FFFFFF0, little) + u16(1, little) + orientation(6, little)
		for (tiff in listOf(tooMany, farAway)) {
			val payload = bytes(0x45, 0x78, 0x69, 0x66, 0x00, 0x00) + tiff
			val block = bytes(0xFF, 0xE1) + u16(payload.size + 2, false) + payload
			assertEquals(PhotoOrientation.NORMAL, PhotoOrientation.of(soi + block + sos))
		}
		// Neither byte-order mark, and a wrong TIFF number.
		val noOrder = bytes(0x45, 0x78, 0x69, 0x66, 0x00, 0x00) + bytes(0x00, 0x00) + u16(42, little) + u32(8, little) + u16(1, little) + orientation(6, little)
		val wrongMagic = bytes(0x45, 0x78, 0x69, 0x66, 0x00, 0x00) + order + u16(43, little) + u32(8, little) + u16(1, little) + orientation(6, little)
		for (payload in listOf(noOrder, wrongMagic)) {
			val block = bytes(0xFF, 0xE1) + u16(payload.size + 2, false) + payload
			assertEquals(PhotoOrientation.NORMAL, PhotoOrientation.of(soi + block + sos))
		}
	}

	@Test
	fun eachOrientationHasItsTurn() {
		// 1 stands; values outside 1..8 are treated as standing.
		assertNull(PhotoOrientation.turn(1))
		assertNull(PhotoOrientation.turn(0))
		assertNull(PhotoOrientation.turn(9))
		// EXIF's table: 3 = upside down, 6 = a quarter turn clockwise, 8 = a quarter turn the other way.
		val expected = mapOf(2 to (0 to true), 3 to (180 to false), 4 to (180 to true), 5 to (90 to true), 6 to (90 to false), 7 to (270 to true), 8 to (270 to false))
		for ((orientation, want) in expected) {
			val turn = PhotoOrientation.turn(orientation)
			assertNotNull("orientation $orientation", turn)
			assertEquals("orientation $orientation", want.first, turn?.degrees)
			assertEquals("orientation $orientation", want.second, turn?.mirrored)
		}
		// The plain turns mirror nothing.
		assertFalse(PhotoOrientation.turn(6)?.mirrored ?: true)
	}

	@Test
	fun theHeadHoldsAWholeExifBlock() {
		// One APP1 block is at most 65,535 bytes; the head read for it leaves room for the markers before it.
		assertTrue(PhotoOrientation.HEAD_BYTES >= 2 + 18 + 65_535 + 2)
	}
}
