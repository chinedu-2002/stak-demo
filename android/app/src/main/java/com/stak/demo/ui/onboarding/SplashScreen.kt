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
 * How long the 00 Splash holds before it dissolves on (M9, owner 2026-11-21: "All of them", option 17; lead, finish
 * brief 5): 600 ms, where the prototype's 1:926 authors "After delay 1200ms". Mirrors ios SplashView's hold.
 */
internal const val SPLASH_HOLD_MILLIS = 600L

/**
 * Entry splash — Figma node 1554:11348 ("iPhone 13 & 14 - 5").
 *
 * Renders the frame's exact 390x844 composition — the tilted 2K glass
 * ball (394 square rotated 48.43°, top-left 183.8/23, center 380.8/220),
 * swoosh logo, "Welcome to STAK" and the Geist Light subtitle — as one canvas
 * scaled uniformly to the window's unit, so the balance between ball,
 * logo and type matches the design on every screen instead of
 * drifting apart on taller phones.
 *
 * The ball is laid out at its full 394 square, anchored top-start in the 390-wide canvas as PreSplashView's ImageView
 * is, so the first frame, this one and ios SplashView draw it at the same place (lead ruling D20, finish brief 4b;
 * walk 4, 2026-11-21). Until then Modifier.size was held to the canvas's 390 dp: Compose drew the ball 390 square,
 * centred at (378.8, 220), and at every Views -> Compose hand-over it shrank 1% and stepped 2u left. The 2026-08-21
 * position match of the offset (e3c52c6b, residual 0,0 against the CHINEDU 1:926 render) was made on that clamped
 * render, so whether the frame's own ball sits at 380.8 is open with the lead's D11 (ios LaunchArt draws it 0.7u
 * left, 380.09): one 3x render fit of 1:926 settles both.
 *
 * Auto-advances after its 1200 ms hold - no tap-to-skip; the authored
 * motion is delay-only (1:926).
 * M9 (owner, 2026-11-21: "All of them" to the lead's option 17, "A shorter wait from launch to Home. Today it's about 2
 * seconds: the splash hold plus the loading flash."; finish brief 5): the hold is 600 ms ([SPLASH_HOLD_MILLIS]). The
 * launch still shows this authored frame and nothing else (stak-rules 2.10), and the 350 ms dissolve stays.
 *
 * On a large screen's window wider than the phone column (a tablet, an
 * open foldable) the glass ball runs past the column's edge into the navy
 * beside it, whole, until the window's edge clips it (owner, 2026-11-21:
 * "Let it run past"): while the 00 Splash's page is composed StakWindow's
 * frame and the splash's own column do not clip (phonePage's bleed, which
 * sets LocalSplashBleed). The lock gate draws this canvas as its backdrop
 * and lifts neither clip (review, 2026-11-21).
 * The ball stays this canvas's child, so the 350 ms dissolve into Create
 * account (C5, 2026-11-21), Home or the lock takes the overflow with it: fading, on a two-column frame
 * (walk 4, S7 and S5); on a one-column frame (a tablet held upright) the
 * fade's own layer cut it at the column's edge from its first
 * translucent frame (read in source, not yet seen on a device;
 * StakFit.splashSideGround) - since X2 (lead, finish brief 5, 2026-11-22) the splash page fades itself there through
 * [modifier] and StakWindow veils the side areas at the arriving page's rate, so it fades evenly (StakFit.splashFadesItself;
 * not yet seen on a device). PreSplashView draws the same
 * overflow, so the hand-over stays invisible. A phone changes by no
 * pixel, a phone under "shrink" with thin navy sides included: its frame
 * keeps its clip (StakFit.splashRunsPast; parity check, 2026-11-21).
 */
@Composable
fun SplashScreen(onContinue: () -> Unit, modifier: Modifier = Modifier) {
	LaunchedEffect(Unit) {
		// prototype: "After delay 1200ms" → Auth · Sign up; 600 ms since M9 (owner, 2026-11-21; finish brief 5).
		delay(SPLASH_HOLD_MILLIS)
		onContinue()
	}
	// No touch transitions - the authored motion is delay-only (1:926).
	// `modifier`: the 00 Splash page's own fade on a tablet held upright (X2, StakNavHost); nothing anywhere else.
	Box(
		modifier = modifier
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
			// Glass ball — 394 square rotated 48.43°, top-left (183.8, 23), center (380.8, 220).
			// wrapContentSize(TopStart, unbounded) then size: size alone is held to this 390 dp canvas, which laid the ball
			// out 390 wide (drawn 390 square, centred 2u left), while the first frame's ImageView is never clamped (walk 4,
			// 2026-11-21; lead ruling D20). Not requiredSize: it centres the over-wide box and keeps a 2 dp shift.
			Image(
				painter = painterResource(R.drawable.splash_glass_ball),
				contentDescription = null,
				modifier = Modifier
					.wrapContentSize(Alignment.TopStart, unbounded = true)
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
