package com.stak.demo.ui.onboarding

import com.stak.demo.ui.theme.FIGMA_LINE_BOX
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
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
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.stak.demo.R
import com.stak.demo.ui.theme.Geist
import com.stak.demo.ui.theme.Sora
import com.stak.demo.ui.theme.StakColors
import kotlinx.coroutines.launch

/**
 * Onboarding · Create account — Figma node 1554:9126 ("Auth · Sign up").
 *
 * The 10%-opacity glass ball watermark sits behind the lower half; white
 * social pills carry the real Google/Apple marks; three #181f30 inputs
 * (password with a Show/Hide toggle); sharp-cornered 51dp gradient CTA
 * (#a6e4f7 → #5da8bf → #3c98b4) with white Geist Medium label.
 */
/**
 * `onVerifyEmail`: the email path goes through Email verification first (FigJam entry flow, 2026-09-14); Google / Apple skip it via `onCreateAccount`.
 * `onAccountVerified` (finish brief 2, A5, 2026-11-16; live config only): this phone's own pending sign-up, picked up again
 * with its address already verified, goes on as the verification page continues a verified new account.
 */
@Composable
fun CreateAccountScreen(onBack: () -> Unit, onCreateAccount: () -> Unit, onSignIn: () -> Unit, onVerifyEmail: (String) -> Unit = { onCreateAccount() }, onAccountVerified: () -> Unit = onCreateAccount) {
	val u = figmaUnit()
	var email by rememberSaveable { mutableStateOf("") }
	var password by rememberSaveable { mutableStateOf("") }
	var confirm by rememberSaveable { mutableStateOf("") }
	var showPassword by rememberSaveable { mutableStateOf(false) }
	// Product audit (2026-09-05): the form validates on the tap - the CTA waits
	// for all three fields, then the rules speak inline under the field.
	var attempted by rememberSaveable { mutableStateOf(false) }
	val emailError = AuthRules.emailError(email)
	val passwordError = AuthRules.passwordError(password)
	val confirmError = AuthRules.confirmError(password, confirm)
	val filled = email.isNotBlank() && password.isNotEmpty() && confirm.isNotEmpty()
	// Shared league (2026-11-16): the website account is being made - the CTA rests at its gated half strength; what
	// the website's account system answered shows under the field it belongs to (design 9.14).
	var busy by remember { mutableStateOf(false) }
	var emailServerError by rememberSaveable { mutableStateOf<String?>(null) }
	var passwordServerError by rememberSaveable { mutableStateOf<String?>(null) }
	val scope = androidx.compose.runtime.rememberCoroutineScope()

	Box(modifier = Modifier.fillMaxSize().background(StakColors.Bg)) {
		AuthWatermark()

		Artboard {
			Row(modifier = Modifier.fillMaxWidth().padding(start = (20 * u).dp, top = (10 * u).dp, bottom = (4 * u).dp)) {
				AuthBackCircle(onClick = onBack)
			}

			Column(
				verticalArrangement = Arrangement.spacedBy((14 * u).dp),
				modifier = Modifier
					.weight(1f)
					.fillMaxWidth()
					.verticalScroll(rememberScrollState())
					.padding(horizontal = (24 * u).dp)
					.padding(top = (14 * u).dp),
			) {
				Column(verticalArrangement = Arrangement.spacedBy((12 * u).dp)) {
					Text(
						text = "Create your account",
						style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (26 * u).sp, lineHeight = (33 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
						color = StakColors.TextPrimary,
					)
					Text(
						// The authored subtitle again (owner, 2026-11-21; lead ruling C5, finish brief 4c): the account step is
						// back before the onboarding, so P13's "Save your taste and plan to your account." left with P13.
						text = "Enter your details below to continue",
						style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
						color = Auth.SubtitleGray,
					)
				}
				Spacer(modifier = Modifier.height((4 * u).dp))

				// The pills keep making a local account (decision O10, owner 2026-11-16): an email sign-up still waiting here is dropped.
				SocialPill(text = "Continue with Google", iconRes = R.drawable.ic_google_g, onClick = { com.stak.demo.ui.live.LiveAuth.forget(); onCreateAccount() })
				SocialPill(text = "Continue with Apple", iconRes = R.drawable.ic_apple_logo, onClick = { com.stak.demo.ui.live.LiveAuth.forget(); onCreateAccount() })

				AuthOrDivider()

				// P1 (owner pick, 2026-11-16): the inline errors fade in (150 ms); no shake, no error haptic.
				AuthInput(value = email, onValueChange = { email = it }, placeholder = "Email address", keyboardType = KeyboardType.Email, error = if (attempted) (emailError ?: emailServerError) else null, fadeError = true)
				AuthInput(
					value = password,
					onValueChange = { password = it },
					placeholder = "Password",
					keyboardType = KeyboardType.Password,
					hidden = !showPassword,
					trailing = { ShowHideToggle(shown = showPassword, onToggle = { showPassword = !showPassword }) },
					error = if (attempted) (passwordError ?: passwordServerError) else null,
					fadeError = true,
				)
				AuthInput(
					value = confirm,
					onValueChange = { confirm = it },
					placeholder = "Confirm Password",
					keyboardType = KeyboardType.Password,
					hidden = !showPassword,
					error = if (attempted) confirmError else null,
					fadeError = true,
				)
			}

			// CTA block — sharp-cornered gradient button, switch link, fine print.
			Column(
				horizontalAlignment = Alignment.CenterHorizontally,
				verticalArrangement = Arrangement.spacedBy((12 * u).dp),
				modifier = Modifier.fillMaxWidth().padding(top = (8 * u).dp, bottom = (26 * u).dp),
			) {
				AuthCta(text = "Create account", enabled = filled && !busy, onClick = {
					attempted = true
					if (emailError == null && passwordError == null && confirmError == null) {
						val typed = email.trim()
						// Shared league (owner, 2026-11-16; design 10.3): with the live config file the account is made in
						// the website's account system and its verification link goes out; without it, as before.
						if (!com.stak.demo.ui.live.LiveConfig.available) {
							onVerifyEmail(typed)
						} else {
							emailServerError = null
							passwordServerError = null
							busy = true
							scope.launch {
								// The sign-up itself runs in the league's scope (finish brief 2, A4, 2026-11-16): leaving this page
								// stops only this wait, so an account that was made keeps its session on the phone and only the
								// push below is skipped.
								val outcome = com.stak.demo.ui.live.LiveAuth.signUp(typed, password)
								busy = false
								when (outcome) {
									com.stak.demo.ui.live.LiveAuth.SignUp.Verify -> onVerifyEmail(typed)
									// A5: this phone's own pending sign-up, already verified - on, as the verification page goes on.
									com.stak.demo.ui.live.LiveAuth.SignUp.Verified -> onAccountVerified()
									is com.stak.demo.ui.live.LiveAuth.SignUp.Failed -> {
										val failure = outcome.failure
										if (failure == com.stak.demo.ui.live.AuthFailure.EMAIL_EXISTS || failure == com.stak.demo.ui.live.AuthFailure.INVALID_EMAIL) {
											emailServerError = failure.message
										} else {
											passwordServerError = failure.message
										}
									}
								}
							}
						}
					}
				})
				AuthSwitchRow(prefix = "Already have an account?", link = "Sign in", onClick = onSignIn)
				Text(
					text = "By continuing you agree to the Terms and Privacy Policy.",
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (10 * u).sp, textAlign = TextAlign.Center),
					color = Auth.FaintText,
					modifier = Modifier.fillMaxWidth().padding(horizontal = (24 * u).dp),
				)
			}
		}
	}
}
