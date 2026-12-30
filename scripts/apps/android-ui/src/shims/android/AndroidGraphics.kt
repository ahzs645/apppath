package android.graphics
object Color {
    const val BLACK = -0x1000000; const val WHITE = -1; const val TRANSPARENT = 0
    fun parseColor(text: String): Int {
        require(text.startsWith("#") && (text.length == 7 || text.length == 9)) { "Unknown color" }
        val value = text.drop(1).toLong(16)
        return (if (text.length == 7) value or 0xff000000 else value).toInt()
    }
}
