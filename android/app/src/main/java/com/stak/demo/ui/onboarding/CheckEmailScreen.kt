package com.stak.demo.ui.onboarding

import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.stak.demo.ui.theme.Geist
import com.stak.demo.ui.theme.StakColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Resend re-arms the same 30 s countdown as the email verification step. */
private const val RESEND_SECONDS = 30

/**
 * 09 · Auth recovery — "Auth · Check your email" (Chinedu_Mobile 1:5862, 2026-10-07): the
 * sent-link confirmation. "Open mail app" opens the phone's mail client; "Resend link" sends
 * again and counts down 30 s before it can be tapped once more (no mail backend in the demo,
 * so the reset link is stak://reset). Mirrors ios CheckEmailView.swift.
 */
@Composable
fun CheckEmailScreen(email: String, onBack: () -> Unit) {
	val u = figmaUnit()
	val context = LocalContext.current
	var countdown by rememberSaveable { mutableIntStateOf(0) }
	// Shared league (owner, 2026-11-16; design 10.3): with the live config file the link is Firebase's reset email - for
	// the address typed on Forgot password (signed out) or a live account's own (Edit profile). The persona and a local
	// account stay offline: no email ever goes to the persona's authored address.
	val live = com.stak.demo.ui.live.LiveConfig.available && (!com.stak.demo.ui.Session.signedIn || com.stak.demo.ui.live.League.isLive)
	val scope = androidx.compose.runtime.rememberCoroutineScope()
	LaunchedEffect(countdown) {
		if (countdown > 0) {
			delay(1000)
			countdown -= 1
		}
	}

	Box(modifier = Modifier.fillMaxSize().background(StakColors.Bg)) {
		AuthWatermark()
		Artboard {
			Row(modifier = Modifier.fillMaxWidth().padding(start = (20 * u).dp, top = (10 * u).dp, bottom = (4 * u).dp)) {
				AuthBackCircle(onClick = onBack)
			}
			Column(modifier = Modifier.weight(1f).fillMaxWidth().padding(horizontal = (24 * u).dp).padding(top = (14 * u).dp)) {
				// Decision O11 (owner, 2026-11-16): Firebase's real link lifetime instead of the authored "15 minutes". Firebase's
				// own documentation publishes no lifetime for its reset links (checked 2026-11-16: the Admin SDK email
				// action links page, the Auth REST reference; its team calls the times unpublished and subject to change),
				// so the live page states none rather than a number Firebase does not stand behind. The demo keeps 1:5862.
				AuthRecoveryTitle(title = "Check your email", subtitle = if (live) "We sent a reset link to $email." else "We sent a reset link to $email. It expires in 15 minutes.")
			}
			Column(
				horizontalAlignment = Alignment.CenterHorizontally,
				verticalArrangement = Arrangement.spacedBy((12 * u).dp),
				modifier = Modifier.fillMaxWidth().padding(top = (8 * u).dp, bottom = (26 * u).dp),
			) {
				AuthCta(text = "Open mail app", onClick = {
					val mail = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_APP_EMAIL).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
					runCatching { context.startActivity(mail) }
				})
				if (countdown > 0) {
					Row(horizontalArrangement = Arrangement.spacedBy((5 * u).dp), verticalAlignment = Alignment.CenterVertically) {
						Text(text = "Didn’t get it?", style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp), color = StakColors.Muted)
						Text(text = "Resend link in ${countdown}s", style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp), color = StakColors.Muted)
					}
				} else {
					AuthSwitchRow(prefix = "Didn’t get it?", link = "Resend link", onClick = {
						countdown = RESEND_SECONDS
						// Shared league (2026-11-16; design 10.3): the reset email goes again; like Forgot password, the page
						// never says whether the address has an account.
						if (live) scope.launch { com.stak.demo.ui.live.LiveAuth.sendPasswordReset(email) }
					})
				}
			}
		}
	}
}
