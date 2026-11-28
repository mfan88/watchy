package me.watchy.tv

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.text.TextUtils
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import androidx.core.graphics.ColorUtils
import coil.dispose

/**
 * Home, Netflix style: a big hero for one game (the first live one on launch) with its
 * Watch button and stream chips, and rows of game cards below ("Live now", "Starting soon").
 * Focusing a card makes the hero follow it and collapses the hero's buttons so the rows
 * slide up; Up from the first row brings the buttons back for that game.
 * Design: Figma "Misc" file, page "Watchy TV — Home (Netflix style)" (1920×1080 px = 960×540 dp).
 */
@SuppressLint("ViewConstructor")
class HomeView(ctx: Context, private val onPlay: (Channel) -> Unit) : FrameLayout(ctx) {
    var error: String? = null

    private var games: List<Game>? = null
    private var hero: Game? = null
    private var compact = false
    private val cardIds = HashMap<String, Int>() // game title -> card view id

    // Backdrop: matchup art on the right, faded into the background on the left and bottom.
    private val art = ImageView(ctx).apply { scaleType = ImageView.ScaleType.CENTER_CROP }
    private val glow = View(ctx)
    private val backdrop = FrameLayout(ctx).apply {
        val artW = ctx.dp(672); val artH = ctx.dp(378)
        addView(art, LayoutParams(artW, artH, Gravity.TOP or Gravity.END))
        addView(View(ctx).apply { background = fade(GradientDrawable.Orientation.LEFT_RIGHT, 1f, 0.85f, 0f) },
            LayoutParams(ctx.dp(380), artH, Gravity.TOP or Gravity.END).apply { marginEnd = artW - ctx.dp(380) })
        addView(View(ctx).apply { background = fade(GradientDrawable.Orientation.TOP_BOTTOM, 0f, 0.85f, 1f) },
            LayoutParams(MATCH, ctx.dp(210)).apply { topMargin = artH - ctx.dp(210) })
        addView(View(ctx).apply { background = fade(GradientDrawable.Orientation.TOP_BOTTOM, 0.75f, 0.3f, 0f) }, LayoutParams(MATCH, ctx.dp(110)))
        addView(glow, LayoutParams(MATCH, MATCH))
    }

    // Hero
    private val badge = ctx.text("", 12f, label = true).apply { letterSpacing = 0.1f; setPadding(ctx.dp(8), ctx.dp(3), ctx.dp(9), ctx.dp(3)) }
    private val eyebrow = ctx.text("", 12f, R.color.text_dim, label = true).apply { letterSpacing = 0.12f }
    private val logoA = ImageView(ctx).apply { scaleType = ImageView.ScaleType.FIT_CENTER }
    private val logoB = ImageView(ctx).apply { scaleType = ImageView.ScaleType.FIT_CENTER }
    private val logos = LinearLayout(ctx).apply {
        gravity = Gravity.CENTER_VERTICAL
        addView(logoA, lp(ctx.dp(81), ctx.dp(54)))
        addView(ctx.text("@", 18f, R.color.text_faint, bold = true), lp().apply { setMargins(ctx.dp(4), 0, ctx.dp(4), 0) })
        addView(logoB, lp(ctx.dp(81), ctx.dp(54)))
    }
    private val title = ctx.text("", 38f, bold = true).apply { letterSpacing = -0.015f; maxLines = 1; ellipsize = TextUtils.TruncateAt.END }
    private val meta = ctx.text("", 14f, R.color.text_dim).apply { maxLines = 1; ellipsize = TextUtils.TruncateAt.END }
    private val progFill = View(ctx).apply { background = rounded(ctx.color(R.color.live), ctx.dp(2)) }
    private val progRest = View(ctx)
    private val progText = ctx.text("", 11f, R.color.text_dim, label = true)
    private val progress = LinearLayout(ctx).apply {
        gravity = Gravity.CENTER_VERTICAL
        addView(LinearLayout(ctx).apply {
            background = rounded(0x2EFFFFFF, ctx.dp(2))
            addView(progFill, lp(0, MATCH)); addView(progRest, lp(0, MATCH))
        }, lp(ctx.dp(220), ctx.dp(3)).apply { marginEnd = ctx.dp(10) })
        addView(progText)
    }
    private val watch = glassPill(ctx).apply {
        setPadding(ctx.dp(18), ctx.dp(10), ctx.dp(22), ctx.dp(10))
        addView(ImageView(ctx).apply {
            setImageResource(R.drawable.ic_play)
            imageTintList = ctx.resources.getColorStateList(R.color.glass_text, ctx.theme)
            isDuplicateParentStateEnabled = true
        }, lp(ctx.dp(14), ctx.dp(14)).apply { marginEnd = ctx.dp(7) })
        addView(ctx.text("Watch live", 15f, label = true).apply {
            setTextColor(ctx.resources.getColorStateList(R.color.glass_text, ctx.theme)); isDuplicateParentStateEnabled = true
        })
        setOnClickListener { hero?.let { onPlay(it.feeds.first()) } }
    }
    private val chips = LinearLayout(ctx).apply { gravity = Gravity.CENTER_VERTICAL; clipChildren = false; clipToPadding = false }
    private val actions = LinearLayout(ctx).apply {
        gravity = Gravity.CENTER_VERTICAL
        clipChildren = false
        clipToPadding = false
        addView(watch)
        addView(View(ctx).apply { setBackgroundColor(0x29FFFFFF) }, lp(ctx.dp(1), ctx.dp(24)).apply { setMargins(ctx.dp(10), 0, ctx.dp(2), 0) })
        addView(HorizontalScrollView(ctx).apply {
            isHorizontalScrollBarEnabled = false
            clipChildren = false
            clipToPadding = false
            setPadding(ctx.dp(8), ctx.dp(6), ctx.dp(48), ctx.dp(6))
            addView(chips)
        }, lp(MATCH))
    }
    private val hint = LinearLayout(ctx).apply {
        gravity = Gravity.CENTER_VERTICAL
        addView(ctx.text("OK", 9f, label = true).apply {
            background = GradientDrawable().apply { cornerRadius = ctx.dp(3).toFloat(); setStroke(ctx.dp(1), 0x4DFFFFFF) }
            setPadding(ctx.dp(6), ctx.dp(2), ctx.dp(6), ctx.dp(2))
        }, lp().apply { marginEnd = ctx.dp(6) })
        addView(ctx.text("Watch  ·  ▲ for all streams", 11f, R.color.text_dim, label = true))
    }
    private val heroBox = LinearLayout(ctx).apply {
        orientation = LinearLayout.VERTICAL
        clipChildren = false
        clipToPadding = false
        setPadding(ctx.dp(48), ctx.dp(10), 0, 0)
        addView(LinearLayout(ctx).apply {
            gravity = Gravity.CENTER_VERTICAL
            addView(badge, lp().apply { marginEnd = ctx.dp(8) })
            addView(eyebrow)
        })
        addView(logos, lp().apply { topMargin = ctx.dp(10) })
        addView(title, lp(ctx.dp(560)).apply { topMargin = ctx.dp(8) })
        addView(meta, lp(ctx.dp(560)).apply { topMargin = ctx.dp(10) })
        addView(progress, lp().apply { topMargin = ctx.dp(12) })
        addView(actions, lp(MATCH).apply { topMargin = ctx.dp(12) })
        addView(hint, lp().apply { topMargin = ctx.dp(12) })
    }

    private val rows = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; clipChildren = false; clipToPadding = false }
    private val scroll = ScrollView(ctx).apply {
        isVerticalScrollBarEnabled = false
        isVerticalFadingEdgeEnabled = true
        setFadingEdgeLength(ctx.dp(28))
        clipChildren = false
        addView(LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            clipChildren = false
            clipToPadding = false
            setPadding(0, 0, 0, ctx.dp(40))
            addView(heroBox, lp(MATCH))
            addView(rows, lp(MATCH).apply { topMargin = ctx.dp(20) })
        })
    }
    private val empty = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER }

    init {
        setBackgroundColor(ctx.color(R.color.bg))
        addView(backdrop, LayoutParams(MATCH, MATCH))
        // Below the activity's top bar, which floats over the backdrop.
        addView(scroll, LayoutParams(MATCH, MATCH).apply { topMargin = ctx.dp(TOP_BAR) })
        addView(empty, LayoutParams(MATCH, MATCH))
        setCompact(false)
    }

    fun bind(list: List<Game>?) {
        val ctx = context
        empty.removeAllViews()
        when {
            list == null -> empty.addView(ProgressBar(ctx).apply { isIndeterminate = true })
            list.isEmpty() -> {
                empty.addView(ctx.text(if (error != null) "Can't reach the server" else "No live games right now", 26f, bold = true))
                empty.addView(ctx.text(error ?: "Games appear here when they start. This screen refreshes automatically.", 17f, R.color.text_dim).apply {
                    setPadding(0, ctx.dp(10), 0, 0)
                })
            }
        }
        val has = !list.isNullOrEmpty()
        empty.visibility = if (has) GONE else VISIBLE
        scroll.visibility = if (has) VISIBLE else GONE
        backdrop.visibility = if (has) VISIBLE else GONE
        if (list == games) return // unchanged: keep focus where it is
        games = list
        if (list.isNullOrEmpty()) { hero = null; rows.removeAllViews(); return }

        // Remember what had focus so a refresh doesn't move it.
        val focused = findFocus()
        val focusedCard = (focused?.tag as? Game)?.title
        val heroFocused = focused != null && actions.hasFocus()
        val keep = list.firstOrNull { it.title == (focusedCard ?: hero?.title) }
        buildRows(list)
        setHero(keep ?: list.first(), force = true)
        when {
            focusedCard != null -> cardIds[focusedCard]?.let { findViewById<View>(it) }?.requestFocus() ?: focusHero()
            heroFocused -> watch.requestFocus()
        }
    }

    /** Puts focus on the hero's Watch button (used when Home first loads). */
    fun focusHero() {
        if (games.isNullOrEmpty()) return
        setCompact(false)
        watch.requestFocus()
        scroll.smoothScrollTo(0, 0)
    }

    private fun buildRows(list: List<Game>) {
        rows.removeAllViews()
        cardIds.clear()
        val sections = listOf("Live now" to list.filter { it.live }, "Starting soon" to list.filter { !it.live }).filter { it.second.isNotEmpty() }
        for ((r, section) in sections.withIndex()) {
            val (name, items) = section
            val ctx = context
            rows.addView(LinearLayout(ctx).apply {
                gravity = Gravity.BOTTOM
                addView(ctx.text(name, 16f, bold = true), lp().apply { marginEnd = ctx.dp(7) })
                addView(ctx.text(items.size.toString(), 12f, R.color.text_faint, label = true))
            }, lp().apply { marginStart = ctx.dp(48); topMargin = if (r == 0) 0 else ctx.dp(14) })
            val strip = LinearLayout(ctx).apply { clipChildren = false; clipToPadding = false }
            for (g in items) strip.addView(card(g, firstRow = r == 0), lp(ctx.dp(200), ctx.dp(113)).apply { marginEnd = ctx.dp(12) })
            rows.addView(HorizontalScrollView(ctx).apply {
                isHorizontalScrollBarEnabled = false
                clipChildren = false
                clipToPadding = false
                setPadding(ctx.dp(48), ctx.dp(12), ctx.dp(48), ctx.dp(12))
                addView(strip)
            }, lp(MATCH))
        }
    }

    private fun card(g: Game, firstRow: Boolean): View {
        val ctx = context
        val card = FrameLayout(ctx).apply {
            id = View.generateViewId()
            tag = g
            setBackgroundResource(R.drawable.card_shape)
            foreground = ctx.getDrawable(R.drawable.card_ring)
            clipToOutline = true
            isFocusable = true
            setOnClickListener { onPlay(g.feeds.first()) }
            setOnFocusChangeListener { v, f ->
                v.animate().scaleX(if (f) 1.08f else 1f).scaleY(if (f) 1.08f else 1f).setDuration(150).start()
                v.elevation = if (f) ctx.dp(10).toFloat() else 0f
                if (f) { setHero(g); setCompact(true) }
            }
            if (firstRow) setOnKeyListener { _, code, e ->
                if (code == KeyEvent.KEYCODE_DPAD_UP && e.action == KeyEvent.ACTION_DOWN) { focusHero(); true } else false
            }
        }
        cardIds[g.title] = card.id
        val img = ImageView(ctx).apply { scaleType = ImageView.ScaleType.CENTER_CROP }
        card.addView(img, LayoutParams(MATCH, MATCH))
        val pair = LinearLayout(ctx).apply { gravity = Gravity.CENTER; visibility = GONE }
        card.addView(pair, LayoutParams(MATCH, MATCH))
        img.loadPath(ctx, Assets.matchup(g.away, g.home)) { showPair(ctx, pair, g) }
        card.addView(View(ctx).apply { setBackgroundResource(R.drawable.scrim) }, LayoutParams(MATCH, ctx.dp(64), Gravity.BOTTOM))
        card.addView(badgeView(ctx, g, 10f), LayoutParams(WRAP, WRAP, Gravity.TOP or Gravity.START).apply { setMargins(ctx.dp(8), ctx.dp(8), 0, 0) })
        card.addView(ctx.text(g.title, 14f, bold = true).apply { maxLines = 1; ellipsize = TextUtils.TruncateAt.END },
            LayoutParams(ctx.dp(120), WRAP, Gravity.BOTTOM or Gravity.START).apply { setMargins(ctx.dp(10), 0, 0, ctx.dp(9)) })
        card.addView(ctx.text(streams(g), 10f, R.color.text_dim),
            LayoutParams(WRAP, WRAP, Gravity.BOTTOM or Gravity.END).apply { setMargins(0, 0, ctx.dp(10), ctx.dp(10)) })
        return card
    }

    private fun setHero(g: Game, force: Boolean = false) {
        if (!force && g == hero) return
        hero = g
        val ctx = context
        val teams = Assets.isTeam(g.away) && Assets.isTeam(g.home)
        val matchup = Assets.matchup(g.away, g.home)
        if (matchup != null) { art.visibility = VISIBLE; art.loadPath(ctx, matchup) { art.visibility = INVISIBLE } }
        else { art.dispose(); art.setImageDrawable(null); art.visibility = INVISIBLE }
        val tint = Assets.teamColor(g.away) ?: ctx.color(R.color.accent)
        glow.background = GradientDrawable().apply {
            gradientType = GradientDrawable.RADIAL_GRADIENT
            gradientRadius = ctx.dp(460).toFloat()
            setGradientCenter(0.12f, 0.05f)
            colors = intArrayOf(ColorUtils.setAlphaComponent(tint, 0x38), ColorUtils.setAlphaComponent(tint, 0x10), Color.TRANSPARENT)
        }

        badge.text = if (g.live) "●  LIVE" else "●  " + (g.start?.let(::fmtTime) ?: "SOON")
        badge.setTextColor(ctx.color(if (g.live) R.color.text else R.color.bg))
        badge.setBackgroundResource(if (g.live) R.drawable.badge_live else R.drawable.badge_soon)
        val named = !g.desc.isNullOrBlank()
        eyebrow.text = (if (named) g.title else if (g.live) "Live now" else "Starting soon").uppercase()
        title.text = if (named) g.desc else g.title
        logos.visibility = if (teams) VISIBLE else GONE
        if (teams) { logoA.loadPath(ctx, Assets.teamLogo(g.away)); logoB.loadPath(ctx, Assets.teamLogo(g.home)) }
        meta.text = buildString {
            if (g.start != null && g.end != null) append("${fmtTime(g.start)} – ${fmtTime(g.end)}  ·  ")
            append(streams(g))
        }

        val now = System.currentTimeMillis()
        if (g.start != null && g.end != null && g.end > g.start) {
            val p = ((now - g.start).toFloat() / (g.end - g.start)).coerceIn(0f, 1f)
            (progFill.layoutParams as LinearLayout.LayoutParams).weight = p
            (progRest.layoutParams as LinearLayout.LayoutParams).weight = 1f - p
            progFill.requestLayout()
            progText.text = if (now < g.start) "Starts in ${duration(g.start - now)}" else "${duration(g.end - now)} left"
            progress.visibility = VISIBLE
        } else progress.visibility = GONE

        chips.removeAllViews()
        for (c in g.feeds) chips.addView(chip(c), lp().apply { marginEnd = ctx.dp(10) })
        // Down from the hero lands on this game's card.
        val below = cardIds[g.title] ?: View.NO_ID
        watch.nextFocusDownId = below
        for (i in 0 until chips.childCount) chips.getChildAt(i).nextFocusDownId = below
    }

    private fun setCompact(c: Boolean) {
        compact = c
        actions.visibility = if (c) GONE else VISIBLE
        hint.visibility = if (c) VISIBLE else GONE
    }

    private fun chip(c: Channel): View {
        val ctx = context
        val chip = glassPill(ctx).apply {
            setPadding(ctx.dp(6), ctx.dp(6), ctx.dp(14), ctx.dp(6))
            setOnClickListener { onPlay(c) }
            setOnFocusChangeListener { v, f -> v.animate().scaleX(if (f) 1.05f else 1f).scaleY(if (f) 1.05f else 1f).setDuration(140).start() }
        }
        val size = ctx.dp(26)
        val logo = Assets.providerLogo(c.provider)
        val holder = FrameLayout(ctx)
        if (logo != null) {
            val iv = ImageView(ctx).apply { scaleType = ImageView.ScaleType.FIT_CENTER; clipToOutline = true; setBackgroundResource(R.drawable.badge_avatar) }
            holder.addView(iv, LayoutParams(size, size))
            iv.loadPath(ctx, logo) { holder.removeAllViews(); holder.addView(ctx.initials(c.provider, 26), LayoutParams(size, size)) }
        } else holder.addView(ctx.initials(c.provider, 26), LayoutParams(size, size))
        chip.addView(holder, lp(size, size).apply { marginEnd = ctx.dp(8) })
        val col = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; isDuplicateParentStateEnabled = true }
        col.addView(ctx.text(c.provider, 13f, label = true).apply {
            maxLines = 1
            setTextColor(ctx.resources.getColorStateList(R.color.glass_text, ctx.theme)); isDuplicateParentStateEnabled = true
        })
        val role = when (Games.feedRole(c)) { Games.Role.HOME -> "Home feed"; Games.Role.AWAY -> "Away feed"; else -> null }
        if (role != null && !Regex("\\b(home|away)\\b", RegexOption.IGNORE_CASE).containsMatchIn(c.provider)) col.addView(ctx.text(role, 9f).apply {
            setTextColor(ctx.resources.getColorStateList(R.color.glass_sub, ctx.theme)); isDuplicateParentStateEnabled = true
        }, lp().apply { topMargin = ctx.dp(1) })
        chip.addView(col)
        return chip
    }

    private fun showPair(ctx: Context, pair: LinearLayout, g: Game) {
        pair.visibility = VISIBLE
        pair.removeAllViews()
        if (Assets.isTeam(g.away) && Assets.isTeam(g.home)) {
            for ((i, code) in listOf(g.away, g.home).withIndex()) {
                if (i == 1) pair.addView(ctx.text("@", 14f, R.color.text_faint, label = true), lp().apply { setMargins(ctx.dp(10), 0, ctx.dp(10), 0) })
                pair.addView(ImageView(ctx).apply { loadPath(ctx, Assets.teamLogo(code)) }, lp(ctx.dp(44), ctx.dp(44)))
            }
        } else {
            pair.addView(Wordmark.view(ctx, 24f))
        }
    }

    private fun badgeView(ctx: Context, g: Game, size: Float) = ctx.text(
        if (g.live) "●  LIVE" else "●  " + (g.start?.let(::fmtTime) ?: "SOON"), size, if (g.live) R.color.text else R.color.bg, label = true,
    ).apply {
        setBackgroundResource(if (g.live) R.drawable.badge_live else R.drawable.badge_soon)
        setPadding(ctx.dp(6), ctx.dp(2), ctx.dp(7), ctx.dp(2))
        letterSpacing = 0.08f
    }

    private fun streams(g: Game) = if (!g.live && g.start != null) "Starts ${fmtTime(g.start)}" else "${g.feeds.size} ${if (g.feeds.size == 1) "stream" else "streams"}"

    private fun duration(ms: Long): String {
        val m = (ms / 60_000).coerceAtLeast(1)
        return if (m >= 60) "${m / 60}h ${"%02d".format(m % 60)}m" else "${m}m"
    }

    private fun fade(o: GradientDrawable.Orientation, a: Float, b: Float, c: Float): GradientDrawable {
        val bg = context.color(R.color.bg)
        fun at(x: Float) = ColorUtils.setAlphaComponent(bg, (x * 255).toInt())
        return GradientDrawable(o, intArrayOf(at(a), at(b), at(c)))
    }

    private fun rounded(color: Int, r: Int) = GradientDrawable().apply { setColor(color); cornerRadius = r.toFloat() }

    private fun glassPill(ctx: Context) = LinearLayout(ctx).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
        setBackgroundResource(R.drawable.glass_pill_bg)
        isFocusable = true
    }

    companion object {
        /** Height of the activity's floating top bar, in dp. */
        const val TOP_BAR = 76
    }
}
