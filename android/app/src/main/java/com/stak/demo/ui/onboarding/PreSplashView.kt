package com.stak.demo.ui.onboarding

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.graphics.Color
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.annotation.FontRes
import androidx.core.content.res.ResourcesCompat
import com.stak.demo.R
import com.stak.demo.ui.components.StakFit
import com.stak.demo.ui.components.StakOrientation
import kotlin.math.roundToInt

/**
 * The 00 Splash frame (Figma 1:926) drawn with plain views — the app's FIRST frame.
 *
 * Android 12+ keeps the OS launch window up (a flat navy blank; the user ruled
 * out an icon on it, 2026-09-05) until the activity draws its first frame. That
 * frame used to wait for the Compose runtime to load and compose, which is
 * seconds in a debug build, so the blank lingered. These views draw within
 * milliseconds of the activity's creation, then [SplashScreen] takes over with
 * the same geometry, so the hand-off is invisible and the user only ever sees
 * the 00 Splash. Every number is SplashScreen's: a 390x844 canvas anchored to
 * the top, scaled uniformly to the window's unit about its top-centre, centred on navy.
 *
 * Centred the way Compose centres (finish brief 3, A2, 2026-11-17). A view's own gravity halves the free width
 * with integer division, so a positive odd one loses its half pixel, where Compose rounds the half UP (Math.round
 * of the float half, read in the build's Compose 1.7.2), and Compose rounds every node on its own. So the column
 * in the canvas, the mark and each line in the column sat a pixel further left here at each such level, and the
 * canvas wherever Compose's two or three rounded steps (frame, column, canvas) came to more than the views' one;
 * at the hand-over the mark and the type stepped right by 1 to 2 px (StakTest walk, 2026-11-16: mark +2, title +1,
 * subtitle +2 at 411x914 dp; mark +1.5, title +2 at 360x640 dp). The views keep their gravity for the first pass;
 * [onLayout] then puts each one at the x [PreSplashPlacement] works out, level by level as StakWindow, its phone
 * column and SplashScreen place theirs. No size, offset, scale or pivot changed.
 * X3 (lead, finish brief 5, 2026-11-22) then took the canvas' pivot and scale from Compose's own arithmetic as well -
 * half the rounded canvas and the fit's unit (PreSplashPlacement.canvasPivotX, canvasScale) - so the two frames match
 * to the bit, not to a few hundredths of a pixel.
 *
 * On a large screen's window wider than the phone column - a tablet, an open foldable - the glass ball runs past
 * the column's edge into the navy beside it, whole, until the window's edge clips it (owner, 2026-11-21: "Let it run
 * past"; StakFit.splashRunsPast). This view's clipChildren used to hold the canvas to its own 390x844 box - the
 * straight vertical line through the ball on a tablet - so there it stops clipping the canvas ([onSizeChanged]), as
 * SplashScreen's frame and column stop clipping theirs: both frames draw the whole ball at the same place, and the
 * hand-over stays invisible. On a phone the clip stays, a phone under "shrink" with thin navy sides included
 * ("phones unchanged"; parity check, 2026-11-21): not a pixel moves there.
 */
class PreSplashView(context: Context) : FrameLayout(context) {
	private val density = resources.displayMetrics.density
	private fun px(dp: Double): Float = (dp * density).toFloat()
	private fun ipx(dp: Double): Int = px(dp).roundToInt()

	// The three centred views and their column, kept by name so onLayout can place them (A2); each is built
	// exactly as it was inside the canvas.
	private val mark = ImageView(context).apply {
		setImageResource(R.drawable.ic_stak_logo_mark)
		contentDescription = "STAK"
		layoutParams = LinearLayout.LayoutParams(ipx(49.43), ipx(49.43))
	}
	private val title = text("Welcome to STAK", R.font.sora_semibold, 29.87f, 1f, topDp = 37.0)
	private val subtitle = text("The stock market finally speaks\nyour language", R.font.geist_light, 16f, 0.7f, topDp = 10.0)

	// Logo mark / 37 / "Welcome to STAK" / 10 / subtitle, centred, at (0.3, 334.49).
	private val column = LinearLayout(context).apply {
		orientation = LinearLayout.VERTICAL
		gravity = Gravity.CENTER_HORIZONTAL
		layoutParams = LayoutParams(
			LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT, Gravity.TOP or Gravity.CENTER_HORIZONTAL,
		)
		translationX = ipx(0.3).toFloat()
		translationY = ipx(334.49).toFloat()
		addView(mark)
		addView(title)
		addView(subtitle)
	}

	private val canvas = FrameLayout(context).apply {
		layoutParams = LayoutParams(ipx(390.0), ipx(844.0), Gravity.TOP or Gravity.CENTER_HORIZONTAL)
		// Half the canvas as laid out, in whole pixels - the pivot Compose's TransformOrigin(0.5f, 0f) takes from the
		// canvas node's rounded width (X3, lead, finish brief 5, 2026-11-22). px(390)/2 stood here: at density 2.625 the
		// canvas is 1024 px and that pivot 511.875, so this frame sat 0.007-0.030 px left of the Compose frame.
		pivotX = PreSplashPlacement.canvasPivotX(ipx(390.0))
		pivotY = 0f

		// Glass ball — 394 square rotated 48.43°, top-left (183.8, 23).
		addView(ImageView(context).apply {
			setImageResource(R.drawable.splash_glass_ball)
			scaleType = ImageView.ScaleType.FIT_XY
			layoutParams = LayoutParams(ipx(394.0), ipx(394.0))
			// Whole pixels, like Compose's offset() rounds them.
			translationX = ipx(183.8).toFloat()
			translationY = ipx(23.0).toFloat()
			rotation = 48.43f
		})

		addView(column)
	}

	/** StakWindow's fit of this window, taken beside the scale ([onSizeChanged]); null until the view has a size. */
	private var fit: StakFit? = null

	init {
		setBackgroundColor(BG)
		addView(canvas)
	}

	override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
		super.onSizeChanged(w, h, oldw, oldh)
		// SplashScreen's scale: the window's unit, min(width / 390, height / 844) (owner pick C, 2026-11-16). The
		// canvas is centred and pivots about its top centre, so a height-set unit centres it on the navy ground.
		// On a large screen StakWindow fits the window less a tappable taskbar (StakTest size walk, 2026-11-16):
		// the same band comes off the height here, so the hand-over still lands on SplashScreen's unit. A phone
		// has no band: h is divided as it always was.
		val activity = context as? Activity
		val large = activity != null && StakOrientation.largeScreen(activity)
		val block = if (large) StakOrientation.bottomBlockPx(this) ?: 0 else 0
		// The frame and the phone column StakWindow will lay out in this window, from the same size and the same
		// band: onLayout centres the canvas in them as Compose does (A2).
		val measured = StakFit.of(w, h, density, block)
		fit = measured
		// The scale is that fit's own unit - the very float figmaUnit() hands SplashScreen (X3, lead, finish brief 5,
		// 2026-11-22). min(w / px(390), fitted h / px(844)) stood here: the same number by arithmetic, but divided in
		// another order, so it could land one ulp off Compose's - with the pivot, the last sub-pixel step of the hand-over.
		val scale = PreSplashPlacement.canvasScale(measured)
		canvas.scaleX = scale
		canvas.scaleY = scale
		// "Let it run past" (owner, 2026-11-21): on a large screen whose column is narrower than the window the
		// canvas is not held to its box, so the glass ball runs on past the column to the window's edge, as
		// SplashScreen draws it. A phone keeps the clip it always had, one under "shrink" too
		// (StakFit.splashRunsPast; parity check, 2026-11-21).
		clipChildren = !measured.splashRunsPast(large)
	}

	override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
		// The first pass, by gravity: every size, the top anchor and each view's vertical place are final here.
		super.onLayout(changed, left, top, right, bottom)
		// Then each centred view moves to Compose's x - 0 or 1 px to the right of where gravity left it (A2).
		val fit = fit ?: return
		place(canvas, PreSplashPlacement.canvasLeft(fit, windowPx = right - left, canvasPx = canvas.width, density = density))
		// The 0.3 offset stays the column's translation, as Compose's offset() is added to its aligned place.
		place(column, PreSplashPlacement.centred(canvas.width, column.width))
		val lefts = PreSplashPlacement.columnLefts(markPx = mark.width, titlePx = title.width, subtitlePx = subtitle.width)
		place(mark, lefts.mark)
		place(title, lefts.title)
		place(subtitle, lefts.subtitle)
	}

	/** Moves a laid-out view sideways to `left`, in its parent's pixels; its size and its top stay. */
	private fun place(view: View, left: Int) {
		if (view.left != left) view.offsetLeftAndRight(left - view.left)
	}

	// The copy is the authored frame's, identical to SplashScreen's literals.
	@SuppressLint("SetTextI18n")
	private fun text(copy: String, @FontRes font: Int, sizeSp: Float, alpha: Float, topDp: Double): TextView =
		TextView(context).apply {
			text = copy
			typeface = ResourcesCompat.getFont(context, font)
			setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp)
			setTextColor(Color.WHITE)
			this.alpha = alpha
			gravity = Gravity.CENTER_HORIZONTAL
			includeFontPadding = false // Compose Text's default; keeps the same line box
			layoutParams = LinearLayout.LayoutParams(
				LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT,
			).apply { topMargin = ipx(topDp) }
		}

	private companion object {
		/**
		 * StakColors.Bg — a plain int, so this view draws without Compose's colour classes. (It does share
		 * StakWindow's arithmetic - StakOrientation, and since 2026-11-17 StakFit - which is plain numbers.)
		 */
		const val BG = 0xFF0A1020.toInt()
	}
}

/**
 * Where Compose puts what PreSplashView centres, in whole pixels (finish brief 3, A2, 2026-11-17), kept free of
 * views so the JVM unit tests check it. Every level is Compose 1.7.2's own centring - Alignment.TopCenter in a
 * Box, wrapContentSize(TopCenter), Alignment.CenterHorizontally in a Column - which all end in
 * BiasAlignment's `((space - size).toFloat() / 2f).fastRoundToInt()`, and fastRoundToInt is Math.round on
 * Android: an odd free width's half pixel goes to the LEFT gap, a negative one's too (Math.round(-94.5f) is
 * -94). Read in the sources of the versions the build packages (ui, ui-util and foundation-layout 1.7.2).
 */
internal object PreSplashPlacement {
	/** A thing `size` wide centred in `space`, as Compose places it: the left gap in px (negative when it overhangs). */
	fun centred(space: Int, size: Int): Int = Math.round((space - size) / 2f)

	/** A dp size in the px Compose lays it out at (Density.roundToPx: Math.round of dp x density). */
	fun roundToPx(dp: Float, density: Float): Int = Math.round(dp * density)

	/**
	 * The canvas' pivot x: half its laid-out width in px, as Compose's TransformOrigin(0.5f, 0f) is half the canvas node's
	 * rounded width (X3, lead, finish brief 5, 2026-11-22) - not half of 390 dp in unrounded px.
	 */
	fun canvasPivotX(canvasPx: Int): Float = canvasPx / 2f

	/** The canvas' scale: the window fit's own unit, the float figmaUnit() hands SplashScreen (X3). */
	fun canvasScale(fit: StakFit): Float = fit.u

	/**
	 * The splash canvas' left edge in the window, level by level as Compose reaches it:
	 * 1. StakWindow's frame, `fit.frameWidth` wide, centred in the window (the whole window when its width sets
	 *    the unit - every phone of standard size - so this step is 0 there);
	 * 2. on a wide window only, the page's one phone column, `fit.columnWidth` wide, centred in the two-column
	 *    frame (StakNavHost's PhoneColumn);
	 * 3. SplashScreen's 390 dp canvas centred in that page - overhanging it by the same rule where the page is
	 *    the narrower one (a 360 dp phone; a column whose unit is under 1).
	 * Each step is rounded on its own, as each is its own layout node: at 360x640 dp (720x1280 px at density 2)
	 * the frame is 591 px, so the steps are 65 and -94, the canvas starts at -29, and the views' single centring
	 * gave -30.
	 */
	fun canvasLeft(fit: StakFit, windowPx: Int, canvasPx: Int, density: Float): Int {
		val frame = roundToPx(fit.frameWidth.value, density)
		var left = centred(windowPx, frame)
		var page = frame
		if (fit.wide) {
			// Modifier.width never exceeds what its parent offers.
			val column = minOf(roundToPx(fit.columnWidth.value, density), frame)
			left += centred(frame, column)
			page = column
		}
		return left + centred(page, canvasPx)
	}

	/** The left edges of the mark and the two texts inside their column, in the column's px. */
	class ColumnLefts(val mark: Int, val title: Int, val subtitle: Int)

	/**
	 * SplashScreen nests two columns: the mark over the title, and that pair over the subtitle. So the pair is as
	 * wide as the wider of its two, the column as wide as the wider of the pair and the subtitle - the width the
	 * views' one LinearLayout measures too - and each is centred in the one above it, rounded at each level.
	 */
	fun columnLefts(markPx: Int, titlePx: Int, subtitlePx: Int): ColumnLefts {
		val pair = maxOf(markPx, titlePx)
		val column = maxOf(pair, subtitlePx)
		val pairLeft = centred(column, pair)
		return ColumnLefts(
			mark = pairLeft + centred(pair, markPx),
			title = pairLeft + centred(pair, titlePx),
			subtitle = centred(column, subtitlePx),
		)
	}
}
