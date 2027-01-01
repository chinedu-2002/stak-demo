package com.stak.demo.ui.onboarding

import android.graphics.BitmapFactory
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.foundation.text.BasicTextField
import com.stak.demo.ui.capitalizeWords
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.stak.demo.ui.theme.Geist
import com.stak.demo.ui.theme.Sora
import com.stak.demo.ui.theme.StakColors
import kotlinx.coroutines.launch
import java.io.File

private const val NAME_MAX = 20

/**
 * Onboarding · 09 Profile setup — Figma node 1:793 (CHINEDU file,
 * "STEP · LAST ONE").
 *
 * Final onboarding step: 96dp #242b3d avatar circle with the teal ring
 * and the display-name initial, "Add a photo" link, the DISPLAY NAME
 * input card with its live "n / 20" counter, and the gradient
 * "Proceed to home" CTA.
 */
@Composable
fun ProfileSetupScreen(
	onBack: () -> Unit,
	onProceed: () -> Unit,
	editing: Boolean = false,
	// F-A1 with R1 (lead, finish brief 5f, 2026-12-12): may the back circle act now - is this page the top entry, not
	// resting after a pop? Asked before it discards anything; its system Back (the BackHandler below) does not ask.
	mayPop: () -> Boolean = { true },
	// F-A3 (lead, finish brief 5f): where a picked photo is copied - a scope that outlives the page (the NavHost passes
	// StakRoot's), so the page leaving the composition does not cancel the copy (AvatarCopies).
	copyScope: kotlinx.coroutines.CoroutineScope = rememberCoroutineScope(),
) {
	val u = figmaUnit()
	// `editing`: the same frame serves as the Profile hub's edit page (its own copy
	// promises "You can change this anytime in Profile."; user, 2026-09-07) - it
	// arrives with the account's name and photo and saves in place.
	// The frame arrives with "Nedu" typed (avatar "N", counter 4 / 20) - user, 2026-09-04 (CHINEDU 01 · Onboarding 1:793): the exact frame wins.
	// Product audit (2026-09-05): a real first run starts with an empty name
	// (the frame's "Nedu" was authored demo state) and Proceed waits for one.
	var name by rememberSaveable { mutableStateOf(if (editing) com.stak.demo.ui.UserProfile.displayName.ifBlank { com.stak.demo.ui.UserProfile.greetingName } else "") }
	// User's motion (2026-08-21): Add a photo opens the system gallery and
	// the chosen image becomes the avatar. The photo picker carries its own
	// permission flow, so no runtime permission is requested by the app.
	var photoUri by rememberSaveable { mutableStateOf(if (editing) com.stak.demo.ui.UserProfile.photoUri else null) }
	val context = LocalContext.current
	// Proceed waits for the avatar copy (Codex review, PR #166): leaving the screen
	// mid-copy would cancel it and persist a null photo.
	// F-A3 (lead, finish brief 5f; step 5e's review): the copy runs in [copyScope] and its result waits in AvatarCopies under
	// this page's own key, kept with the page's saved state, until the page takes it into its photo - at once while the
	// page is composed, or when it is composed again after a page over it has gone. `copying` reads that book: a pick is
	// out - its copy still being made, or landed and not yet taken.
	val pickKey = rememberSaveable { java.util.UUID.randomUUID().toString() }
	val copying = AvatarCopies.pending(pickKey)
	val landed = AvatarCopies.pick(pickKey)
	androidx.compose.runtime.LaunchedEffect(landed) {
		val ready = landed ?: return@LaunchedEffect
		val shown = ready.landed ?: return@LaunchedEffect
		// A pick that replaces an unsaved pick drops the earlier copy at once.
		val previous = photoUri
		photoUri = shown
		if (previous != null && previous != com.stak.demo.ui.UserProfile.photoUri) deleteAvatarFile(previous)
		AvatarCopies.take(pickKey, ready.gen)
	}
	// Decoded off the main thread - a large gallery image decoded inside
	// composition can freeze the first frame after picking (audit 2026-08-25).
	// remember + LaunchedEffect rather than produceState (audit 2026-09-04):
	// same semantics (state survives recomposition, a new photoUri cancels
	// the previous decode and starts another), but the
	// ProduceStateDoesNotAssignValue lint check could not see the
	// assignment made after the suspend call and kept the quality gate red.
	var avatar by androidx.compose.runtime.remember { androidx.compose.runtime.mutableStateOf<android.graphics.Bitmap?>(null) }
	androidx.compose.runtime.LaunchedEffect(photoUri) {
		avatar = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
			photoUri?.let { stored ->
				runCatching {
					val uri = Uri.parse(stored)
					val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
					context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
					val opts = BitmapFactory.Options().apply {
						inSampleSize = maxOf(1, minOf(bounds.outWidth, bounds.outHeight) / 512)
					}
					val decoded = context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, opts) }
					// A camera often stores a portrait shot as sideways pixels with an EXIF note saying how to turn it. The
					// decoder above does not read the note, so this preview lay on its side while Home and the Profile hub
					// (their image loader reads it) showed the same photo upright. Turned by the upload's own helper
					// (finish brief 2, A11, 2026-11-16); a file that cannot be read once more keeps its pixels as decoded.
					decoded?.let { pixels -> runCatching { com.stak.demo.ui.live.League.upright(context.contentResolver, uri, pixels) }.getOrDefault(pixels) }
				}.getOrNull()
			}
		}
	}
	val pickPhoto = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
		if (uri == null) return@rememberLauncherForActivityResult
		// The picker's read grant is temporary while Session persists the URI
		// for later launches (Codex review, PR #166): keep an app-owned copy
		// and store THAT, so the avatar survives a reboot. The picker URI is
		// the fallback when the copy fails.
		// A second pick before the first copy finished supersedes it (Codex review, PR #166): the
		// older coroutine deletes its own copy and touches no state, so the last pick always wins.
		// F-A3: both rules now live in AvatarCopies (start, land), and the copy runs in [copyScope].
		AvatarCopies.start(pickKey, copyScope, fallback = uri.toString()) { copyAvatar(context, uri) }
	}
	// Leaving without saving (back circle or system back) discards the unsaved
	// copies; only the photo the account already keeps survives (review 2026-09-07).
	// F-A3: a pick still out goes with them - a copy still being made deletes itself as it lands.
	val leave: () -> Unit = {
		AvatarCopies.drop(pickKey)
		pruneAvatars(context, keep = com.stak.demo.ui.UserProfile.photoUri)
		onBack()
	}
	// M2 (owner, 2026-11-21: "All of them", option 12 "Back follows your finger"; finish brief 5): system Back is taken
	// here only while a picked photo is unsaved, or still being copied - then it discards it as before. Otherwise the
	// NavHost takes Back, and the page follows the thumb (predictive back). The back circle discards on every tap.
	androidx.activity.compose.BackHandler(enabled = unsavedPhoto(photoUri, com.stak.demo.ui.UserProfile.photoUri, copying), onBack = leave)
	// Z15 (lead ruling, finish brief 5d, 2026-11-22): every way out prunes again. Since M2 a system Back from a page with
	// no unsaved photo is the NavHost's and never reaches `leave`, so the avatar copies an earlier, killed session had
	// left were no longer pruned on that way out. The page prunes them as it leaves the composition instead - while it
	// has no unsaved photo (prunesOnDispose): the other ways out have pruned by then (`leave`, Proceed), and a page that
	// only leaves the composition for a while with a pick still unsaved - the activity recreated, as it can be while
	// the photo picker is up - keeps the copy its saved state names. The values are read as it goes, not as last composed.
	// F-A3 (finish brief 5f): "copying" is read from AvatarCopies as the page goes, so a copy still being made, or a result
	// waiting for the page, keeps its files.
	androidx.compose.runtime.DisposableEffect(Unit) {
		onDispose {
			if (prunesOnDispose(photoUri, com.stak.demo.ui.UserProfile.photoUri, AvatarCopies.pending(pickKey))) pruneAvatars(context, keep = com.stak.demo.ui.UserProfile.photoUri)
		}
	}

	Artboard(modifier = Modifier.background(StakColors.Bg)) {
		Row(modifier = Modifier.fillMaxWidth().padding(horizontal = (20 * u).dp).padding(top = (10 * u).dp, bottom = (4 * u).dp)) {
			// F-A1 with R1 (2026-12-12): the circle acts only when it may - asked before it discards the picked photo.
			AuthBackCircle(onClick = { if (mayPop()) leave() })
		}
		OnboardingKicker(text = if (editing) "PROFILE" else "STEP · LAST ONE")

		Column(
			verticalArrangement = Arrangement.spacedBy((18 * u).dp),
			modifier = Modifier
				.weight(1f)
				.fillMaxWidth()
				.padding(horizontal = (24 * u).dp)
				.padding(top = (14 * u).dp),
		) {
			Column(verticalArrangement = Arrangement.spacedBy((12 * u).dp)) {
				Text(
					text = "Make it yours",
					style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (26 * u).sp),
					color = StakColors.TextPrimary,
				)
				Text(
					text = "Pick a name and photo. This is how you’ll show up on leaderboards.",
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp),
					color = Auth.SubtitleGray,
					modifier = Modifier.width((276 * u).dp),
				)
			}

			// Avatar — 96dp #242b3d circle, 2dp teal ring, Sora 36 initial.
			Column(
				horizontalAlignment = Alignment.CenterHorizontally,
				verticalArrangement = Arrangement.spacedBy((10 * u).dp),
				modifier = Modifier.fillMaxWidth().padding(vertical = (6 * u).dp),
			) {
				Box(
					modifier = Modifier
						.size((96 * u).dp)
						.background(Color(0xFF242B3D), CircleShape)
						.border((2 * u).dp, Auth.LinkTeal, CircleShape)
						.clip(CircleShape)
						.clickable(
							interactionSource = remember { MutableInteractionSource() },
							indication = com.stak.demo.ui.theme.PressDim,
							onClick = { pickPhoto.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
						),
					contentAlignment = Alignment.Center,
				) {
					// P1 (owner pick, 2026-11-16): the initial pops in when it appears or changes while typing (never on
					// the first composition), and a picked photo crossfades in over 200 ms EaseOut.
					val initial = name.firstOrNull()?.uppercase() ?: ""
					val initialPop = rememberPopIn(key = initial, enabled = initial.isNotBlank())
					Crossfade(targetState = avatar, animationSpec = tween(200, easing = EaseOut), label = "avatarPhoto") { bmp ->
						if (bmp != null) {
							Image(
								bitmap = bmp.asImageBitmap(),
								contentDescription = "Profile photo",
								contentScale = ContentScale.Crop,
								modifier = Modifier.size((96 * u).dp),
							)
						} else {
							Text(
								text = initial,
								style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (36 * u).sp),
								color = Color(0xFF9EADC7),
								modifier = Modifier.popIn(initialPop),
							)
						}
					}
				}
				Text(
					text = if (photoUri != null) "Change photo" else "Add a photo",
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp),
					color = Auth.LinkTeal,
					modifier = Modifier.clickable(
						interactionSource = remember { MutableInteractionSource() },
						indication = com.stak.demo.ui.theme.PressDim,
						onClick = { pickPhoto.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
					),
				)
			}

			Text(
				text = "DISPLAY NAME",
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (10 * u).sp, letterSpacing = (1.2 * u).sp),
				color = Auth.FaintText,
			)

			// Name input — #181f30 r14 card with the live "n / 20" counter.
			Row(
				verticalAlignment = Alignment.CenterVertically,
				modifier = Modifier
					.fillMaxWidth()
					.background(Auth.InputBg, RoundedCornerShape((14 * u).dp))
					.padding((16 * u).dp),
			) {
				BasicTextField(
					value = name,
					onValueChange = { name = it.take(NAME_MAX) },
					textStyle = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (14 * u).sp, color = StakColors.TextPrimary),
					singleLine = true,
					// Names start capitalized on the keyboard; whatever is typed
					// is capitalized again at save (UserProfile.capitalizeWords).
					keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(
						capitalization = androidx.compose.ui.text.input.KeyboardCapitalization.Words,
					),
					cursorBrush = SolidColor(StakColors.Accent),
					modifier = Modifier.weight(1f),
					decorationBox = { inner ->
						Box(contentAlignment = Alignment.CenterStart) {
							if (name.isEmpty()) {
								Text(
									text = "Your name",
									style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (14 * u).sp),
									color = StakColors.Muted,
								)
							}
							inner()
						}
					},
				)
				Text(
					text = "${name.length} / $NAME_MAX",
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (11 * u).sp),
					color = Auth.FaintText,
				)
			}

			// The onboarding footnote; on the edit page the user is already in Profile.
			if (!editing) {
				Text(
					text = "You can change this anytime in Profile.",
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (11 * u).sp),
					color = Auth.FaintText,
				)
			}
		}

		Column(modifier = Modifier.fillMaxWidth().padding(top = (8 * u).dp, bottom = (26 * u).dp)) {
			AuthCta(text = if (editing) "Save changes" else "Proceed to home", enabled = name.isNotBlank() && !copying, onClick = {
				com.stak.demo.ui.UserProfile.displayName = name.trim().capitalizeWords()
				com.stak.demo.ui.UserProfile.photoUri = photoUri
				pruneAvatars(context, keep = photoUri)
				// Editing saves in place; onboarding persists with the account at Proceed.
				if (editing) com.stak.demo.ui.Session.saveProfile()
				onProceed()
			})
		}
	}
}

/** Copies the picked image into app storage; its file URI, or null when the copy fails. */
internal fun copyAvatar(context: android.content.Context, uri: Uri): String? = runCatching {
	// A fresh file per pick: the hub's image loader keys its cache on the URI, so
	// rewriting one "avatar.jpg" would keep showing the previous photo.
	val file = File(context.filesDir, "avatar_${System.currentTimeMillis()}.jpg")
	context.contentResolver.openInputStream(uri)?.use { input -> file.outputStream().use { input.copyTo(it) } } ?: return null
	Uri.fromFile(file).toString()
}.getOrNull()

/** Deletes one app-owned avatar copy (a file:// URI); anything else is left alone. */
internal fun deleteAvatarFile(stored: String) {
	runCatching {
		val uri = Uri.parse(stored)
		if (uri.scheme == "file") File(uri.path ?: return).takeIf { it.name.startsWith("avatar") }?.delete()
	}
}

/**
 * Is there a picked photo that leaving would discard - one shown that the account does not keep yet, or a copy still
 * being made (M2, owner 2026-11-21; finish brief 5)? Profile setup's and Edit profile's system Back is taken only then;
 * otherwise the NavHost takes Back and the page follows the thumb.
 */
internal fun unsavedPhoto(shown: String?, kept: String?, copying: Boolean): Boolean = copying || shown != kept

/**
 * Does the page prune the avatar copies as it leaves the composition (Z15, lead ruling, finish brief 5d, 2026-11-22:
 * "Restore the pruning for every way out ... without an always-enabled BackHandler")? Only with no unsaved photo - the
 * case whose system Back is the NavHost's since M2: every copy but the account's own is then a leftover, of an earlier
 * killed session or of a way out that has pruned already. With one unsaved, the ways out that discard it prune
 * themselves (the back circle and the page's own Back, [unsavedPhoto]), and a page that leaves the composition only for
 * a while - the activity recreated, another page pushed over it - keeps the copy its saved state still names.
 */
internal fun prunesOnDispose(shown: String?, kept: String?, copying: Boolean): Boolean = !unsavedPhoto(shown, kept, copying)

/** Drops every app-owned avatar copy except the one being kept. */
internal fun pruneAvatars(context: android.content.Context, keep: String?) {
	val keepName = keep?.let { runCatching { File(Uri.parse(it).path ?: "").name }.getOrNull() }
	context.filesDir.listFiles { f -> f.name.startsWith("avatar") && f.name.endsWith(".jpg") && f.name != keepName }?.forEach { it.delete() }
}

/**
 * F-A3 (lead, finish brief 5f; step 5e's review, the open question it raised): a picked photo's copy, made where a page
 * leaving the composition cannot cancel it, and its result kept until the page that picked it takes it. With a screen
 * lock the photo picker stops the app, the return raises the lock gate, and once the gate is up Edit profile leaves the
 * composition: the copy ran in the page's own scope and was cancelled, the pick was dropped without a word and the old
 * photo came back after the unlock. Now the copy runs in a scope that outlives the page ([start]: StakRoot's) and lands
 * here, under the page's own key (kept with its saved state), where the page finds it - at once while it is composed,
 * or when it is composed again. A pick is out ([pending]) from the pick until the page has taken its result: Save and
 * Proceed wait for it and Z15's prune at dispose keeps its files, as they did for `copying`. Profile setup shares this
 * code (the lock gate cannot cover it - signed out until its Proceed - but Set a new password from a reset link can).
 * Pure state over [picks], so the JVM tests hold it (AvatarCopiesTest); memory only - a new process has no pick out.
 */
internal open class AvatarCopyBook(private val picks: MutableMap<String, AvatarCopyBook.Pick>) {
	/** One page's latest pick: [gen] numbers it (a later pick supersedes it); [landed] is what its copy came to - the copy's file URI, or the picker's own when the copy failed - null while it is still being made. */
	data class Pick(val gen: Int, val landed: String?)

	private var lastGen = 0

	/** [page]'s pick, if one is out. */
	fun pick(page: String): Pick? = picks[page]

	/** Is a pick out for [page] - its copy still being made, or landed and not yet taken by the page? */
	fun pending(page: String): Boolean = page in picks

	/** A new pick on [page]; it supersedes an unfinished one. Its number. */
	fun begin(page: String): Int {
		lastGen += 1
		picks[page] = Pick(lastGen, landed = null)
		return lastGen
	}

	/** Pick [gen]'s copy has finished as [shown]: kept for [page] - false when a later pick, or the page's way out ([drop]), superseded it; the caller then deletes its copy. */
	fun land(page: String, gen: Int, shown: String): Boolean {
		val p = picks[page]
		if (p == null || p.gen != gen || p.landed != null) return false
		picks[page] = p.copy(landed = shown)
		return true
	}

	/** The page has taken pick [gen]'s result into its photo: nothing is out any more. A newer pick stays. */
	fun take(page: String, gen: Int) {
		if (picks[page]?.gen == gen) picks.remove(page)
	}

	/** The page is left for good with its pick unsaved (its Back discards it): the pick goes, and a copy still being made deletes itself as it lands. */
	fun drop(page: String) {
		picks.remove(page)
	}

	/** Pick [gen]'s copy ended without landing - its scope was cancelled (the activity recreated): nothing is left waiting, so Save and Back are the page's own again. A landed or a newer pick stays. */
	fun abandon(page: String, gen: Int) {
		val p = picks[page]
		if (p != null && p.gen == gen && p.landed == null) picks.remove(page)
	}

	/** A photo picked on [page]: [copy] makes the app-owned copy on the IO pool, in [scope] - one that outlives the page - and the copy's URI, or [fallback] when it fails, lands for the page. */
	fun start(page: String, scope: kotlinx.coroutines.CoroutineScope, fallback: String, copy: () -> String?) {
		val gen = begin(page)
		scope.launch {
			try {
				val made = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { copy() }
				if (!land(page, gen, made ?: fallback) && made != null) deleteAvatarFile(made)
			} finally {
				abandon(page, gen)
			}
		}
	}
}

/** The app's one book of picked-photo copies (F-A3), for Profile setup and Edit profile: Compose state, so a composed page sees its pick land. */
internal object AvatarCopies : AvatarCopyBook(androidx.compose.runtime.mutableStateMapOf())
