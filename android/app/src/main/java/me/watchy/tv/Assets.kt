package me.watchy.tv

/** Image paths served by the Watchy web app (same files as /public). */
object Assets {
    val TEAMS = setOf("ANA","BOS","BUF","CAR","CBJ","CGY","CHI","COL","DAL","DET","EDM","FLA","LAK","MIN","MTL","NJD","NSH","NYI","NYR","OTT","PHI","PIT","SEA","SJS","STL","TBL","TOR","UTA","VAN","VGK","WPG","WSH")

    fun isTeam(c: String?) = c != null && c in TEAMS

    /** Each team's primary colour, used for the home screen's ambient glow. */
    private val COLORS = mapOf(
        "ANA" to 0xF47A38, "BOS" to 0xFFB81C, "BUF" to 0x003087, "CAR" to 0xCE1126, "CBJ" to 0x002654,
        "CGY" to 0xC8102E, "CHI" to 0xCF0A2C, "COL" to 0x6F263D, "DAL" to 0x006847, "DET" to 0xCE1126,
        "EDM" to 0xFF4C00, "FLA" to 0xC8102E, "LAK" to 0xA2AAAD, "MIN" to 0x154734, "MTL" to 0xAF1E2D,
        "NJD" to 0xCE1126, "NSH" to 0xFFB81C, "NYI" to 0x00539B, "NYR" to 0x0038A8, "OTT" to 0xDA1A32,
        "PHI" to 0xF74902, "PIT" to 0xFCB514, "SEA" to 0x99D9D9, "SJS" to 0x006D75, "STL" to 0x002F87,
        "TBL" to 0x002868, "TOR" to 0x00205B, "UTA" to 0x71AFE5, "VAN" to 0x00205B, "VGK" to 0xB4975A,
        "WPG" to 0x041E42, "WSH" to 0xC8102E,
    )
    fun teamColor(c: String?): Int? = COLORS[c]?.let { 0xFF000000.toInt() or it }
    fun teamLogo(c: String?) = if (isTeam(c)) "/teams/$c.svg" else null
    fun matchup(away: String?, home: String?) =
        if (isTeam(away) && isTeam(home) && away != home) "/matchups/${away}_vs_${home}.webp" else null

    private val RULES = listOf(
        Regex("^main feed$", RegexOption.IGNORE_CASE) to "watchy.svg",
        Regex("^espn\\s*\\+", RegexOption.IGNORE_CASE) to "espn-plus",
        Regex("^espn", RegexOption.IGNORE_CASE) to "espn",
        Regex("^(sportsnet|sn)(?=$|[\\s+\\d]|one|west|east|ontario|pacific)", RegexOption.IGNORE_CASE) to "sportsnet-all",
        Regex("^tsn", RegexOption.IGNORE_CASE) to "tsn",
        Regex("^rds", RegexOption.IGNORE_CASE) to "rds",
        Regex("^tva", RegexOption.IGNORE_CASE) to "tva-sports",
        Regex("^bein", RegexOption.IGNORE_CASE) to "bein-sports",
        Regex("^viaplay", RegexOption.IGNORE_CASE) to "viaplay",
        Regex("^v\\s*sport", RegexOption.IGNORE_CASE) to "v-sport",
        Regex("^nova\\s*sport", RegexOption.IGNORE_CASE) to "nova-sport",
        Regex("^chsn", RegexOption.IGNORE_CASE) to "chsn",
        Regex("^nhl\\s*(n$|n\\b|network)", RegexOption.IGNORE_CASE) to "nhl-network",
        Regex("^max\\s*sport", RegexOption.IGNORE_CASE) to "max-sport",
        Regex("^premier\\s*sports?", RegexOption.IGNORE_CASE) to "premier-sports",
        Regex("^sport\\s*tv", RegexOption.IGNORE_CASE) to "sport-tv",
        Regex("^(sport\\s*5|5\\s*stars?|sport\\s*five)", RegexOption.IGNORE_CASE) to "sport-five-stars",
    )

    fun providerLogo(provider: String): String? {
        val n = provider.trim()
        for ((re, key) in RULES) if (re.containsMatchIn(n)) return "/providers/" + if ('.' in key) key else "$key.webp"
        return null
    }
}
