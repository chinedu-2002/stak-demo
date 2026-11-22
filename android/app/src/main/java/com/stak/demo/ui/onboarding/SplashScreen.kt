package com.stak.demo.ui.onboarding

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.stak.demo.R
import com.stak.demo.ui.theme.Geist
import com.stak.demo.ui.theme.Sora
import com.stak.demo.ui.theme.StakColors
import kotlinx.coroutines.delay

/**
 * Entry splash — Figma node 1554:11348 ("iPhone 13 & 14 - 5").
 *
 * Renders the frame's exact 390x844 composition — the tilted 2K glass
 * ball (394 square rotated 48.43°, center 380.1/217.1), swoosh logo,
 * "Welcome to STAK" and the Geist Light subtitle — as one canvas
 * scaled uniformly to the window's unit, so the balance between ball,
 * logo and type matches the design on every screen instead of
 * drifting apart on taller phones.
 *
 * Auto-advances after its 1200 ms hold - no tap-to-skip; the authored
 * motion is delay-only (1:926).
 *
 * On a large screen's window wider than the phone column (a tablet, an
 * open foldable) the glass ball runs past the column's edge into the navy
 * beside it, whole, until the window's edge clips it (owner, 2026-11-21:
 * "Let it run past"): while the 00 Splash's page is composed StakWindow's
 * frame and the splash's own column do not clip (phonePage's bleed, which
 * sets LocalSplashBleed). The lock gate draws this canvas as its backdrop
 * and lifts neither clip (review, 2026-11-21).
 * The ball stays this canvas's child, so the 350 ms dissolve into 01
 * Welcome takes the overflow with it. PreSplashView draws the same
 * overflow, so the hand-over stays invisible. A phone changes by no
 * pixel, a phone under "shrink" with thin navy sides included: its frame
 * keeps its clip (StakFit.splashRunsPast; parity check, 2026-11-21).
 */
@Composable
fun SplashScreen(onContinue: () -> Unit) {
	LaunchedEffect(Unit) {
		delay(1200) // prototype: "After delay 1200ms" → Auth · Sign up
		onContinue()
	}
	// No touch transitions - the authored motion is delay-only (1:926).
	Box(
		modifier = Modifier
			.fillMaxSize()
			.background(StakColors.Bg),
	) {
		// The window's unit (owner pick C, 2026-11-16), exactly what PreSplashView computes, so the hand-over stays
		// invisible in a shrunk or centred column too (the column's own width would round to whole pixels).
		val scale = figmaUnit()

		// The design canvas: fixed 390x844 anchored to the TOP of the
		// screen like the frame (taller devices gain bottom background),
		// scaled about its top-center so y0 stays at the screen top.
		// wrapContentSize(TopCenter, unbounded) then size, where requiredSize stood: requiredSize CENTRES a canvas
		// larger than its parent, so in a window shorter than 844 dp the canvas sat (844 - height) / 2 dp above the
		// top - 22 dp on a 360x800 dp phone, 102 dp at 360x640 - while PreSplashView anchors to the top, and the splash
		// jumped at the hand-over (StakTest walk, 2026-11-16). Where the canvas fits (411x914 dp) not a pixel moves.
		Box(
			modifier = Modifier
				.align(Alignment.TopCenter)
				.wrapContentSize(Alignment.TopCenter, unbounded = true)
				.size(390.dp, 844.dp)
				.graphicsLayer(
					scaleX = scale,
					scaleY = scale,
					transformOrigin = TransformOrigin(0.5f, 0f),
				),
		) {
			// Glass ball — 394 square rotated 48.43°, center (380.1, 217.1).
			Image(
				painter = painterResource(R.drawable.splash_glass_ball),
				contentDescription = null,
				modifier = Modifier
					.size(394.dp)
					.offset(x = 183.8.dp, y = 23.dp)
					.rotate(48.43f),
			)

			Column(
				horizontalAlignment = Alignment.CenterHorizontally,
				verticalArrangement = Arrangement.spacedBy(10.dp),
				modifier = Modifier.align(Alignment.TopCenter).offset(x = 0.3.dp, y = 334.49.dp),
			) {
				Column(
					horizontalAlignment = Alignment.CenterHorizontally,
					verticalArrangement = Arrangement.spacedBy(37.dp),
				) {
					Image(
						painter = painterResource(R.drawable.ic_stak_logo_mark),
						contentDescription = "STAK",
						modifier = Modifier.size(49.43.dp),
					)
					Text(
						text = "Welcome to STAK",
						style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = 29.87.sp),
						color = StakColors.TextPrimary,
					)
				}
				Text(
					text = "The stock market finally speaks\nyour language",
					style = TextStyle(
						fontFamily = Geist,
						fontWeight = FontWeight.Light,
						fontSize = 16.sp,
						textAlign = TextAlign.Center,
					),
					color = StakColors.TextPrimary.copy(alpha = 0.7f),
				)
			}
		}
	}
}
