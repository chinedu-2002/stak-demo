package com.stak.demo.ui.profile

import android.content.Intent
import android.net.Uri
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.stak.demo.R
import com.stak.demo.ui.Session
import com.stak.demo.ui.UserProfile
import com.stak.demo.ui.onboarding.figmaUnit
import com.stak.demo.ui.simulate.PaperPortfolio
import com.stak.demo.ui.theme.FIGMA_LINE_BOX
import com.stak.demo.ui.theme.Geist
import com.stak.demo.ui.theme.Sora
import kotlinx.coroutines.launch

/**
 * 08 · Profile — "Profile · hub" (Chinedu_Mobile 1:5665, 2026-10-07; replaces the
 * CHINEDU 171:995 hub). Fixed top bar (back circle, "Profile", the Edit link), the 72
 * avatar with its teal ring and the name, YOUR STAK (Taste & risk profile / Paper
 * portfolio / Leaderboard rank), ACCOUNT (Notifications / Contact support / Terms of
 * service / Privacy policy), the Log out hairline and the red Delete account line.
 * Mirrors ios Profile/ProfileView.swift.
 */
@Composable
fun ProfileScreen(
	onBack: () -> Unit,
	onLogOut: () -> Unit = {},
	/** ACCOUNT rows: Notifications -> SettingsKind.NOTIFICATIONS, Contact support -> SettingsKind.HELP. */
	onOpenSetting: (String) -> Unit = {},
	onEditProfile: () -> Unit = {},
	onOpenTasteRisk: () -> Unit = {},
	onOpenPortfolio: () -> Unit = {},
	onOpenLeaderboard: () -> Unit = {},
	/**
	 * Delete account confirmed on the persona or a local account: the session is gone (Session.deleteAccount ran). A
	 * live account's wipe is StakRoot's, once the server has deleted it (AuthSession.ended).
	 */
	onAccountDeleted: () -> Unit = {},
	/**
	 * J1 (= W13; owner, 2026-12-16: "Fix first, then commit" - "Fix the log-out bug in both apps"; lead, finish brief 5j;
	 * walk 7c's G/w3: two quick taps at the top edge of Edit profile's Save changes signed the account out - the second
	 * landed on this page's Log out, which the pop had just uncovered): may a control on this page that acts at once - it
	 * does its work here instead of pushing a page - act now? The nav host's mayPop (BackRest.answers, R1): on the hub a
	 * pop has just uncovered, such a control waits for the same rest as Back, until that pop has played out; a tap after
	 * that, or on a hub reached by a push, acts as before. Asked by Delete account's line (it unfolds its confirmation in
	 * place), Delete my account (it deletes the account), Terms of service and Privacy policy (each opens the browser);
	 * Log out asks it in the nav host. The YOUR STAK and ACCOUNT rows that open a page and the Edit link push a page,
	 * single-top, and do not ask (brief 5j).
	 */
	mayAct: () -> Boolean = { true },
) {
	val u = figmaUnit()
	val context = LocalContext.current
	var confirmDelete by rememberSaveable { mutableStateOf(false) }
	// Decision O9 (owner, 2026-11-16): a live account's server account is being deleted - the button rests at half strength.
	var deleting by remember { mutableStateOf(false) }
	// Why the last server delete did not go through; the account was left as it was (decision O9).
	var deleteError by rememberSaveable { mutableStateOf<String?>(null) }
	// The account this page opened for is a live one: its Delete account sentence says "everywhere" (lead ruling,
	// 2026-11-16). Read once, so the sentence does not change under the page's exit once the delete has signed the
	// account out.
	val liveAccount = remember { com.stak.demo.ui.live.League.isLive }
	val scope = androidx.compose.runtime.rememberCoroutineScope()
	ProfilePageScaffold(
		title = "Profile",
		onBack = onBack,
		trailing = {
			Text(
				text = "Edit",
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (13 * u).sp, lineHeight = (17 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
				color = Prof.Accent,
				modifier = Modifier.clickable(interactionSource = remember { MutableInteractionSource() }, indication = com.stak.demo.ui.theme.PressDim, onClick = onEditProfile),
			)
		},
	) {
		ProfileContent(scroll = rememberScrollState(), horizontalAlignment = Alignment.CenterHorizontally) {
			// Avatar block (1:5667): the 72 circle with its 2 teal ring, 16 under it the name.
			Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy((16 * u).dp)) {
				Box(
					contentAlignment = Alignment.Center,
					modifier = Modifier
						.size((72 * u).dp)
						.background(Prof.AvatarBg, CircleShape)
						.border((2 * u).dp, Prof.Accent, CircleShape)
						.clip(CircleShape),
				) {
					val photo = UserProfile.photoUri
					if (photo != null) {
						coil.compose.AsyncImage(
							model = photo,
							contentDescription = null,
							contentScale = androidx.compose.ui.layout.ContentScale.Crop,
							modifier = Modifier.matchParentSize().clip(CircleShape),
						)
					} else {
						Text(
							text = UserProfile.greetingName.take(1).uppercase(),
							style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (24.75 * u).sp, lineHeight = (31 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
							color = Prof.AvatarInk,
						)
					}
				}
				Text(
					text = UserProfile.greetingName,
					style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (20 * u).sp, lineHeight = (25 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = Color.White,
				)
			}
			SectionLabel("YOUR STAK")
			ProfileCard {
				// "Taste & risk", the page it opens (owner, 2026-11-21: "is best to shorten the words"; was "Taste & risk profile").
				ProfileRow(label = "Taste & risk", value = ProfileTaste.summary(), onClick = onOpenTasteRisk)
				// Live from the shared paper portfolio (product audit, 2026-09-05).
				ProfileRow(label = "Paper portfolio", value = PaperPortfolio.wholeUsd(PaperPortfolio.portfolioValue), onClick = onOpenPortfolio)
				ProfileRow(label = "Leaderboard rank", value = PaperPortfolio.weekRank?.let { "#$it this week" } ?: "Unranked", onClick = onOpenLeaderboard)
			}
			SectionLabel("ACCOUNT")
			ProfileCard {
				ProfileRow(label = "Notifications", icon = R.drawable.ic_prof_bell) { onOpenSetting(SettingsKind.NOTIFICATIONS) }
				ProfileRow(label = "Contact support", icon = R.drawable.ic_prof_support) { onOpenSetting(SettingsKind.HELP) }
				// J1 (finish brief 5j): the two rows that open the browser act at once - each waits for the rest (mayAct).
				ProfileRow(label = "Terms of service", icon = R.drawable.ic_prof_terms) { if (mayAct()) runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(TERMS_URL))) } }
				ProfileRow(label = "Privacy policy", icon = R.drawable.ic_prof_privacy) { if (mayAct()) runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(PRIVACY_URL))) } }
			}
			// Log out (1:5708): the hairline button. Its authored teal drop-shadow stack casts from a
			// fill-less shape, so Figma renders nothing under it - no glow (verified 2026-09-05).
			Box(
				contentAlignment = Alignment.Center,
				modifier = Modifier
					.fillMaxWidth()
					.height((52 * u).dp)
					.border((0.36 * u).dp, Prof.Hairline, RoundedCornerShape((6 * u).dp))
					.clickable(interactionSource = remember { MutableInteractionSource() }, indication = com.stak.demo.ui.theme.PressDim) { onLogOut() },
			) {
				Text(
					text = "Log out",
					style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.Normal, fontSize = (14 * u).sp, lineHeight = (18 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = Prof.Muted,
				)
			}
			// Delete account (1:5710): Geist Medium 13 red at 85%; a tap unfolds the confirmation the
			// FigJam App settings page carried (2026-09-14) - the wipe itself is unchanged.
			// J1 (finish brief 5j): that unfolding is in place, so the tap waits for the rest (mayAct); so does the wipe below.
			Text(
				text = "Delete account",
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (13 * u).sp, lineHeight = (17 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
				color = Prof.Red,
				textAlign = TextAlign.Center,
				modifier = Modifier
					.fillMaxWidth()
					.alpha(0.85f)
					.clickable(interactionSource = remember { MutableInteractionSource() }, indication = com.stak.demo.ui.theme.PressDim) { if (mayAct()) confirmDelete = !confirmDelete },
			)
			AnimatedVisibility(visible = confirmDelete) {
				Column(
					verticalArrangement = Arrangement.spacedBy((10 * u).dp),
					modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape((16 * u).dp)).background(Prof.CardBg).padding((14 * u).dp),
				) {
					Text(
						// Lead ruling (2026-11-16; decision O9): a live account is deleted on the STAK server too, so its sentence
						// says everywhere; the persona and a local account keep the phone-only sentence (DeleteAccountText).
						text = com.stak.demo.ui.live.DeleteAccountText.warning(liveAccount),
						style = TextStyle(fontFamily = Geist, fontSize = (12 * u).sp, lineHeight = (17 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
						color = Prof.Body,
					)
					Box(
						contentAlignment = Alignment.Center,
						modifier = Modifier
							.fillMaxWidth()
							.height((44 * u).dp)
							.clip(RoundedCornerShape((6 * u).dp))
							// The gated look while a live account's server delete is out (O9).
							.alpha(if (deleting) 0.5f else 1f)
							.background(Color(0x33E5484D))
							.clickable(interactionSource = remember { MutableInteractionSource() }, indication = com.stak.demo.ui.theme.PressDim, enabled = !deleting) {
								// J1 (finish brief 5j): a tap the rest refuses deletes nothing and starts nothing.
								if (!mayAct()) return@clickable
								if (com.stak.demo.ui.live.League.isLive) {
									// Decision O9 (owner, 2026-11-16; design 10.3): a live account's Delete also deletes the server
									// account (DELETE /api/me) first; if that fails nothing is wiped, the account stays signed in and
									// the line under the button says so.
									deleting = true
									deleteError = null
									scope.launch {
										val failed = com.stak.demo.ui.live.LiveAuth.deleteServerAccount()
										// Gone on the server - by this call, or by an earlier one whose answer was lost (lead ruling L3,
										// 2026-11-16): no failure to report. StakRoot wipes the phone and opens Create account
										// (AuthSession.ended), and the button stays gated until this page leaves.
										if (failed != null) {
											deleting = false
											deleteError = com.stak.demo.ui.live.DeleteAccountText.failed(failed)
										}
									}
								} else {
									Session.deleteAccount()
									onAccountDeleted()
								}
							},
					) {
						Text("Delete my account", style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (13 * u).sp), color = Prof.Red)
					}
					deleteError?.let { line ->
						// The auth kit's inline error caption (AuthInput): Geist 11 in the negative red (#E5484D).
						Text(
							text = line,
							style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (11 * u).sp),
							color = Prof.Red,
							modifier = Modifier.fillMaxWidth(),
						)
					}
				}
			}
		}
	}
}
