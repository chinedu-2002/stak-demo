package com.stak.demo.ui.onboarding

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import com.stak.demo.R
import com.stak.demo.ui.theme.FIGMA_LINE_BOX
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.platform.LocalContext
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.stak.demo.ui.theme.Geist
import com.stak.demo.ui.theme.Sora
import com.stak.demo.ui.theme.StakColors

/**
 * Onboarding · 08 Permissions — Figma node 1:749 (CHINEDU file,
 * "STEP · ALMOST THERE").
 *
 * Post-signup permissions ask: notifications + account security rows as
 * #181f30 cards with the teal 42x24 toggles (both on by default), the
 * settings footnote, and the gradient "Allow and continue" CTA over the
 * hairline "Not now".
 *
 * Owner picks 2026-11-16 ("all"): between the subtitle and the cards, a preview of the real 8:00 deck reminder and
 * its limit (P10, notification priming in STAK's own words; the OS question keeps its moment after Allow); each
 * toggle flip plays select (P1); the answers are kept mid-flow (P14). Headline, cards, footnote and buttons unchanged.
 */
@Composable
fun PermissionsScreen(onBack: () -> Unit, onContinue: () -> Unit) {
	val u = figmaUnit()
	// P14 (owner pick, 2026-11-16): answered before (Back from Profile setup, a resumed flow), the toggles start from
	// the answer; otherwise on/on as drawn.
	var notifications by rememberSaveable { mutableStateOf(OnboardingDraft.notif ?: true) }
	var accountSecurity by rememberSaveable { mutableStateOf(OnboardingDraft.lock ?: true) }
	val view = androidx.compose.ui.platform.LocalView.current
	// Product audit (2026-09-05): "Allow and continue" really asks the OS
	// (Android 13+ POST_NOTIFICATIONS); the grant is what the toggle meant.
	val context = LocalContext.current
	val askNotifications = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
		notifications = granted
		com.stak.demo.ui.UserProfile.notificationsOn = granted
		OnboardingDraft.savePermissions(granted, accountSecurity)
		onContinue()
	}
	fun allowAndContinue() {
		val needsAsk = notifications && android.os.Build.VERSION.SDK_INT >= 33 &&
			androidx.core.content.ContextCompat.checkSelfPermission(context, android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED
		com.stak.demo.ui.UserProfile.notificationsOn = notifications
		// The lock the toggle promises is real: enforced at the next launch (Codex review, PR #167 mirror).
		com.stak.demo.ui.UserProfile.accountLock = accountSecurity
		if (needsAsk) {
			askNotifications.launch(android.Manifest.permission.POST_NOTIFICATIONS)
		} else {
			OnboardingDraft.savePermissions(notifications, accountSecurity)
			onContinue()
		}
	}
	// P10 (owner pick, 2026-11-16): arriving forward, the reminder preview drops in like a notification - 300 ms in it
	// fades up (200 ms EaseOut) from 16u above with spring(0.8, 300) - and its caption fades in at 420 ms (200 ms).
	// Reduce Motion: the card fades in (150 ms) at 300 ms. Back (the entry's saved state) shows both in place.
	var previewShown by rememberSaveable { mutableStateOf(false) }
	val reduceMotion = com.stak.demo.ui.components.rememberReduceMotion()
	val previewAlpha = remember { Animatable(if (previewShown) 1f else 0f) }
	val previewDrop = remember { Animatable(if (previewShown || reduceMotion) 0f else -16f) }
	val captionAlpha = remember { Animatable(if (previewShown) 1f else 0f) }
	LaunchedEffect(Unit) {
		if (previewShown) return@LaunchedEffect
		previewShown = true
		launch {
			delay(420)
			captionAlpha.animateTo(1f, tween(200, easing = LinearEasing))
		}
		delay(300)
		if (reduceMotion) {
			previewAlpha.animateTo(1f, tween(150, easing = LinearEasing))
		} else {
			launch { previewAlpha.animateTo(1f, tween(200, easing = EaseOut)) }
			previewDrop.animateTo(0f, spring(dampingRatio = 0.8f, stiffness = 300f))
		}
	}

	Artboard(modifier = Modifier.background(StakColors.Bg)) {
		Row(modifier = Modifier.fillMaxWidth().padding(horizontal = (20 * u).dp).padding(top = (10 * u).dp, bottom = (4 * u).dp)) {
			AuthBackCircle(onClick = onBack)
		}
		OnboardingKicker(text = "STEP · ALMOST THERE")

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
					text = "Stay in the loop",
					style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (26 * u).sp),
					color = StakColors.TextPrimary,
				)
				Text(
					text = "Two quick permissions so STAK can alert you and keep your account secure.",
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp),
					color = Auth.SubtitleGray,
					modifier = Modifier.width((276 * u).dp),
				)
			}

			// P10 (owner pick, 2026-11-16): a preview of the real 8:00 reminder - its own title and body, so it cannot
			// drift from what the phone shows (DeckReminder) - and the limit it keeps.
			Column {
				Column(
					modifier = Modifier
						.fillMaxWidth()
						.graphicsLayer {
							alpha = previewAlpha.value
							translationY = previewDrop.value * u * this.density
							// Fades each draw (card and shadow) so the shadow outside the card is never clipped.
							compositingStrategy = CompositingStrategy.ModulateAlpha
						}
						// The prototype's soft shadow (y 8u, blur 24u, black 25%): a blurred round rect, radius half the
						// CSS blur as the AuthCta glow draws it.
						.drawBehind {
							val r = (16 * u).dp.toPx()
							val dy = (8 * u).dp.toPx()
							val paint = android.graphics.Paint().apply {
								isAntiAlias = true
								color = android.graphics.Color.argb((0.25f * 255).toInt(), 0, 0, 0)
								maskFilter = android.graphics.BlurMaskFilter((12 * u).dp.toPx(), android.graphics.BlurMaskFilter.Blur.NORMAL)
							}
							drawContext.canvas.nativeCanvas.drawRoundRect(0f, dy, size.width, dy + size.height, r, r, paint)
						}
						.background(Auth.InputBg, RoundedCornerShape((16 * u).dp))
						.padding((12 * u).dp)
						.clearAndSetSemantics {
							contentDescription = "Preview of the reminder at 8:00. ${com.stak.demo.ui.DeckReminder.TITLE}. ${com.stak.demo.ui.DeckReminder.BODY}"
						},
				) {
					Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy((6 * u).dp)) {
						Image(painter = painterResource(R.drawable.ic_stak_logo_mark), contentDescription = null, modifier = Modifier.size((16 * u).dp))
						Text(
							text = buildAnnotatedString {
								withStyle(SpanStyle(fontWeight = FontWeight.Medium, color = StakColors.TextPrimary)) { append("STAK") }
								append(" · 8:00")
							},
							style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (11 * u).sp, lineHeight = (14 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
							color = Auth.FaintText,
						)
					}
					Spacer(modifier = Modifier.height((8 * u).dp))
					Text(
						text = com.stak.demo.ui.DeckReminder.TITLE,
						style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (13 * u).sp, lineHeight = (17 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
						color = StakColors.TextPrimary,
					)
					Spacer(modifier = Modifier.height((2 * u).dp))
					Text(
						text = com.stak.demo.ui.DeckReminder.BODY,
						style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
						color = Auth.SubtitleGray,
					)
				}
				Spacer(modifier = Modifier.height((8 * u).dp))
				Text(
					text = "One nudge around 8:00, only on days you haven’t opened your deck.",
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (11 * u).sp, lineHeight = (14 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = Auth.FaintText,
					modifier = Modifier.graphicsLayer { alpha = captionAlpha.value },
				)
			}

			PermissionCard(
				title = "Notifications",
				description = "Price moves on your picks and your daily deck.",
				checked = notifications,
				// A light select on each flip (P1), here and not in StakToggle, which Settings also uses.
				onToggle = { notifications = !notifications; com.stak.demo.ui.components.StakHaptics.select(view) },
			)
			PermissionCard(
				title = "Account security",
				// The frame says Face ID; on Android that is fingerprint or face unlock (product audit, 2026-09-05).
				description = "Fingerprint or face unlock keeps your account locked to you.",
				checked = accountSecurity,
				onToggle = { accountSecurity = !accountSecurity; com.stak.demo.ui.components.StakHaptics.select(view) },
			)

			Text(
				text = "You can change these anytime in Settings.",
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (11 * u).sp),
				color = Auth.FaintText,
			)
		}

		Column(
			verticalArrangement = Arrangement.spacedBy((10 * u).dp),
			modifier = Modifier.fillMaxWidth().padding(top = (8 * u).dp, bottom = (26 * u).dp),
		) {
			AuthCta(text = "Allow and continue", onClick = { allowAndContinue() })
			AuthSecondaryButton(text = "Not now", onClick = {
				com.stak.demo.ui.UserProfile.notificationsOn = false
				com.stak.demo.ui.UserProfile.accountLock = false
				OnboardingDraft.savePermissions(notifications = false, accountLock = false)
				onContinue()
			})
		}
	}
}

/** The "STEP · …" kicker row — Geist Medium 10, 1.2 tracking, #5c6b85. */
@Composable
internal fun OnboardingKicker(text: String) {
	val u = figmaUnit()
	Text(
		text = text,
		style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (10 * u).sp, letterSpacing = (1.2 * u).sp),
		color = Auth.FaintText,
		modifier = Modifier.padding(horizontal = (20 * u).dp).padding(top = (6 * u).dp),
	)
}

/** One permission row — #181f30 r14 card, copy column + the 42x24 toggle. */
@Composable
internal fun PermissionCard(title: String, description: String, checked: Boolean, onToggle: () -> Unit) {
	val u = figmaUnit()
	Row(
		horizontalArrangement = Arrangement.spacedBy((12 * u).dp),
		verticalAlignment = Alignment.CenterVertically,
		modifier = Modifier
			.fillMaxWidth()
			.background(Auth.InputBg, RoundedCornerShape((14 * u).dp))
			.padding((16 * u).dp),
	) {
		Column(verticalArrangement = Arrangement.spacedBy((4 * u).dp), modifier = Modifier.weight(1f)) {
			Text(
				text = title,
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (14 * u).sp),
				color = StakColors.TextPrimary,
			)
			Text(
				text = description,
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (11 * u).sp),
				color = Auth.SubtitleGray,
			)
		}
		StakToggle(checked = checked, onToggle = onToggle, label = title)
	}
}

/** 42x24 Figma toggle — #2c9dbc track when on, white 18dp thumb 3dp from the edge. */
@Composable
internal fun StakToggle(checked: Boolean, onToggle: () -> Unit, label: String? = null) {
	val u = figmaUnit()
	val track by animateColorAsState(if (checked) Color(0xFF2C9DBC) else Color(0xFF242B3D), label = "track")
	val thumbOffset by animateDpAsState(if (checked) (21 * u).dp else (3 * u).dp, label = "thumb")
	Box(
		modifier = Modifier
			.size((42 * u).dp, (24 * u).dp)
			.background(track, RoundedCornerShape((12 * u).dp))
			.clickable(
				interactionSource = remember { MutableInteractionSource() },
				indication = com.stak.demo.ui.theme.PressDim,
				onClick = onToggle,
			)
			// TalkBack reads the row it switches (mirrors the iOS review fix, PR #167).
			.semantics {
				role = Role.Switch
				if (label != null) contentDescription = label
				stateDescription = if (checked) "On" else "Off"
			},
	) {
		Box(
			modifier = Modifier
				.align(Alignment.CenterStart)
				.offset(x = thumbOffset)
				.size((18 * u).dp)
				.background(Color.White, CircleShape),
		)
	}
}
