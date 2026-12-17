package com.stak.demo.ui.components

import android.os.Build
import android.view.HapticFeedbackConstants
import android.view.View

/**
 * Feel in the hand (owner, 2026-11-15, round 2 "haptics + keep place + screen readers"): a haptic at
 * the named moments only - a deck swipe that commits, the deck card's Save and Unsave, a practice
 * buy that filled, a sell that went through, and Save on the stock and article pages. Light and
 * rare: never on a scroll, a drag in progress or a plain navigation tap.
 *
 * The platform View call, no library (Compose 1.7's HapticFeedbackType knows only LongPress and
 * TextHandleMove). View haptics follow the phone's own touch-feedback setting and need no
 * VIBRATE permission. The iOS twin plays .sensoryFeedback at the same moments.
 *
 * One effect per meaning, on both platforms (round 2 parity, 2026-11-16; every call site checked):
 * [tick] - a committed swipe (the Discover deck, the onboarding practice deck) and the deck's
 * Unsave; iOS .impact(weight: .light). [confirm] - the three Saves: the deck card's chip, the stock
 * page's Save, the article's bookmark and Add to STAK; iOS .impact(weight: .medium). [success] - a
 * practice buy that filled, a sell that went through; iOS .success.
 *
 * The onboarding feel pass (P1, owner pick 2026-11-16, "all"; at most one per action, none on Continue, Back or a
 * navigation tap): [select] - choosing a brand, a Goal or Risk card, a plan goal or a risk style, and flipping a
 * permission toggle; iOS .selection. [tick] also marks the last taste bar landing and the practice deck's Unsave (the
 * deck's own Unsave tick; lead ruling C3, 2026-11-21). [confirm] also marks the practice deck's Save and a verified
 * email. [success] also marks "Daily goal done" (that swipe's success replaces its tick); the You're all set ring it
 * marked too went with that page (Y1, owner 2026-11-22; finish brief 5d).
 */
internal object StakHaptics {
	/** A light selection tick (the platform's clock tick): choosing a brand, an answer card, a plan goal or a risk style; flipping a permission toggle (P1, owner, 2026-11-16). iOS .sensoryFeedback(.selection). */
	fun select(view: View) {
		view.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
	}

	/** A light tick (the platform's tick effect): a deck swipe that commits, and the softer Unsave. */
	fun tick(view: View) {
		view.performHapticFeedback(HapticFeedbackConstants.CONTEXT_CLICK)
	}

	/** A firm confirm (the platform's click effect): Save on the deck card, the stock page and the article page. */
	fun confirm(view: View) {
		view.performHapticFeedback(if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.VIRTUAL_KEY)
	}

	/** Success: a practice buy filled, a position sold. Android has no separate success effect; it is the confirm. */
	fun success(view: View) {
		confirm(view)
	}
}
