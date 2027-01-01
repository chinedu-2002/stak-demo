package com.stak.demo.ui.onboarding

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.stak.demo.ui.live.LiveAuth
import com.stak.demo.ui.live.LiveAuthRules
import com.stak.demo.ui.theme.FIGMA_LINE_BOX
import com.stak.demo.ui.theme.Geist
import com.stak.demo.ui.theme.Sora
import com.stak.demo.ui.theme.StakColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Resend re-arms the same 30 s countdown as the demo's code page. */
private const val RESEND_SECONDS = 30

/**
 * Auth · Email verification for a website account (shared league, owner 2026-11-16; design 10.3 and V3). The
 * website's account system verifies by LINK, not by code: Firebase's email opens the website's /verify-email page. So
 * this is EmailVerificationScreen's page (the FigJam entry flow's step, built from the auth kit; no frame) with the
 * code field gone: "Verify email" asks whether the link was opened (and when it was, a returning account is signed in -
 * LiveAuth), "Resend link" sends it again after the same 30 s, and "New link sent" confirms it. The same check runs by
 * itself when the app comes back to the front - from the mail app and the website's verify page, say (decision O6,
 * owner 2026-11-16), with the same inline answer as the button's. EmailVerificationScreen shows this page only when
 * LiveConfig.available; without the config file the demo's code page stays as it was.
 * Finish brief 2, A6 (lead ruling, 2026-11-16) - two untrue statements, no new words: an account that no longer exists
 * (a sign-up left unverified for 24 hours is deleted by the backend's cleanup) used to read "Couldn’t reach STAK. Check
 * your connection."; now its pending sign-up and session are forgotten and the page goes back (`onAccountGone`) to
 * Create account, its fields as they are, where creating again works. And "New link sent" showed the moment Resend
 * link was tapped, sent or not; now the card and the timer follow Firebase's 2xx, and a send that failed says so in
 * the page's inline line.
 * Finish brief 3, A7 (lead ruling, 2026-11-16) - two more untrue statements, still no new words and nothing restyled:
 * (1) "We sent a verification link to {email}" also showed when the first send, the one Create account or Sign in
 * makes by itself, had failed. The header stays (its words are the owner's); the page then ARRIVES as a failed
 * "Resend link" leaves it - the inline line in its slot, the link ready to tap instead of counting down (LiveAuth's
 * one-shot note, LiveAuthRules.opening). (2) "Verify email" and "Resend link" said "Couldn’t reach STAK. Check your
 * connection." for every failure but a deleted account, also when Firebase had answered; each failure now reads by
 * one mapping (LiveAuthRules.verificationLine).
 * Finish brief 4, A3 (2026-11-21; the owner: "pick something good that other companies do") - the words when no link
 * has gone out: the subtitle says what happened, the inline line says why, Resend link fixes it. While no link is known
 * to have gone out for this account (AuthSession.noLinkUid: per uid, in memory, kept until a send goes through, the
 * address is verified or the session is cleared - not one-shot, so the A5 pick-up's page tells the same truth) the
 * subtitle reads "We couldn’t send a verification link to {email} yet. Tap Resend link to try again.", Resend link is
 * ready at 0 s, and a "not verified yet" answer reads "Not verified yet. Tap Resend link, then open the link in your
 * email." A Resend Firebase took turns the subtitle back to "We sent ..." beside "New link sent". The title, the arrival
 * line (still one-shot) and everything else are as they were (LiveAuthRules.verificationSubtitle, notVerifiedLine).
 * Mirrors ios Onboarding/LiveEmailVerificationView.swift.
 */
@Composable
internal fun LiveEmailVerificationScreen(email: String, onBack: () -> Unit, onVerified: () -> Unit, onAccountGone: () -> Unit = onBack) {
	val u = figmaUnit()
	// Finish brief 4, A3 (2026-11-21): whether a link is known to have gone out for this account - read each time the
	// page opens (not one-shot: a page opened again tells the same truth), and turned over by a Resend Firebase took.
	var noLink by remember { mutableStateOf(LiveAuth.noLinkYet()) }
	// A7 (1): how the page opens - as it always did, or, when this session's first send failed, with that said and
	// the link ready. Read once, as the page is first composed; the note itself is dropped below, once the page is up.
	// A3: the link is ready at once whenever no link has gone out, also on an opening with no arrival line.
	val opening = remember { LiveAuthRules.opening(LiveAuth.firstSendFailure(), noLink, RESEND_SECONDS) }
	LaunchedEffect(Unit) { LiveAuth.firstSendTaken() }
	var resent by rememberSaveable { mutableIntStateOf(0) }
	var countdown by rememberSaveable { mutableIntStateOf(opening.resendWait) }
	// "Verify email" is asking Firebase - the CTA rests at its gated half strength.
	var checking by remember { mutableStateOf(false) }
	// "Resend link" is out to Firebase: a second tap waits for its answer (A6). Nothing on the page shows it.
	var resending by remember { mutableStateOf(false) }
	// The inline answer under the resend row: not verified yet, or why a call of the page's failed.
	var notice by rememberSaveable { mutableStateOf(opening.notice) }
	val view = androidx.compose.ui.platform.LocalView.current
	val scope = rememberCoroutineScope()
	val reduceMotion = com.stak.demo.ui.components.rememberReduceMotion()
	// Onboarding P1 (owner pick, 2026-11-16): "New link sent" rises in (6u, 220 ms); each new inline answer fades in (150 ms).
	val sentCard = remember { RiseState(shown = resent > 0) }
	val sentShown = resent > 0
	val wasShown = remember { booleanArrayOf(sentShown) }
	LaunchedEffect(sentShown) {
		if (sentShown && !wasShown[0]) sentCard.play(reduceMotion)
		wasShown[0] = sentShown
	}
	// The line the page arrives with (A7 (1)) is already showing: it is not a new answer, so it does not fade in.
	val noticeFade = remember { Animatable(if (opening.notice != null) 1f else 0f) }
	val arrivedWith = remember { arrayOf(opening.notice) }
	LaunchedEffect(notice) {
		val arrival = arrivedWith[0]
		arrivedWith[0] = null
		if (notice != null && arrival == null) {
			noticeFade.snapTo(0f)
			noticeFade.animateTo(1f, tween(150, easing = EaseOut))
		}
	}

	// The resend timer restarts with every send.
	LaunchedEffect(resent) {
		while (countdown > 0) {
			delay(1000)
			countdown -= 1
		}
	}

	/** Verify email: verified -> on (a returning account is signed in by now); not yet, or a call that failed -> the inline line. */
	fun check() {
		if (checking) return
		checking = true
		notice = null
		scope.launch {
			when (val found = LiveAuth.checkVerified()) {
				LiveAuth.Check.Verified -> {
					// Onboarding P1 (owner pick, 2026-11-16): a firm tap confirms, and the next page follows 300 ms later;
					// the CTA stays gated meanwhile so a second tap cannot ask again.
					com.stak.demo.ui.components.StakHaptics.confirm(view)
					delay(300)
					onVerified()
				}
				LiveAuth.Check.NotYet -> {
					checking = false
					// A3: with no link out yet, "Tap Resend link, then open the link in your email."
					notice = LiveAuthRules.notVerifiedLine(noLink)
				}
				is LiveAuth.Check.Failed -> {
					checking = false
					// A7 (2): why it failed, in words the pages already have - the connection line only when there was
					// no answer (it used to show for every failure).
					notice = LiveAuthRules.verificationLine(found.failure)
				}
				// A6: the account no longer exists - LiveAuth has forgotten its pending sign-up and session; back to
				// the page that opened this one (Create account, its fields as they are). The CTA stays gated meanwhile.
				LiveAuth.Check.Gone -> onAccountGone()
			}
		}
	}

	// O6 (owner, 2026-11-16): back from the mail app, the check runs again by itself - the same check as "Verify email",
	// its inline answer included, as the iOS twin runs it (checked against the twin, 2026-11-16: this page's own check
	// said nothing unless the address was verified). The first start is the page's own opening, not a return, so only a
	// start after a stop counts.
	var away by remember { mutableStateOf(false) }
	LifecycleEventEffect(Lifecycle.Event.ON_STOP) { away = true }
	LifecycleEventEffect(Lifecycle.Event.ON_START) {
		if (away) {
			away = false
			check()
		}
	}

	Box(modifier = Modifier.fillMaxSize().background(StakColors.Bg)) {
		AuthWatermark()
		Artboard {
			Row(modifier = Modifier.fillMaxWidth().padding(start = (20 * u).dp, top = (10 * u).dp, bottom = (4 * u).dp)) {
				AuthBackCircle(onClick = onBack)
			}
			Column(
				verticalArrangement = Arrangement.spacedBy((14 * u).dp),
				modifier = Modifier.weight(1f).fillMaxWidth().padding(horizontal = (24 * u).dp).padding(top = (14 * u).dp),
			) {
				Column(verticalArrangement = Arrangement.spacedBy((12 * u).dp)) {
					Text(
						text = "Check your email",
						style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (26 * u).sp, lineHeight = (33 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
						color = StakColors.TextPrimary,
					)
					Text(
						// A3: what happened - "We couldn’t send a verification link to {email} yet. Tap Resend link to try
						// again." while no link has gone out, else the line it always was.
						text = LiveAuthRules.verificationSubtitle(email, noLink),
						style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
						color = Auth.SubtitleGray,
					)
				}
				Spacer(modifier = Modifier.height((4 * u).dp))
				Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(start = (4 * u).dp)) {
					if (countdown > 0) {
						Text(
							text = "Resend link in ${countdown}s",
							style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp),
							color = StakColors.Muted,
						)
					} else {
						Text(
							text = "Resend link",
							style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp),
							color = Auth.LinkTeal,
							modifier = Modifier.clickable(
								interactionSource = remember { MutableInteractionSource() },
								indication = com.stak.demo.ui.theme.PressDim,
							) {
								// A fresh link, the timer re-armed, the "New link sent" card - once Firebase has taken the send
								// (A6: the card used to show at the tap, sent or not). A send that failed leaves the link as it
								// is, to tap again, with the reason in the inline line; an account that no longer exists goes back.
								if (!resending) {
									resending = true
									notice = null
									scope.launch {
										when (val sent = LiveAuth.resendVerification()) {
											LiveAuth.Resend.Sent -> {
												countdown = RESEND_SECONDS
												resent += 1
												// A3: a link went out - the subtitle now says "We sent a verification link".
												noLink = false
											}
											LiveAuth.Resend.Gone -> onAccountGone()
											// A7 (2), A8: the same mapping as "Verify email" - a send that never got a token
											// reads by the token refresh's own failure.
											is LiveAuth.Resend.Failed -> notice = LiveAuthRules.verificationLine(sent.failure)
										}
										resending = false
									}
								}
							},
						)
					}
				}
				notice?.let { line ->
					// The auth kit's inline error caption (AuthInput): Geist 11 in the error red.
					Text(
						text = line,
						style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (11 * u).sp),
						color = Auth.ErrorRed,
						modifier = Modifier.padding(start = (4 * u).dp).graphicsLayer { alpha = noticeFade.value },
					)
				}
				if (resent > 0) {
					Column(
						verticalArrangement = Arrangement.spacedBy((6 * u).dp),
						modifier = Modifier.fillMaxWidth().rise(sentCard, u).background(Auth.InputBg, RoundedCornerShape((14 * u).dp)).padding((16 * u).dp),
					) {
						Text("New link sent", style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (14 * u).sp), color = StakColors.TextPrimary)
						Text("Check your spam folder if it isn’t in your inbox in a minute.", style = TextStyle(fontFamily = Geist, fontSize = (11 * u).sp, lineHeight = (15 * u).sp, lineHeightStyle = FIGMA_LINE_BOX), color = Auth.SubtitleGray)
					}
				}
			}
			Column(
				verticalArrangement = Arrangement.spacedBy((12 * u).dp),
				modifier = Modifier.fillMaxWidth().padding(top = (8 * u).dp, bottom = (26 * u).dp),
			) {
				AuthCta(text = "Verify email", enabled = !checking, onClick = { check() })
			}
		}
	}
}
