package com.stak.demo.ui.live

import android.content.Context

/**
 * The shared league's live switch (owner, 2026-11-16: "in live it should show user where they rank and they can see
 * other user where rank as well" and "it should same on website and on app"; design 10.1). The app is live only when
 * the git-ignored file app/src/main/assets/stak_live.json is in the APK with a Firebase web API key:
 * { "firebaseApiKey", "firebaseProjectId", "firebaseAuthDomain", "apiBaseUrl" }, written from frontend/.env
 * (android/.gitignore lists it; README, Live mode). Without the file every live path stays off and the app runs
 * exactly as before. Nothing of it is in source, and nothing here logs it. Read once, by Session.init.
 * Mirrors ios Live/LiveConfig.swift.
 */
object LiveConfig {
	private const val FILE = "stak_live.json"

	class Values(
		val firebaseApiKey: String,
		val firebaseProjectId: String,
		val firebaseAuthDomain: String,
		/** The STAK API's origin with no trailing slash ("http://10.0.2.2:3001" is the emulator's view of the laptop's backend). */
		val apiBaseUrl: String,
	)

	/** Null = no file, or one without an API key. */
	var values: Values? = null
		private set
	private var read = false

	/** Every live path asks this first. */
	val available: Boolean get() = values != null

	/** The website's Firebase web API key: it names the project, it is not a secret, and it still stays out of source. */
	val apiKey: String get() = values?.firebaseApiKey.orEmpty()

	/** The league API's origin (design 9.0); "" without the file. */
	val apiBase: String get() = values?.apiBaseUrl.orEmpty()

	fun init(context: Context) {
		if (read) return
		read = true
		// No file is the normal case: today's app.
		val text = try {
			context.applicationContext.assets.open(FILE).bufferedReader(Charsets.UTF_8).use { it.readText() }
		} catch (e: java.io.IOException) {
			return
		}
		val root = JsonTree.obj(text) ?: return
		values = from(root.str("firebaseApiKey"), root.str("firebaseProjectId"), root.str("firebaseAuthDomain"), root.str("apiBaseUrl"))
	}

	/** The file's fields as the app uses them: trimmed, the API origin without a trailing slash; null without a key. */
	internal fun from(apiKey: String?, projectId: String?, authDomain: String?, apiBaseUrl: String?): Values? {
		val key = apiKey?.trim().orEmpty()
		if (key.isEmpty()) return null
		return Values(
			firebaseApiKey = key,
			firebaseProjectId = projectId?.trim().orEmpty(),
			firebaseAuthDomain = authDomain?.trim().orEmpty(),
			apiBaseUrl = apiBaseUrl?.trim().orEmpty().trimEnd('/'),
		)
	}
}
