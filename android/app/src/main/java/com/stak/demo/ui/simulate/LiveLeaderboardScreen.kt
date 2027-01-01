package com.stak.demo.ui.simulate

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.repeatOnLifecycle
import com.stak.demo.R
import com.stak.demo.ui.UserProfile
import com.stak.demo.ui.live.League
import com.stak.demo.ui.live.LeagueBoard
import com.stak.demo.ui.live.LeaguePlayerRow
import com.stak.demo.ui.live.LeagueText
import com.stak.demo.ui.onboarding.AuthBackCircle
import com.stak.demo.ui.theme.FIGMA_LINE_BOX
import com.stak.demo.ui.theme.Geist
import com.stak.demo.ui.theme.Sora
import com.stak.demo.ui.theme.StakColors
import com.stak.demo.ui.theme.fractionalSpacedBy
import kotlinx.coroutines.delay

/**
 * 07 · Simulate - the Leaderboard (CHINEDU 1:4124) for a live account (owner, 2026-11-16: "the ranking you see on
 * figma. was a place holder. in live it should show user where they rank and they can see other user where rank as
 * well" and "it should same on website and on app"). The authored page with the server's board in it: This week (the
 * trailing 7 days) and All time on the two chips (decision O2), real names, photos (O1) and returns, the caller's own
 * card - a drop reads "▼ N spots" in the down red (O4) - and the rows around it (design 9.5, 11.3). Refreshed on open,
 * on a chip and every 60 s while the app is in front (9.13). Until a board arrives - and on a board with no players
 * yet, or after a failed load with nothing kept - the You card and the explainer stand alone: a live account never
 * sees the persona's names (decision O7). Every value is the authored one from LeaderboardScreen, restated here so the
 * persona's board stays byte for byte as it was; LeaderboardScreen shows this page for a live account only.
 * Mirrors ios Simulate/LiveLeaderboardView.swift.
 */
@Composable
internal fun LiveLeaderboardScreen(onBack: () -> Unit) {
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	var period by rememberSaveable { mutableStateOf(League.WEEK) }
	val board = League.board(period)
	// On open, on a chip, and every 60 s while the app is in front (design 9.13); leaving the page ends the loop.
	val lifecycle = androidx.lifecycle.compose.LocalLifecycleOwner.current.lifecycle
	LaunchedEffect(period, lifecycle) {
		lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
			while (true) {
				League.refreshBoard(period)
				delay(60_000)
			}
		}
	}
	Column(modifier = Modifier.fillMaxSize().background(StakColors.Bg)) {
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
				text = "Leaderboard",
				style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (16 * u).sp, lineHeight = (20 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
				color = Color.White,
				modifier = Modifier.semantics { heading() },
			)
			Spacer(modifier = Modifier.weight(1f))
			// Drawn but inert, as on the authored board (an open owner question).
			Box(
				contentAlignment = Alignment.Center,
				modifier = Modifier.size((40 * u).dp).background(Sim.CardBg, CircleShape),
			) {
				Image(painterResource(R.drawable.ic_news_share), null, modifier = Modifier.size((18 * u).dp)) // 1:4145 icon/share is 18
			}
		}
		Column(
			// Fractional gaps, as the authored board (StakTest vs the 2x export of 1:4124, 2026-09-05).
			verticalArrangement = fractionalSpacedBy((16 * u).dp),
			modifier = Modifier
				.weight(1f)
				.fillMaxWidth()
				.verticalScroll(rememberScrollState())
				.padding(horizontal = (20 * u).dp)
				.padding(top = (6 * u).dp, bottom = (26 * u).dp), // 1:4146 pb 26
		) {
			Row(horizontalArrangement = Arrangement.spacedBy((8 * u).dp)) {
				LivePeriodChip("This week", selected = period == League.WEEK) { period = League.WEEK }
				LivePeriodChip("All time", selected = period == League.ALL_TIME) { period = League.ALL_TIME }
			}
			// 1:4152 season: the row is inset 2 on both sides; the right label is the server's.
			Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(horizontal = (2 * u).dp)) {
				Text(
					text = "RANKED BY RETURN",
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (10 * u).sp, lineHeight = (13 * u).sp, letterSpacing = (0.9 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = Sim.Faint,
					modifier = Modifier.semantics { heading() },
				)
				Spacer(modifier = Modifier.weight(1f))
				Text(
					text = board?.label?.ifEmpty { null } ?: if (period == League.ALL_TIME) "All time" else "Trailing 7 days",
					style = TextStyle(fontFamily = Geist, fontSize = (10 * u).sp, lineHeight = (13 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = Sim.Faint,
				)
			}
			LiveYouCard(board, period)
			if (board != null) {
				board.top.forEach { LiveLeaderRow(it) }
				// "· · ·" only where ranks are skipped between the top rows and the caller's (design 9.5).
				if (board.gapBeforeAround) {
					Text(
						text = "· · ·",
						// 1:4205: Geist Medium 13.
						style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (13 * u).sp, lineHeight = (17 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
						color = Sim.Faint,
						modifier = Modifier.align(Alignment.CenterHorizontally),
					)
				}
				board.around.forEach { LiveLeaderRow(it) }
			}
			Text(
				// X4 (lead, finish brief 5, 2026-11-22): All time drops the sentence that names This week, as the demo
				// board's All time does (lead ruling C4).
				text = LeagueText.explainer(allTime = period == League.ALL_TIME),
				// 1:4124 centres the explainer.
				style = TextStyle(fontFamily = Geist, fontSize = (11 * u).sp, lineHeight = (16 * u).sp, textAlign = androidx.compose.ui.text.style.TextAlign.Center, lineHeightStyle = FIGMA_LINE_BOX),
				color = Sim.Faint,
				modifier = Modifier.fillMaxWidth(),
			)
		}
	}
}

/** The authored period chip (1:4148: r15, fill only - the selected chip carries no hairline), tappable on the live board (decision O2). */
@Composable
private fun LivePeriodChip(label: String, selected: Boolean, onClick: () -> Unit) {
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	Box(
		modifier = Modifier
			.clip(RoundedCornerShape((15 * u).dp))
			.selectable(
				selected = selected,
				role = Role.Tab,
				interactionSource = remember { MutableInteractionSource() },
				indication = com.stak.demo.ui.theme.PressDim,
				onClick = onClick,
			)
			.background(if (selected) Sim.TealTint else Sim.CardBg)
			.padding(horizontal = (13 * u).dp, vertical = (7 * u).dp),
	) {
		Text(
			text = label,
			style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
			color = if (selected) Sim.Teal else Sim.Muted,
		)
	}
}

/**
 * The authored You card (1:4155: r14, the teal tint, no border) with the caller's photo in its 36 circle: the board's
 * own row once it is in, else the standing from GET /me (unranked "—").
 */
@Composable
private fun LiveYouCard(board: LeagueBoard?, period: String) {
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	val me = board?.me
	val standing = League.me
	val account = standing?.account
	val pct = me?.returnPct ?: (if (period == League.ALL_TIME) account?.allTimePct else account?.weekPct) ?: 0.0
	val picks = me?.picks ?: account?.picks ?: 0
	val name = UserProfile.displayName.trim()
	// The server's public initial; the account's own name's first letter, else STAK User's "S".
	val initial = me?.initial?.ifEmpty { null } ?: standing?.playerInitial ?: if (name.isEmpty()) "S" else name.take(1).uppercase()
	val photo = me?.photoURL ?: standing?.playerPhotoURL
	val change = me?.rankChange
	Row(
		verticalAlignment = Alignment.CenterVertically,
		horizontalArrangement = Arrangement.spacedBy((11 * u).dp),
		modifier = Modifier
			.fillMaxWidth()
			.clip(RoundedCornerShape((14 * u).dp))
			.background(Sim.TealTint)
			.padding(horizontal = (16 * u).dp, vertical = (14 * u).dp),
	) {
		RankText(
			rank = me?.rank?.toString() ?: "—",
			style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (16 * u).sp, lineHeight = (20 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
			color = Sim.Teal,
			box = (28 * u).dp,
		)
		LeagueAvatar(initial = initial, photoURL = photo, size = 36f, fontSize = 14f, lineHeight = 18f) // 1:4158 is 14
		Column(verticalArrangement = Arrangement.spacedBy((2 * u).dp), modifier = Modifier.weight(1f)) {
			Text("You", style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp, lineHeight = (15 * u).sp, lineHeightStyle = FIGMA_LINE_BOX), color = Color.White) // 1:4160 Sora Medium
			// X4 (lead, finish brief 5, 2026-11-22): All time drops "this week", as the demo board's All time (C4).
			Text(LeagueText.youPicks(picks, allTime = period == League.ALL_TIME), style = TextStyle(fontFamily = Geist, fontSize = (10 * u).sp, lineHeight = (13 * u).sp, lineHeightStyle = FIGMA_LINE_BOX), color = Sim.Muted)
		}
		Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy((2 * u).dp)) {
			// X5 (lead, finish brief 5, 2026-11-22; owner: "it should same on website and on app"): a zero return reads
			// "0.0%" in the website's label grey (#819ABB, its N23h rule), not "+0.0%" in teal.
			Text(LeagueText.boardPct(pct), style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (13 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX), color = if (LeagueText.printsZero(pct)) Sim.Muted else Sim.Teal)
			// "▲ 12 spots" in the authored green, "new this week", or a drop's "▼ 3 spots" in the down red (decision O4).
			// X4: All time has no move line at all - never "new this week" - as the demo board's All time (C4).
			if (period != League.ALL_TIME) {
				Text(
					LeagueText.rankChange(change),
					style = TextStyle(fontFamily = Geist, fontSize = (10 * u).sp, lineHeight = (13 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = if (LeagueText.isDrop(change)) Sim.Red else Sim.Green,
				)
			}
		}
	}
}

/** A player's row (1:4124: r12, the 32 badge circle) with their photo in the circle - other players see each person's name and photo (decision O1). */
@Composable
private fun LiveLeaderRow(row: LeaguePlayerRow) {
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	Row(
		verticalAlignment = Alignment.CenterVertically,
		horizontalArrangement = Arrangement.spacedBy((11 * u).dp),
		modifier = Modifier
			.fillMaxWidth()
			.clip(RoundedCornerShape((12 * u).dp))
			.background(Sim.CardBg)
			.padding(horizontal = (14 * u).dp, vertical = (11 * u).dp),
	) {
		RankText(
			rank = row.rank.toString(),
			style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (12 * u).sp, lineHeight = (15 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
			color = Sim.Faint,
			box = (24 * u).dp,
		)
		LeagueAvatar(initial = row.initial, photoURL = row.photoURL, size = 32f, fontSize = 13f, lineHeight = 16f)
		Column(verticalArrangement = Arrangement.spacedBy((2 * u).dp), modifier = Modifier.weight(1f)) {
			Text(
				row.displayName,
				style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp, lineHeight = (15 * u).sp, lineHeightStyle = FIGMA_LINE_BOX), // 1:4170 Sora Medium
				color = Color.White,
				maxLines = 1,
				overflow = TextOverflow.Ellipsis,
			)
			Text(LeagueText.picks(row.picks), style = TextStyle(fontFamily = Geist, fontSize = (10 * u).sp, lineHeight = (13 * u).sp, lineHeightStyle = FIGMA_LINE_BOX), color = Sim.Faint) // 1:4171 #5c6b85
		}
		// X5 (2026-11-22): a zero return reads "0.0%" in the website's label grey (N23h), every other one as before.
		Text(LeagueText.boardPct(row.returnPct), style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (12 * u).sp, lineHeight = (15 * u).sp, lineHeightStyle = FIGMA_LINE_BOX), color = if (LeagueText.printsZero(row.returnPct)) Sim.Muted else Sim.HeaderGray)
	}
}

/**
 * A rank in its authored box: a place too long for it (four digits and up) shrinks to fit, to half size at most,
 * rather than wrap or spill into the avatar - as ios's lineLimit(1) + minimumScaleFactor(0.5).
 */
@Composable
private fun RankText(rank: String, style: TextStyle, color: Color, box: Dp) {
	val measurer = rememberTextMeasurer()
	val density = LocalDensity.current
	val natural = remember(rank, style, density) { measurer.measure(rank, style, softWrap = false, maxLines = 1).size.width }
	val room = with(density) { box.toPx() }
	val scale = if (natural > room && natural > 0) (room / natural).coerceAtLeast(0.5f) else 1f
	Box(modifier = Modifier.width(box)) {
		Text(rank, style = if (scale < 1f) style.copy(fontSize = style.fontSize * scale) else style, color = color, maxLines = 1, softWrap = false)
	}
}

/**
 * The authored badge circle (#242B3D, the initial in #9EADC7) with the player's photo centre-cropped inside it when
 * they have one; the initial shows while it loads and when it fails (design 9.13). Sizes are the authored ones,
 * before the artboard unit.
 */
@Composable
internal fun LeagueAvatar(initial: String, photoURL: String?, size: Float, fontSize: Float, lineHeight: Float) {
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	Box(contentAlignment = Alignment.Center, modifier = Modifier.size((size * u).dp).background(Sim.ChipBg, CircleShape)) {
		Text(initial, style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (fontSize * u).sp, lineHeight = (lineHeight * u).sp, lineHeightStyle = FIGMA_LINE_BOX), color = Sim.BadgeInk)
		if (photoURL != null) {
			// Nothing is drawn while it loads or after it fails, so the initial beneath shows through.
			coil.compose.AsyncImage(
				model = photoURL,
				contentDescription = null,
				contentScale = ContentScale.Crop,
				modifier = Modifier.matchParentSize().clip(CircleShape),
			)
		}
	}
}
