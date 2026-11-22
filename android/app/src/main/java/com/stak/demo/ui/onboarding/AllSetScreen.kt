package com.stak.demo.ui.onboarding

import android.os.Build
import android.view.accessibility.AccessibilityManager
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.EaseInOut
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.stak.demo.R
import com.stak.demo.ui.components.StakHaptics
import com.stak.demo.ui.components.rememberReduceMotion
import com.stak.demo.ui.theme.FIGMA_LINE_BOX
import com.stak.demo.ui.theme.Geist
import com.stak.demo.ui.theme.Sora
import com.stak.demo.ui.theme.StakColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * You're all set (new screen, P11; owner pick 2026-11-16, "all") - no frame: the clickable prototype's page. The
 * finish between 09 Profile setup and Home, shown once, for an account created on this phone: a 112u ring (4u, the
 * #2A3346 track, the #69B3CA arc from 12 o'clock) around the 56u STAK mark, "You’re all set, {Name}." and "Your first
 * deck is ready.". The mark lands (0 ms, alpha 200 ms, scale 0.86 -> 1 spring(0.55, 380)), the ring draws closed (150 ms,
 * 900 ms FastOutSlowIn), the lines rise (350 / 450 ms), the ring glows once and success plays (1050 ms), and at 1900 ms
 * it dissolves to Home. Reduce Motion: everything in place, success at once, 1200 ms. With TalkBack on, the page is
 * announced and the hold is the phone's recommended time (4 s below Android 10). Back goes straight to Home. Never
 * confetti, coins, dollar signs, count-ups, gold or sound. Mirrors ios Onboarding/AllSetView.swift.
 */
@Composable
fun AllSetScreen(name: String, onDone: () -> Unit) {
	val u = figmaUnit()
	val reduceMotion = rememberReduceMotion()
	val view = LocalView.current
	val context = LocalContext.current
	// The hold and Back must not both open Home.
	val done = remember { booleanArrayOf(false) }
	val currentOnDone by rememberUpdatedState(onDone)
	val finish = {
		if (!done[0]) {
			done[0] = true
			currentOnDone()
		}
	}
	androidx.activity.compose.BackHandler { finish() }
	val markAlpha = remember { Animatable(if (reduceMotion) 1f else 0f) }
	val markScale = remember { Animatable(if (reduceMotion) 1f else 0.86f) }
	val ring = remember { Animatable(if (reduceMotion) 1f else 0f) }
	val glow = remember { Animatable(0f) }
	val title = remember { RiseState(shown = reduceMotion) }
	val line = remember { RiseState(shown = reduceMotion) }
	LaunchedEffect(Unit) {
		var hold = if (reduceMotion) 1200L else 1900L
		val manager = context.getSystemService(AccessibilityManager::class.java)
		if (manager?.isTouchExplorationEnabled == true) {
			hold = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
				manager.getRecommendedTimeoutMillis(hold.toInt(), AccessibilityManager.FLAG_CONTENT_TEXT).toLong()
			} else {
				4000L
			}
		}
		if (reduceMotion) {
			StakHaptics.success(view)
		} else {
			launch { markAlpha.animateTo(1f, tween(200, easing = EaseOut)) }
			launch { markScale.animateTo(1f, spring(dampingRatio = 0.55f, stiffness = 380f)) }
			launch {
				delay(150)
				ring.animateTo(1f, tween(900, easing = FastOutSlowInEasing))
			}
			launch { title.play(reduceMotion = false, delayMs = 350) }
			launch { line.play(reduceMotion = false, delayMs = 450) }
			launch {
				delay(1050)
				// The ring has closed: one glow and the success haptic.
				StakHaptics.success(view)
				glow.animateTo(1f, tween(150, easing = EaseOut))
				glow.animateTo(0f, tween(450, easing = EaseInOut))
			}
		}
		delay(hold)
		finish()
	}

	val greeting = "You’re all set, $name."
	Artboard(
		modifier = Modifier
			.background(StakColors.Bg)
			.semantics { paneTitle = "$greeting Your first deck is ready." },
	) {
		Column(
			horizontalAlignment = Alignment.CenterHorizontally,
			verticalArrangement = Arrangement.Center,
			modifier = Modifier
				.weight(1f)
				.fillMaxWidth()
				.padding(horizontal = (24 * u).dp)
				.padding(bottom = (40 * u).dp),
		) {
			Box(
				contentAlignment = Alignment.Center,
				modifier = Modifier
					.size((112 * u).dp)
					.drawBehind {
						drawFeelRing(progress = ring.value, strokeWidth = (4 * u).dp.toPx(), arc = lerp(Feel.Teal, Feel.TealHi, glow.value))
					},
			) {
				Image(
					painter = painterResource(R.drawable.ic_stak_logo_mark),
					contentDescription = null,
					modifier = Modifier
						.size((56 * u).dp)
						.graphicsLayer {
							alpha = markAlpha.value
							scaleX = markScale.value
							scaleY = markScale.value
						},
				)
			}
			Spacer(modifier = Modifier.height((28 * u).dp))
			Text(
				text = greeting,
				style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (24 * u).sp, lineHeight = (31 * u).sp, textAlign = TextAlign.Center, lineHeightStyle = FIGMA_LINE_BOX),
				color = StakColors.TextPrimary,
				modifier = Modifier.rise(title, u),
			)
			Spacer(modifier = Modifier.height((8 * u).dp))
			Text(
				text = "Your first deck is ready.",
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, textAlign = TextAlign.Center, lineHeightStyle = FIGMA_LINE_BOX),
				color = Auth.SubtitleGray,
				modifier = Modifier.rise(line, u),
			)
		}
	}
}
