package com.stak.demo.ui.simulate

import com.stak.demo.ui.theme.FIGMA_LINE_BOX
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.ContentTransform
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import kotlinx.coroutines.launch
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.stak.demo.R
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.ui.input.pointer.pointerInput
import com.stak.demo.ui.components.sheetScrim
import com.stak.demo.ui.components.sheetSurface
import com.stak.demo.ui.onboarding.AuthBackCircle
import com.stak.demo.ui.theme.Geist
import com.stak.demo.ui.theme.Sora
import com.stak.demo.ui.theme.StakColors

// Codex audit (2026-09-04): SimPick and the six authored rows moved to
// PaperPortfolio.kt - the rows are the shared portfolio's positions now.

/**
 * 07 · Simulate — "Final · Portfolio · paper" (CHINEDU 1:4496) with the
 * Sell pills that open each pick's page (1:5003), where the sell flow lives.
 * Mirrors ios/StakDemo/Simulate/SimPortfolioView.swift.
 */
@Composable
fun SimPortfolioScreen(
	onBack: () -> Unit,
	// Codex parity audit (2026-09-04): every row opens ITS pick (1:5003) -
	// the row's ticker rides to PickDetailScreen.
	onOpenPick: (String) -> Unit,
) {
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	// The authored chips now sort the rows (FigJam Simulate board, 2026-09-14):
	// Top gainers = biggest dollar gain first, Newest = the ledger's order (a
	// fresh buy sits at the top), Worst = smallest gain first.
	var sortChip by rememberSaveable { mutableStateOf(0) }

	Box(modifier = Modifier.fillMaxSize().background(StakColors.Bg)) {
		Column(modifier = Modifier.fillMaxSize()) {
			Row(
				verticalAlignment = Alignment.CenterVertically,
				modifier = Modifier
					.fillMaxWidth()
					.background(StakColors.Bg)
					.statusBarsPadding()
					.padding(horizontal = (18 * u).dp, vertical = (8 * u).dp),
			) {
				AuthBackCircle(onClick = onBack)
				Spacer(modifier = Modifier.weight(1f))
				Text(
					text = "Your portfolio",
					style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (16 * u).sp, lineHeight = (20 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = Color.White,
					// The page heading for screen readers (owner, 2026-11-15, round 2).
					modifier = Modifier.semantics { heading() },
				)
				Spacer(modifier = Modifier.weight(1f))
				Box(
					contentAlignment = Alignment.Center,
					modifier = Modifier.size((40 * u).dp).background(Sim.CardBg, CircleShape),
				) {
					Image(painterResource(R.drawable.ic_news_share), null, modifier = Modifier.size((18 * u).dp)) // 1:4517 icon/share is 18 (exact-design audit 2026-09-04)
				}
			}
			Column(
				verticalArrangement = Arrangement.spacedBy((16 * u).dp),
				modifier = Modifier
					.weight(1f)
					.fillMaxWidth()
					.verticalScroll(rememberScrollState())
					.padding(horizontal = (20 * u).dp)
					.padding(top = (6 * u).dp, bottom = (26 * u).dp), // 1:4518 pb 26 (exact-design audit 2026-09-04)
			) {
				// 1:4519 (exact-design audit 2026-09-04): a 158x32 r13 OUTLINE in #181f30 (1px,
				// no fill) with the line inset 16 - was a filled r16 pill.
				Box(
					contentAlignment = Alignment.CenterStart,
					modifier = Modifier
						.align(Alignment.CenterHorizontally)
						.size((158 * u).dp, (32 * u).dp)
						.border((1 * u).dp, Sim.CardBg, RoundedCornerShape((13 * u).dp))
						.padding(horizontal = (16 * u).dp),
				) {
					Text(
						// Authored copy (user, 2026-09-04 (CHINEDU 07 · Simulate 423:1007): the authored look wins).
						if (PaperPortfolio.demo) "12 picks · +$240.00 all time" else "${PaperPortfolio.pickCountText} · ${PaperPortfolio.signedUsd(PaperPortfolio.allTimeGain)} all time",
						style = TextStyle(fontFamily = Geist, fontSize = (10 * u).sp, lineHeight = (13 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
						color = Sim.Muted,
					)
				}
				if (!PaperPortfolio.demo && PaperPortfolio.positions.isEmpty() && PaperPortfolio.realized.isEmpty()) {
					// A first-time user's history before the first practice buy (audit 2026-09-07):
					// the Simulate home's empty card instead of empty chrome.
					EmptyStateCard(title = "No picks yet", body = "Your first practice buy lands here with its live gain.")
				} else {
					Row(horizontalArrangement = Arrangement.spacedBy((8 * u).dp)) {
						FilterChip("Top gainers", selected = sortChip == 0) { sortChip = 0 }
						FilterChip("Newest", selected = sortChip == 1) { sortChip = 1 }
						FilterChip("Worst", selected = sortChip == 2) { sortChip = 2 }
					}
					// Codex audit (2026-09-04): the live positions - a fresh buy sits
					// at the top, a sold one drops to SOLD · REALIZED below.
					val rows = when (sortChip) {
						0 -> PaperPortfolio.positions.sortedByDescending { it.gainDollars }
						2 -> PaperPortfolio.positions.sortedBy { it.gainDollars }
						else -> PaperPortfolio.positions
					}
					rows.forEach { pos ->
						val p = pos.row
						PortfolioRow(
							badge = p.badge, ticker = p.ticker, sub = p.sub,
							amount = p.amount, pct = p.pct, up = p.up,
							// 1:4539 (exact-design audit 2026-09-04): this page's picked line is Geist Light.
							subLight = true,
							onClick = { onOpenPick(p.ticker) },
							// Prototype (read 2026-10-07): every Sell pill opens the Pick detail of ITS
							// ticker (1:4876 -> 1:5003, six edges) and the pick page's Sell opens the
							// sheet (1:5070). The sheet frames are drawn over this list - a drawing only;
							// user ruling 2026-10-07: follow the wiring.
							trailing = { SellPill(onClick = { onOpenPick(p.ticker) }) },
						)
					}
					PortfolioKicker("SOLD · REALIZED")
					PaperPortfolio.realized.forEach { r ->
						RealizedRow(r.badge, r.ticker, r.sub, r.amount, r.up)
					}
					Text(
						text = "Sell a pick and the cash returns to your balance, gain or loss.",
						// 1:4621 (exact-design audit 2026-09-04): centre-aligned across the full column, so a wrap stays centred.
						style = TextStyle(fontFamily = Geist, fontSize = (11 * u).sp, lineHeight = (14 * u).sp, textAlign = TextAlign.Center, lineHeightStyle = FIGMA_LINE_BOX),
						color = Sim.Faint,
						modifier = Modifier.fillMaxWidth(),
					)
				}
			}
		}
	}
}

@Composable
private fun FilterChip(label: String, selected: Boolean, onClick: () -> Unit = {}) {
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	Box(
		modifier = Modifier
			.clip(RoundedCornerShape((14 * u).dp))
			.background(if (selected) Sim.TealTint else Sim.CardBg)
			.clickable(interactionSource = remember { MutableInteractionSource() }, indication = com.stak.demo.ui.theme.PressDim, onClick = onClick)
			.padding(horizontal = (12 * u).dp, vertical = (6 * u).dp),
	) {
		Text(
			text = label,
			style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
			color = if (selected) Sim.Teal else Sim.Muted,
		)
	}
}

/** 60x30 outlined Sell pill (1:4543) — transparent bg under a 1px white-14% hairline, Sora 12 muted. */
@Composable
private fun SellPill(onClick: () -> Unit) {
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	Box(
		contentAlignment = Alignment.Center,
		modifier = Modifier
			.size((60 * u).dp, (30 * u).dp)
			// 1:4543 (exact-design audit 2026-09-04): a 1px white-14% hairline - not the sheets' 0.36 #343B4F.
			.border((1 * u).dp, Color(0x24FFFFFF), RoundedCornerShape((6 * u).dp))
			.clickable(
				interactionSource = remember { MutableInteractionSource() },
				indication = com.stak.demo.ui.theme.PressDim,
				onClick = onClick,
			),
	) {
		Text(
			"Sell",
			// 1:4544 (exact-design audit 2026-09-04): Sora Regular 12 in #819abb - was Medium #DCE7F7.
			style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (15 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
			color = Sim.Muted,
		)
	}
}

@Composable
private fun RealizedRow(badge: String, ticker: String, sub: String, amount: String, up: Boolean) {
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	// 1:4607 Banked (exact-design audit 2026-09-04): the whole row renders at 72%, its
	// badge at 55% inside that; ticker Sora SemiBold 12 #d3d3dd, sold line Geist
	// Light 10 #5c6b85, the banked figure Geist Regular 14 - the row used to be
	// drawn at full strength in the live rows' type.
	Row(
		verticalAlignment = Alignment.CenterVertically,
		horizontalArrangement = Arrangement.spacedBy((12 * u).dp),
		modifier = Modifier
			.fillMaxWidth()
			.alpha(0.72f)
			.clip(RoundedCornerShape((12 * u).dp))
			.background(Sim.CardBg)
			.padding(horizontal = (14 * u).dp, vertical = (12 * u).dp),
	) {
		Box(contentAlignment = Alignment.Center, modifier = Modifier.size((36 * u).dp).alpha(0.55f).background(Sim.ChipBg, CircleShape)) {
			Text(badge, style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (14 * u).sp, lineHeight = (18 * u).sp, lineHeightStyle = FIGMA_LINE_BOX), color = Sim.BadgeInk)
		}
		Column(verticalArrangement = Arrangement.spacedBy((2 * u).dp), modifier = Modifier.weight(1f)) {
			Text(ticker, style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (12 * u).sp, lineHeight = (15 * u).sp, lineHeightStyle = FIGMA_LINE_BOX), color = Sim.HeaderGray)
			Text(sub, style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Light, fontSize = (10 * u).sp, lineHeight = (13 * u).sp, lineHeightStyle = FIGMA_LINE_BOX), color = Sim.Faint)
		}
		Text(
			amount,
			style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (14 * u).sp, lineHeight = (18 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
			color = if (up) Sim.Green else Sim.Red,
		)
	}
}

/** Shared sheet scaffold for the sell flow. */
@Composable
private fun SimSheet(onDismiss: () -> Unit, onDragClose: () -> Unit = onDismiss, content: @Composable () -> Unit) {
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	// The sheet's imePadding is the only lift while it is up: no window pan on top (StakTest walk, 2026-11-16).
	com.stak.demo.ui.components.SheetKeyboardLift()
	// M3 + M4 (owner, 2026-11-21; finish brief 5): the host's rise and slide (SheetHost in Pick detail), and a drag that
	// closes the sheet with this dismiss - the confirm's close, the receipt's View portfolio, as its Back does.
	// T5 (lead, finish brief 5f, 2026-12-15): the drag's own close, [onDragClose] - the scrim's dismiss unless the host gives
	// the gesture its own way out (the receipt's onReceiptGestureClose, SellFlowHost).
	val sheet = com.stak.demo.ui.components.rememberSheetDrag(onDragClose)
	Box(modifier = Modifier.fillMaxSize()) {
		Box(
			modifier = Modifier
				.fillMaxSize()
				.sheetScrim(sheet)
				.background(Color(0x9E02050E))
				.clickable(
					interactionSource = remember { MutableInteractionSource() },
					// R7 (lead, finish brief 5, option 8 "Sheets behave. A tap inside never closes one, and the dark
					// backdrop never flickers"): a scrim takes no press look - PressDim dimmed the whole backdrop on every
					// tap. The house rule for scrims (indication = null), as Discover's ticket scrim.
					indication = null,
					onClick = onDismiss,
				),
		)
		Column(
			modifier = Modifier
				.align(Alignment.BottomCenter)
				.fillMaxWidth()
				.sheetSurface(sheet, Sim.CardBg)
				// R7 (option 8): a tap on the sheet's own surface no longer falls through to the scrim's dismiss; the sheet
				// swallows it and its controls still win the hit, as Discover's SheetScaffold (reconfirmation walk, 2026-10-07).
				.pointerInput(Unit) { detectTapGestures { } }
				.clip(RoundedCornerShape(topStart = (24 * u).dp, topEnd = (24 * u).dp))
				.background(Sim.CardBg)
				// The keyboard lifts the sheet's content (owner, 2026-11-15): the Custom amount and
				// Confirm sell stay above it while the fill runs on beneath. Zero while the keyboard
				// is down, so the authored sheet is unchanged at rest. Mirrors Discover's SheetScaffold.
				.imePadding()
				.padding(horizontal = (20 * u).dp)
				.padding(top = (10 * u).dp)
				.padding(bottom = (30 * u).dp),
		) {
			Box(
				modifier = Modifier
					.align(Alignment.CenterHorizontally)
					.padding(bottom = (18 * u).dp)
					.size((40 * u).dp, (4 * u).dp)
					.background(Sim.Track, RoundedCornerShape((2 * u).dp)),
			)
			content()
		}
	}
}

/** The sell sheets' stock row (1:4698) - the tapped pick's name, price and day move. */
@Composable
private fun PickSellRow(pick: PickSpec) {
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	Row(
		verticalAlignment = Alignment.CenterVertically,
		horizontalArrangement = Arrangement.spacedBy((11 * u).dp),
		modifier = Modifier
			.fillMaxWidth()
			.clip(RoundedCornerShape((6 * u).dp))
			.background(Sim.TealTint)
			.padding(horizontal = (14 * u).dp, vertical = (12 * u).dp),
	) {
		Box(contentAlignment = Alignment.Center, modifier = Modifier.size((38 * u).dp).background(Sim.ChipBg, CircleShape)) {
			Text(pick.badge, style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (15 * u).sp), color = Sim.BadgeInk)
		}
		Column(verticalArrangement = Arrangement.spacedBy((2 * u).dp), modifier = Modifier.weight(1f)) {
			Text(pick.company, style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (13 * u).sp), color = Color.White)
			Text("${pick.priceNow} today", style = TextStyle(fontFamily = Geist, fontSize = (10 * u).sp), color = Sim.Muted)
		}
		Text(
			pick.dayChange,
			style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp),
			color = if (pick.dayChange.startsWith("▼")) Sim.Red else Sim.Green,
		)
	}
}

/** "Sell NVDA?" confirm sheet content (1:4698), templated on the tapped pick. */
@Composable
private fun SellConfirmContent(
	pick: PickSpec,
	onConfirm: (Double) -> Unit,
	onDismiss: () -> Unit,
	/** Shared league (2026-11-16; design 11.2): a live account's sell is out to the server - Confirm sell rests in its gated look. */
	placing: Boolean = false,
	/**
	 * The chosen slice (0 All, 1 Half, 2 Custom) and Custom's dollars. The host keeps them (SellFlowHost), so a live
	 * refusal's failed sheet (decision O5) does not reset them: Try again returns to the confirm as it was left.
	 */
	slice: androidx.compose.runtime.MutableIntState,
	customText: androidx.compose.runtime.MutableState<String>,
) {
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	var mode by slice
	// Half / Custom sell a slice of the position (Codex review, PR #167): the chips
	// pick the portion; Custom takes a dollar amount up to the position value.
	var custom by customText
	val positionValue = pick.stakeValue.removePrefix("$").replace(",", "").toDoubleOrNull() ?: 0.0
	val portion = when (mode) {
		0 -> 1.0
		1 -> 0.5
		else -> custom.toDoubleOrNull()?.takeIf { it > 0.0 && positionValue > 0.0 && it <= positionValue }?.let { it / positionValue } ?: 0.0
	}
	// Owner (2026-11-15): Confirm sell is gated like the buy ticket's Confirm - half strength and
	// inert while the amount is 0 or over the position (only Custom can get there), and while a
	// live account's sell is out to the server (shared league, 2026-11-16).
	val canSell = portion > 0.0 && !placing
	// Owner (2026-11-15): picking Custom focuses its field (the sheet lifts above the keyboard,
	// SimSheet), and the keyboard's Done clears the focus again. Mirrors PracticeBuyContent.
	val customFocus = remember { FocusRequester() }
	var focusCustom by remember { mutableStateOf(false) }
	val focusManager = LocalFocusManager.current
	Column(verticalArrangement = Arrangement.spacedBy((14 * u).dp), modifier = Modifier.fillMaxWidth()) {
		Text(
			"Sell ${pick.symbol}?",
			style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (18 * u).sp),
			color = Color.White,
			// The sheet's heading for screen readers, as iOS marks it (round 2 parity, 2026-11-16).
			modifier = Modifier.semantics { heading() },
		)
		PickSellRow(pick)
		Text(
			"You hold ${pick.shares} shares from your ${pick.stakeBasis} stake.",
			style = TextStyle(fontFamily = Geist, fontSize = (12 * u).sp, lineHeight = (18 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
			color = Sim.Body,
			modifier = Modifier.fillMaxWidth(),
		)
		// 1:4846 Practice ticket (exact-design audit 2026-09-04): the value line, the
		// quick amounts and the Returning line sit 12 apart inside the sheet's 14 rhythm.
		Column(verticalArrangement = Arrangement.spacedBy((12 * u).dp), modifier = Modifier.fillMaxWidth()) {
			Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy((6 * u).dp)) {
				Text("Position value", style = TextStyle(fontFamily = Geist, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX), color = Sim.Muted)
				Text(
					pick.stakeValue,
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = Sim.Bright,
				)
			}
			Row(horizontalArrangement = Arrangement.spacedBy((8 * u).dp), modifier = Modifier.fillMaxWidth()) {
				listOf("All", "Half", "Custom").forEachIndexed { i, label ->
					val sel = i == mode
					Box(
						contentAlignment = Alignment.Center,
						modifier = Modifier
							.weight(1f)
							// 1:4853 (exact-design audit 2026-09-04): the sell chips are r6 - the buy ticket's r10 had been carried over.
							.clip(RoundedCornerShape((6 * u).dp))
							.background(if (sel) Color(0xFF0F2A38) else Color(0xFF0B1430))
							.border(
								if (sel) (0.5 * u).dp else (1 * u).dp,
								if (sel) Color(0xFF5DA8BF) else Color(0x1FFFFFFF),
								RoundedCornerShape((6 * u).dp),
							)
							.clickable(
								interactionSource = remember { MutableInteractionSource() },
								indication = com.stak.demo.ui.theme.PressDim,
							) { mode = i; if (i == 2) focusCustom = true }
							.padding(vertical = (8 * u).dp),
					) {
						Text(
							label,
							style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
							color = if (sel) Color(0xFFA6E4F7) else Color(0xFFDCE7F7),
						)
					}
				}
			}
			if (mode == 2) {
				// Custom borrows the chip chrome; a value > 0 and within the position value drives the sell.
				BasicTextField(
					value = custom,
					onValueChange = { raw -> custom = raw.filter { it.isDigit() || it == '.' }.take(9) },
					modifier = Modifier.focusRequester(customFocus),
					singleLine = true,
					keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = ImeAction.Done),
					keyboardActions = KeyboardActions(onDone = { focusManager.clearFocus() }),
					textStyle = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, color = Color(0xFFDCE7F7)),
					cursorBrush = SolidColor(Color(0xFF5DA8BF)),
					decorationBox = { inner ->
						Row(
							verticalAlignment = Alignment.CenterVertically,
							horizontalArrangement = Arrangement.spacedBy((4 * u).dp),
							modifier = Modifier
								.fillMaxWidth()
								.clip(RoundedCornerShape((6 * u).dp))
								.background(Color(0xFF0B1430))
								.border((0.5 * u).dp, Color(0xFF5DA8BF), RoundedCornerShape((6 * u).dp))
								.padding(horizontal = (12 * u).dp, vertical = (8 * u).dp),
						) {
							Text("$", style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp), color = Color(0xFFDCE7F7))
							Box(modifier = Modifier.weight(1f)) {
								if (custom.isEmpty()) Text("0.00", style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp), color = Sim.Muted)
								inner()
							}
						}
					},
				)
				// Runs after the field is attached, only for a pick of Custom (not a restored selection).
				LaunchedEffect(focusCustom) {
					if (focusCustom) {
						customFocus.requestFocus()
						focusCustom = false
					}
				}
			}
			// 1:4861 (exact-design audit 2026-09-04): the three runs share one baseline.
			Row(
				horizontalArrangement = Arrangement.spacedBy((6 * u).dp, Alignment.CenterHorizontally),
				modifier = Modifier.fillMaxWidth(),
			) {
				Text("Returning", style = TextStyle(fontFamily = Geist, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX), color = Sim.Muted, modifier = Modifier.alignByBaseline())
				Text(
					PaperPortfolio.usd(positionValue * portion),
					style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (15 * u).sp, lineHeight = (19 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = Sim.Bright,
					modifier = Modifier.alignByBaseline(),
				)
				Text("to your cash", style = TextStyle(fontFamily = Geist, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX), color = Sim.Muted, modifier = Modifier.alignByBaseline())
			}
		}
		Column(verticalArrangement = Arrangement.spacedBy((16 * u).dp), modifier = Modifier.fillMaxWidth()) {
			// 1:4866 (exact-design audit 2026-09-04): #12203e, 51 tall, under the 0.361 CTA
			// hairline and the 4% teal wash; the label is Sora Regular 14 (was Geist Medium, 52, no hairline).
			Box(
				contentAlignment = Alignment.Center,
				modifier = Modifier
					.fillMaxWidth()
					.height((51 * u).dp)
					.tealShadow(u, dy = 12.285f, blur = 12.285f, alpha = 0.04f)
					.background(Sim.DarkCta, RoundedCornerShape((6 * u).dp))
					.border((0.361 * u).dp, Sim.CtaBorder, RoundedCornerShape((6 * u).dp))
					// The buy ticket's gate (SheetCta): the same alpha, at the same place in the chain.
					.alpha(if (canSell) 1f else 0.5f)
					.clickable(
						interactionSource = remember { MutableInteractionSource() },
						indication = com.stak.demo.ui.theme.PressDim,
						enabled = canSell,
						onClick = { if (portion > 0.0) onConfirm(portion) },
					),
			) {
				Text(
					"Confirm sell",
					style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.Normal, fontSize = (14 * u).sp, lineHeight = (20.69 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = Color.White,
				)
			}
			// 1:4868 (exact-design audit 2026-09-04): hairline only - the 4% white fill was never authored.
			Box(
				contentAlignment = Alignment.Center,
				modifier = Modifier
					.fillMaxWidth()
					.height((52 * u).dp)
					.border((0.361 * u).dp, Color(0x54343B4F), RoundedCornerShape((6 * u).dp))
					.clickable(
						interactionSource = remember { MutableInteractionSource() },
						indication = com.stak.demo.ui.theme.PressDim,
						onClick = onDismiss,
					),
			) {
				Text("Back", style = TextStyle(fontFamily = Sora, fontSize = (14 * u).sp), color = Sim.Muted)
			}
		}
	}
}

/** "Position closed" success sheet content (73:855), templated on the tapped pick. */
@Composable
private fun PositionClosedContent(pick: PickSpec, onBackToSimulate: () -> Unit, onViewPortfolio: () -> Unit, full: Boolean = true) {
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	Column(
		horizontalAlignment = Alignment.CenterHorizontally,
		verticalArrangement = Arrangement.spacedBy((14 * u).dp),
		modifier = Modifier.fillMaxWidth(),
	) {
		Image(painterResource(R.drawable.ic_sheet_check), null, modifier = Modifier.size((47 * u).dp))
		Text(
			if (full) "Position closed" else "Position reduced",
			style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (18 * u).sp),
			color = Color.White,
			// The sheet's heading for screen readers, as iOS marks it (round 2 parity, 2026-11-16).
			modifier = Modifier.semantics { heading() },
		)
		PickSellRow(pick)
		Text(
			"Sold ${pick.shares} shares from your ${pick.stakeBasis} stake.",
			style = TextStyle(fontFamily = Geist, fontSize = (12 * u).sp, lineHeight = (18 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
			color = Sim.Body,
			modifier = Modifier.fillMaxWidth(),
		)
		// 73:1003 Practice ticket (exact-design audit 2026-09-04): Proceeds and the Returned line sit 12 apart.
		Column(verticalArrangement = Arrangement.spacedBy((12 * u).dp), modifier = Modifier.fillMaxWidth()) {
			Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy((6 * u).dp)) {
				Text("Proceeds", style = TextStyle(fontFamily = Geist, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX), color = Sim.Muted)
				Text(
					pick.stakeValue,
					// 73:1006 (exact-design audit 2026-09-04): the proceeds figure is Sora SemiBold 12 - was Geist Medium.
					style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (12 * u).sp, lineHeight = (15 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = Sim.Bright,
				)
			}
			// 73:1018 centres the Returned line on one baseline (the Proceeds line above stays left-aligned).
			Row(
				horizontalArrangement = Arrangement.spacedBy((6 * u).dp, Alignment.CenterHorizontally),
				modifier = Modifier.fillMaxWidth(),
			) {
				Text("Returned", style = TextStyle(fontFamily = Geist, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX), color = Sim.Muted, modifier = Modifier.alignByBaseline())
				Text(
					pick.stakeValue,
					style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (15 * u).sp, lineHeight = (19 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = Sim.Bright,
					modifier = Modifier.alignByBaseline(),
				)
				Text("to your cash (${pick.gain})", style = TextStyle(fontFamily = Geist, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX), color = Sim.Muted, modifier = Modifier.alignByBaseline())
			}
		}
		Column(verticalArrangement = Arrangement.spacedBy((16 * u).dp), modifier = Modifier.fillMaxWidth()) {
			// 73:1023 (exact-design audit 2026-09-04): the authored shadow stack is the 1% (dy
			// 49.86, blur 19.51) and 3% (dy 28.18, blur 16.62) teal layers - not the deck CTA's 9% at 12.28.
			Box(
				contentAlignment = Alignment.Center,
				modifier = Modifier
					.fillMaxWidth()
					.height((52 * u).dp)
					.tealShadow(u, dy = 49.862f, blur = 19.512f, alpha = 0.01f)
					.tealShadow(u, dy = 28.183f, blur = 16.62f, alpha = 0.03f)
					.background(
						androidx.compose.ui.graphics.Brush.verticalGradient(
							0.0889f to Color(0xFFA6E4F7),
							0.3919f to Color(0xFF5DA8BF),
							0.7255f to Color(0xFF3C98B4),
							1f to Color(0xFF3C98B4),
						),
						RoundedCornerShape((6 * u).dp),
					)
					.border((0.361 * u).dp, Sim.CtaBorder, RoundedCornerShape((6 * u).dp))
					.clickable(
						interactionSource = remember { MutableInteractionSource() },
						indication = com.stak.demo.ui.theme.PressDim,
						onClick = onBackToSimulate,
					),
			) {
				Text(
					"Back to Simulate",
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (14 * u).sp, lineHeight = (20.69 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = Color.White,
				)
			}
			// 73:1025 (exact-design audit 2026-09-04): hairline only - the 4% white fill was never authored.
			Box(
				contentAlignment = Alignment.Center,
				modifier = Modifier
					.fillMaxWidth()
					.height((52 * u).dp)
					.border((0.361 * u).dp, Color(0x54343B4F), RoundedCornerShape((6 * u).dp))
					.clickable(
						interactionSource = remember { MutableInteractionSource() },
						indication = com.stak.demo.ui.theme.PressDim,
						onClick = onViewPortfolio,
					),
			) {
				Text("View portfolio", style = TextStyle(fontFamily = Sora, fontSize = (14 * u).sp), color = Sim.Muted)
			}
		}
	}
}

/**
 * Sell -> Position-closed flow, reused by the pick detail. Confirming
 * morphs the sheet in place - the authored SMART_ANIMATE 350 ease-out
 * (1:4698 -> 73:855): content cross-fades while the height animates,
 * nothing clipped (B18).
 */
@Composable
internal fun SellFlowHost(
	// Codex parity audit (2026-09-04): the sheets sell the TAPPED pick.
	pick: PickSpec,
	onClose: () -> Unit,
	// B19: hosts route the success CTAs to their authored edges; left
	// alone they fall back to a plain close.
	onBackToSimulate: () -> Unit = onClose,
	onViewPortfolio: () -> Unit = onClose,
	// T5 (lead, finish brief 5f, 2026-12-15; review:android-5f's 5F-R2): the receipt's gesture closes - its system Back or
	// predictive back, a drag or flick down - take View portfolio's edge through this. A gesture starts the sheet's slide
	// before the edge is asked, so its host may let it through where it refuses a tap (Pick detail: the entry test alone,
	// R1); a tap - View portfolio, the scrim - starts nothing until the edge acts. Left alone, it is onViewPortfolio.
	onReceiptGestureClose: () -> Unit = onViewPortfolio,
	// The host's raise flag (M3, 2026-11-21): false while the sheet slides out (SheetHost keeps it composed for its exit),
	// so a system Back then reaches the page behind it - as DiscoverBuyFlow's `open`.
	open: Boolean = true,
) {
	var closed by rememberSaveable { mutableStateOf(false) }
	// The slice that was sold - the receipt shows it (PR #167).
	var soldPortion by rememberSaveable { mutableDoubleStateOf(1.0) }
	// Shared league (owner, 2026-11-16; design 11.2): a live account's sell fills on the server at the live price.
	val liveAccount = com.stak.demo.ui.live.League.isLive
	var selling by remember { mutableStateOf(false) }
	// A refused sell reuses the buy ticket's failed sheet (1:6036; decision O5, owner 2026-11-16).
	var failed by rememberSaveable { mutableStateOf(false) }
	var refusedStatus by rememberSaveable { mutableIntStateOf(0) }
	var refusedCode by rememberSaveable { mutableStateOf<String?>(null) }
	// One id per sheet, sent again by Try again so a lost answer never sells twice (design 9.4, OrderIds).
	var orderId by rememberSaveable { mutableStateOf(com.stak.demo.ui.live.OrderIds.mint()) }
	// The confirm's chosen slice (0 All, 1 Half, 2 Custom) and Custom's dollars, kept here so they survive a refusal:
	// Try again goes back to the confirm with the slice kept, as on iOS (checked against the twin, 2026-11-16 - inside
	// the confirm they were reset when the failed sheet took its place).
	val sellMode = rememberSaveable { mutableIntStateOf(0) }
	val sellCustom = rememberSaveable { mutableStateOf("") }
	// The server's fill for a live sell: the receipt's shares, proceeds and gain.
	var sold by remember { mutableStateOf<com.stak.demo.ui.live.LeagueTrade?>(null) }
	val scope = androidx.compose.runtime.rememberCoroutineScope()
	// A success haptic when the sell goes through (owner, 2026-11-15, round 2).
	val view = androidx.compose.ui.platform.LocalView.current
	// System Back closes the open sheet exactly like its own dismiss, the scrim tap below (owner,
	// 2026-11-15): it no longer pops the pick page from under the sheet. The host composes this
	// only while the sheet is up, and a page leaving with it stops receiving Back. Mirrors
	// DiscoverBuyFlow.
	// M2 for the sheets (owner, 2026-11-21: "Back follows your finger"; finish brief 5): with predictive back on, the
	// gesture draws the sheet down under the thumb (SheetBackHandler); `open` turns it off while the sheet slides out.
	// T5 (2026-12-15): on the receipt it is a gesture close (onReceiptGestureClose).
	com.stak.demo.ui.components.SheetBackHandler(enabled = open) { if (closed) onReceiptGestureClose() else onClose() }
	// The scrim tap is unauthored - it keeps the per-state plain dismiss.
	// T5 (2026-12-15): a drag that closes the receipt is a gesture close too (SimSheet's onDragClose).
	SimSheet(onDismiss = { if (closed) onViewPortfolio() else onClose() }, onDragClose = { if (closed) onReceiptGestureClose() else onClose() }) {
		AnimatedContent(
			// The sell's three faces: the confirm, the receipt, and a live refusal's failed sheet (O5).
			targetState = if (closed) SELL_CLOSED else if (failed) SELL_FAILED else SELL_CONFIRM,
			transitionSpec = {
				ContentTransform(
					fadeIn(tween(350, easing = EaseOut)),
					fadeOut(tween(350, easing = EaseOut)),
					sizeTransform = SizeTransform(clip = false) { _, _ -> tween(350, easing = EaseOut) },
				)
			},
			contentAlignment = Alignment.BottomCenter,
			label = "sellMorph",
		) { face ->
			if (face == SELL_CONFIRM) {
				// Codex audit (2026-09-04): Confirm sells the position exactly
				// once - cash returns, the row moves to SOLD · REALIZED - as
				// the sheet morphs into Position closed (73:855). Review
				// 2026-09-04: only a real sell morphs - a pick no longer held
				// leaves the confirm where it is.
				SellConfirmContent(pick = pick, onConfirm = { portion ->
					if (!closed && !selling && liveAccount) {
						// Shared league (owner, 2026-11-16; design 11.2): the server sells by portion (All 1, Half 0.5,
						// Custom's dollars as their share) at the live price; a refusal shows the failed sheet (O5).
						selling = true
						scope.launch {
							val outcome = com.stak.demo.ui.live.League.sell(pick.symbol, portion, orderId)
							selling = false
							when (outcome) {
								is com.stak.demo.ui.live.League.Outcome.Filled -> {
									sold = outcome.result.trade
									orderId = com.stak.demo.ui.live.OrderIds.next(orderId, filled = true)
									soldPortion = portion
									closed = true
									com.stak.demo.ui.components.StakHaptics.success(view)
								}
								is com.stak.demo.ui.live.League.Outcome.Refused -> {
									refusedStatus = outcome.refusal.status
									refusedCode = outcome.refusal.code
									failed = true
								}
							}
						}
					} else if (!closed && !liveAccount && PaperPortfolio.sell(pick.symbol, portion)) {
						soldPortion = portion; closed = true; com.stak.demo.ui.components.StakHaptics.success(view)
					}
				}, onDismiss = onClose, placing = selling, slice = sellMode, customText = sellCustom)
			} else if (face == SELL_FAILED) {
				// The stock row of the sell sheets (1:4698) in the failed sheet's template.
				val row = com.stak.demo.ui.discover.BuySpec(
					title = "Sell ${pick.symbol}?", badge = pick.badge, name = pick.company, priceLine = "${pick.priceNow} today",
					change = pick.dayChange, cashBefore = "", cashAfter = "", shares = pick.shares, symbol = pick.symbol,
				)
				com.stak.demo.ui.discover.OrderFailedContent(
					onTryAgain = { failed = false },
					onNotNow = onClose,
					spec = row,
					line = com.stak.demo.ui.live.LeagueErrors.failedLine(refusedCode?.let { com.stak.demo.ui.live.LeagueRefusal(refusedStatus, it) }),
				)
			} else {
				// A live sell's receipt reads the server's fill (design 11.2).
				val trade = sold
				PositionClosedContent(
					pick = if (trade != null) com.stak.demo.ui.live.League.soldSpec(pick, trade) else pick.slice(soldPortion),
					onBackToSimulate = onBackToSimulate,
					onViewPortfolio = onViewPortfolio,
					full = trade?.closedPosition ?: (soldPortion >= 0.999),
				)
			}
		}
	}
}

// The sell sheet's faces (SellFlowHost): the confirm (1:4698), a live refusal's failed sheet (1:6036, O5), the receipt (73:855).
private const val SELL_CONFIRM = 0
private const val SELL_FAILED = 1
private const val SELL_CLOSED = 2

/** The spec for a slice of a position - a partial sell's receipt (PR #167): shares, value, basis and gain scaled. */
private fun PickSpec.slice(portion: Double): PickSpec {
	if (portion >= 0.999) return this
	val gainAbs = gain.removePrefix("+").removePrefix("-").removePrefix("$").replace(",", "").toDoubleOrNull() ?: 0.0
	val signedGain = if (gain.startsWith("-")) -gainAbs else gainAbs
	val value = stakeValue.removePrefix("$").replace(",", "").toDoubleOrNull() ?: 0.0
	val basis = stakeBasis.removePrefix("$").replace(",", "").toDoubleOrNull() ?: 0.0
	return copy(
		shares = String.format(java.util.Locale.US, "%.4f", (shares.toDoubleOrNull() ?: 0.0) * portion),
		stakeValue = PaperPortfolio.usd(value * portion),
		stakeBasis = PaperPortfolio.stakeLabel(basis * portion),
		gain = PaperPortfolio.signedUsd(signedGain * portion),
	)
}
