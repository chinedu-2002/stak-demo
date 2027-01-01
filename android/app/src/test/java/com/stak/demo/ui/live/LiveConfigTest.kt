package com.stak.demo.ui.live

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The live config file's fields as the app uses them (design 10.1): without an API key the app stays as it is today. */
class LiveConfigTest {
	@Test
	fun noKeyMeansNoLiveMode() {
		assertNull(LiveConfig.from(null, "project", "project.firebaseapp.com", "http://10.0.2.2:3001"))
		assertNull(LiveConfig.from("   ", "project", "project.firebaseapp.com", "http://10.0.2.2:3001"))
	}

	@Test
	fun theFieldsAreTrimmedAndTheOriginLosesItsSlash() {
		val values = LiveConfig.from(" test-key ", " project ", " project.firebaseapp.com ", " http://10.0.2.2:3001// ")!!
		assertEquals("test-key", values.firebaseApiKey)
		assertEquals("project", values.firebaseProjectId)
		assertEquals("project.firebaseapp.com", values.firebaseAuthDomain)
		assertEquals("http://10.0.2.2:3001", values.apiBaseUrl)
		// A file without the API origin keeps the sign-in parts; the league calls then find no API.
		assertEquals("", LiveConfig.from("test-key", null, null, null)!!.apiBaseUrl)
	}
}
