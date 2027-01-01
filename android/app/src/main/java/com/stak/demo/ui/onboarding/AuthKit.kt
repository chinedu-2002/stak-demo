package com.stak.demo.ui.onboarding

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.indication
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.requiredSizeIn
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.runtime.getValue
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.stak.demo.R
import com.stak.demo.ui.theme.Geist
import com.stak.demo.ui.theme.StakColors
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.statusBarsPadding

/**
 * Shared pieces of the Figma "Auth ·" screens (Sign up 1554:9126,
 * Sign in 1554:11288) — palette, watermark, nav circle, social pills,
 * inputs, the sharp-cornered gradient CTA and the switch link row.
 */
internal object Auth {
	val NavCircle = Color(0xFF192238)
	val SubtitleGray = Color(0xFFACAFB1)
	val InputBg = Color(0xFF181F30)
	val DividerLine = Color(0xFF2A3346)
	val FaintText = Color(0xFF5C6B85)
	/** Inline validation red (the app's negative tone). */
	val ErrorRed = Color(0xFFE5484D)
	val LinkTeal = Color(0xFF69B3CA)
	val DarkOnWhite = Color(0xFF0E162B)
}

/**
 * Figma-artboard scale: 1 design px = `figmaUnit()` dp, for every size, text included ((N * u).dp, (N * u).sp).
 * Owner pick C (2026-11-16): u is the WINDOW's, min(window width / 390, window height / 844), measured once by
 * StakWindow and provided as LocalFigmaUnit, so every reader follows a resize, a fold or a rotation; a pane could
 * provide its own. On a phone of standard size the width sets it: widthPixels / density / 390 as before.
 * Mirrors ios figmaUnit (Onboarding/AuthKit.swift) and its environment value.
 */
@Composable
internal fun figmaUnit(): Float {
	val provided = com.stak.demo.ui.components.LocalFigmaUnit.current
	if (!provided.isNaN()) return provided
	// Outside StakWindow (nothing composes there today): the old screen-width unit, from real pixels because
	// Configuration.screenWidthDp is an integer.
	val dm = androidx.compose.ui.platform.LocalContext.current.resources.displayMetrics
	return dm.widthPixels / dm.density / 390f
}

/**
 * Frame-exact vertical composition (user ruling 2026-08-30, "just what's
 * on the Figma design"): every onboarding/auth frame is a 390x844
 * artboard whose bottom-anchored CTA block is authored against the
 * frame's bottom edge (the 44 status bar + 800 of content, the home
 * indicator zone INSIDE the authored bottom padding). Taller phones
 * used to stretch that column to the screen, pushing the CTA ~22 frame
 * px below its authored spot; this pins the column to the authored 800u
 * below the real status bar and leaves the surplus (the gesture zone)
 * under it. Screens shorter than the artboard fall back to filling.
 */
@Composable
internal fun Artboard(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
	val u = figmaUnit()
	BoxWithConstraints(modifier = modifier.fillMaxSize().statusBarsPadding()) {
		val h = if ((800 * u).dp < maxHeight) (800 * u).dp else maxHeight
		Column(modifier = Modifier.fillMaxWidth().height(h), content = content)
	}
}

/** 10%-alpha glass ball rotated 174.3°, centered 10dp left / 159.8dp below screen center. */
@Composable
internal fun BoxScope.AuthWatermark() {
	val u = figmaUnit()
	// The authored node render (1:831): the tilt AND the 10% opacity are
	// baked into the asset. Fitted pose: 364u square, center 185.6/582.2,
	// no rotation. Top-anchored so taller devices don't sink it.
	Image(
		// M11 (owner, 2026-11-21: "All of them" to option 2; finish brief 5): a signed-out launch's splash decodes it ahead,
		// off the main thread, for the Create account page it dissolves into (StakBitmaps).
		painter = com.stak.demo.ui.components.StakBitmaps.painter(R.drawable.auth_watermark),
		contentDescription = null,
		modifier = Modifier
			.size((364 * u).dp)
			.align(Alignment.TopCenter)
			.offset(x = (-9.37 * u).dp, y = (400.16 * u).dp),
	)
}

/**
 * The smallest tap area of the back circle, each way (M10: owner, 2026-11-21, "All of them" to the lead's option 10,
 * "A bigger tap area for the back button, without changing how it looks"; finish brief 5): 48 dp.
 */
internal const val BACK_TARGET_MIN_DP = 48

/**
 * 40dp #192238 circle with the #AEAEAE back chevron.
 * M10 (owner, 2026-11-21; finish brief 5): the circle is drawn as before, 40u, and an invisible box centred on it - at
 * least [BACK_TARGET_MIN_DP] square, the circle's own 40u where that is larger - takes the tap. requiredSizeIn lets the
 * box overhang the circle's box, so nothing moves (the Undo pill's pattern, SaveUndo.kt). The press still fades the
 * chevron alone, through the shared interaction source, as when the circle itself was the clickable; screen readers
 * hear the box as "Back, button". Mirrors ios AuthBackCircle (Onboarding/AuthKit.swift).
 */
@Composable
internal fun AuthBackCircle(onClick: () -> Unit, modifier: Modifier = Modifier) {
	val u = figmaUnit()
	val press = remember { MutableInteractionSource() }
	Box(
		modifier = modifier
			.size((40 * u).dp)
			.background(Auth.NavCircle, CircleShape),
		contentAlignment = Alignment.Center,
	) {
		Image(
			painter = painterResource(R.drawable.ic_back_chevron),
			// The tap box below speaks for the circle.
			contentDescription = null,
			modifier = Modifier.size((22 * u).dp).indication(press, com.stak.demo.ui.theme.PressDim),
		)
		Box(
			modifier = Modifier
				.matchParentSize()
				.requiredSizeIn(minWidth = BACK_TARGET_MIN_DP.dp, minHeight = BACK_TARGET_MIN_DP.dp)
				.fillMaxSize()
				.semantics { contentDescription = "Back" }
				.clickable(
					interactionSource = press,
					indication = null,
					// "Back, button" for screen readers on every pushed page (owner, 2026-11-15, round 2).
					role = androidx.compose.ui.semantics.Role.Button,
					onClick = onClick,
				),
		)
	}
}

/** White social pill — radius 24, 13dp vertical padding, 18dp brand mark. */
@Composable
internal fun SocialPill(text: String, iconRes: Int, onClick: () -> Unit) {
	val u = figmaUnit()
	Row(
		horizontalArrangement = Arrangement.spacedBy((10 * u).dp, Alignment.CenterHorizontally),
		verticalAlignment = Alignment.CenterVertically,
		modifier = Modifier
			.fillMaxWidth()
			// PressDim, never the Material ripple (P1 / F8, owner pick 2026-11-16; ruling 2026-09-05): placed before the
			// white fill so the whole pill dims while held, as iOS's .pressDim does. Same hit box as before.
			.clickable(
				interactionSource = remember { MutableInteractionSource() },
				indication = com.stak.demo.ui.theme.PressDim,
				onClick = onClick,
			)
			.background(Color.White, RoundedCornerShape((24 * u).dp))
			.padding(vertical = (13 * u).dp),
	) {
		Image(painter = painterResource(iconRes), contentDescription = null, modifier = Modifier.size((18 * u).dp))
		Text(
			text = text,
			style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (14 * u).sp),
			color = Auth.DarkOnWhite,
		)
	}
}

/** The 1px #2a3346 "or" divider row. */
@Composable
internal fun AuthOrDivider() {
	val u = figmaUnit()
	Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy((10 * u).dp)) {
		Box(modifier = Modifier.weight(1f).height((1 * u).dp).background(Auth.DividerLine))
		Text(
			text = "or",
			style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (11 * u).sp),
			color = Auth.FaintText,
		)
		Box(modifier = Modifier.weight(1f).height((1 * u).dp).background(Auth.DividerLine))
	}
}

/** Auth input — #181f30, radius 14, 16dp padding, Geist 13, optional trailing. */
@Composable
internal fun AuthInput(
	value: String,
	onValueChange: (String) -> Unit,
	placeholder: String,
	keyboardType: KeyboardType = KeyboardType.Text,
	hidden: Boolean = false,
	trailing: (@Composable () -> Unit)? = null,
	/** Inline validation (product audit, 2026-09-05): a red hairline and a caption under the field. */
	error: String? = null,
	/**
	 * The feel pass (P1, owner pick 2026-11-16): the red hairline and the caption fade in over 150 ms EaseOut when an
	 * error appears (the caption's space at once). Create account and Email verification pass it; elsewhere the error
	 * shows at once, as before.
	 */
	fadeError: Boolean = false,
	/** A code that verified (P1, 2026-11-16): a 1u teal hairline that fades in over 150 ms (Email verification). */
	verified: Boolean = false,
) {
	val u = figmaUnit()
	val textStyle = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (13 * u).sp, color = StakColors.TextPrimary)
	// Follows the error: 0 while there is none, so an error that appears fades in from nothing.
	val errorFade = animateFloatAsState(if (error != null) 1f else 0f, tween(150, easing = EaseOut), label = "authInputError")
	val errorAlpha = if (fadeError) errorFade.value else 1f
	val verifiedAlpha by animateFloatAsState(if (verified) 1f else 0f, tween(150, easing = EaseOut), label = "authInputVerified")
	Column(verticalArrangement = Arrangement.spacedBy((6 * u).dp)) {
	Row(
		verticalAlignment = Alignment.CenterVertically,
		modifier = Modifier
			.fillMaxWidth()
			.background(Auth.InputBg, RoundedCornerShape((14 * u).dp))
			.then(if (error != null) Modifier.border((1 * u).dp, Auth.ErrorRed.copy(alpha = errorAlpha), RoundedCornerShape((14 * u).dp)) else Modifier)
			.then(if (verified || verifiedAlpha > 0f) Modifier.border((1 * u).dp, Auth.LinkTeal.copy(alpha = verifiedAlpha), RoundedCornerShape((14 * u).dp)) else Modifier)
			.padding((16 * u).dp),
	) {
		Box(modifier = Modifier.weight(1f)) {
			if (value.isEmpty()) {
				Text(text = placeholder, style = textStyle, color = StakColors.Muted)
			}
			BasicTextField(
				value = value,
				onValueChange = onValueChange,
				textStyle = textStyle,
				singleLine = true,
				cursorBrush = SolidColor(StakColors.Accent),
				visualTransformation = if (hidden) PasswordVisualTransformation() else VisualTransformation.None,
				keyboardOptions = KeyboardOptions(keyboardType = keyboardType),
				// The placeholder is the field's accessible name (screen readers and UI tests).
				modifier = Modifier.fillMaxWidth().semantics { contentDescription = placeholder },
			)
		}
		if (trailing != null) {
			trailing()
		}
	}
	if (error != null) {
		Text(
			text = error,
			style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (11 * u).sp),
			color = Auth.ErrorRed,
			modifier = Modifier
				.padding(start = (4 * u).dp)
				.then(if (fadeError) Modifier.graphicsLayer { alpha = errorFade.value } else Modifier),
		)
	}
	}
}

/** The sign-up / sign-in field rules (product audit, 2026-09-05). Mirrors ios AuthRules. */
internal object AuthRules {
	private val EMAIL = Regex("[^@\\s]+@[^@\\s]+\\.[^@\\s]{2,}")
	const val PASSWORD_MIN = 8

	fun emailError(email: String): String? = when {
		email.isBlank() -> "Enter your email address"
		!EMAIL.matches(email.trim()) -> "That doesn’t look like an email address"
		else -> null
	}

	fun passwordError(password: String): String? = when {
		password.isEmpty() -> "Enter your password"
		password.length < PASSWORD_MIN -> "Use at least $PASSWORD_MIN characters"
		else -> null
	}

	fun confirmError(password: String, confirm: String): String? = when {
		confirm.isEmpty() -> "Confirm your password"
		confirm != password -> "Passwords don’t match"
		else -> null
	}
}

/** The teal Show/Hide toggle used inside password inputs. */
@Composable
internal fun ShowHideToggle(shown: Boolean, onToggle: () -> Unit) {
	val u = figmaUnit()
	Text(
		text = if (shown) "Hide" else "Show",
		style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (11 * u).sp),
		color = Auth.LinkTeal,
		modifier = Modifier.clickable(
			interactionSource = remember { MutableInteractionSource() },
			indication = com.stak.demo.ui.theme.PressDim,
			onClick = onToggle,
		),
	)
}

/**
 * Sharp-cornered 52dp CTA — 3-stop a6e4f7/5da8bf/3c98b4 gradient, white Geist Medium 14 (CHINEDU 1:873).
 * The feel pass (P1, owner pick 2026-11-16): a gated CTA unlocks 50% -> 100% over 200 ms EaseOut, its label
 * crossfades (120 ms linear) when it changes, and a press dims the fill, hairline and label (PressDim) but not the
 * glow. [glowBoost] multiplies the authored glow's two alphas (the practice's Continue glows x3 once, P1).
 */
@Composable
internal fun AuthCta(text: String, enabled: Boolean = true, glowBoost: () -> Float = { 1f }, onClick: () -> Unit) {
	val u = figmaUnit()
	val unlock by animateFloatAsState(if (enabled) 1f else 0.5f, tween(200, easing = EaseOut), label = "ctaUnlock")
	Box(
		modifier = Modifier
			.fillMaxWidth()
			.padding(horizontal = (20 * u).dp)
			.height((52 * u).dp)
			// A gated step (no picks / no answer / no name) shows the CTA at half
			// strength - glow, fill and label alike - and swallows the tap
			// (product audit, 2026-09-05). alpha() only dims what is drawn AFTER
			// it in the chain, so it sits before the glow and the fill.
			// P1 (2026-11-16): the same layer, animated; clipped while dimmed, as Modifier.alpha clipped it, so both
			// rest states are unchanged (the glow shows only at full strength).
			.graphicsLayer {
				alpha = unlock
				clip = unlock < 1f
			}
			// Authored glow (1:873): teal drop shadows cast downward — the
			// soft wash behind the rows under the button.
			.drawBehind {
				val r = (6 * u).dp.toPx()
				val fw = drawContext.canvas.nativeCanvas
				val paint = android.graphics.Paint().apply { isAntiAlias = true }
				val boost = glowBoost()
				for ((dy, blur, a) in listOf(
					Triple(28.18f, 8.31f, 0.03f),
					Triple(49.86f, 9.76f, 0.01f),
				)) {
					paint.color = android.graphics.Color.argb((a * boost * 255).toInt().coerceIn(0, 255), 82, 170, 199)
					paint.maskFilter = android.graphics.BlurMaskFilter((blur * u).dp.toPx(), android.graphics.BlurMaskFilter.Blur.NORMAL)
					fw.drawRoundRect(0f, (dy * u).dp.toPx(), size.width, (dy * u).dp.toPx() + size.height, r, r, paint)
				}
			}
			// PressDim, never the Material ripple (P1 / F8; ruling 2026-09-05): after the glow, so the fill, the
			// hairline and the label dim while held and the glow does not, as iOS's .pressDim.
			.clickable(
				enabled = enabled,
				interactionSource = remember { MutableInteractionSource() },
				indication = com.stak.demo.ui.theme.PressDim,
				onClick = onClick,
			)
			.background(
				Brush.verticalGradient(
					0.0889f to Color(0xFFA6E4F7),
					0.3919f to Color(0xFF5DA8BF),
					0.7255f to Color(0xFF3C98B4),
					1f to Color(0xFF3C98B4),
				),
				RoundedCornerShape((6 * u).dp),
			)
			.border((0.36 * u).dp, StakColors.CtaBorderBrush, RoundedCornerShape((6 * u).dp)),
		contentAlignment = Alignment.Center,
	) {
		Crossfade(targetState = text, animationSpec = tween(120, easing = LinearEasing), label = "ctaLabel") { label ->
			Text(
				text = label,
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (14 * u).sp),
				color = StakColors.TextPrimary,
			)
		}
	}
}

/** Secondary flow button — h52, r6, rgba(52,59,79,0.33) hairline, Sora 14 muted (CHINEDU 1:791). */
@Composable
internal fun AuthSecondaryButton(text: String, onClick: () -> Unit) {
	val u = figmaUnit()
	Box(
		modifier = Modifier
			.fillMaxWidth()
			.padding(horizontal = (20 * u).dp)
			.height((52 * u).dp)
			// PressDim, never the Material ripple (P1 / F8, 2026-11-16): before the hairline so it dims with the label.
			.clickable(
				interactionSource = remember { MutableInteractionSource() },
				indication = com.stak.demo.ui.theme.PressDim,
				onClick = onClick,
			)
			.border((0.36 * u).dp, Color(0x54343B4F), RoundedCornerShape((6 * u).dp)),
		contentAlignment = Alignment.Center,
	) {
		Text(
			text = text,
			style = TextStyle(fontFamily = com.stak.demo.ui.theme.Sora, fontWeight = FontWeight.Normal, fontSize = (14 * u).sp),
			color = StakColors.Muted,
		)
	}
}

/** "Already have an account? Sign in" / "New to STAK? Create account" row. */
@Composable
internal fun AuthSwitchRow(prefix: String, link: String, onClick: () -> Unit) {
	val u = figmaUnit()
	Row(horizontalArrangement = Arrangement.spacedBy((5 * u).dp), verticalAlignment = Alignment.CenterVertically) {
		Text(
			text = prefix,
			style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp),
			color = StakColors.Muted,
		)
		Text(
			text = link,
			style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp),
			color = Auth.LinkTeal,
			modifier = Modifier.clickable(
				interactionSource = remember { MutableInteractionSource() },
				indication = com.stak.demo.ui.theme.PressDim,
				onClick = onClick,
			),
		)
	}
}
