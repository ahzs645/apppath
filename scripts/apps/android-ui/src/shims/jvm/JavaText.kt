package java.text

import java.util.Currency
import java.util.Locale
import kotlin.math.abs
import kotlin.math.pow
import kotlin.math.roundToLong

internal fun fixed(value: Double, digits: Int, group: Boolean): String {
    if (!value.isFinite()) return value.toString()
    val scale = 10.0.pow(digits); val units = (abs(value) * scale).roundToLong()
    val whole = (units / scale.toLong()).toString().let { if (group) it.reversed().chunked(3).joinToString(",").reversed() else it }
    return (if (value < 0 && units > 0) "-" else "") + whole + if (digits == 0) "" else "." + (units % scale.toLong()).toString().padStart(digits, '0')
}
/** Numbers in the language of the phone, as the browser writes them. */
internal fun localized(value: Double, locale: Locale, least: Int, most: Int, group: Boolean, currency: String? = null): String =
    writeNumber(value, locale.toLanguageTag(), least, most, group, currency)
private fun writeNumber(value: Double, locale: String, least: Int, most: Int, group: Boolean, currency: String?): String =
    js("new Intl.NumberFormat(locale, { minimumFractionDigits: least, maximumFractionDigits: most, useGrouping: group, ...(currency ? { style: 'currency', currency } : {}) }).format(value)")
class NumberFormat private constructor(private val money: Boolean, private val locale: Locale) {
    var currency: Currency = Currency.getInstance("USD")
        set(value) { field = value; minimumFractionDigits = value.defaultFractionDigits; maximumFractionDigits = value.defaultFractionDigits }
    var maximumFractionDigits = if (money) 2 else 0
    var minimumFractionDigits = maximumFractionDigits
    fun format(value: Any): String {
        val number = when (value) { is java.math.BigDecimal -> value.toDouble(); is Number -> value.toDouble(); else -> error("Not a number: $value") }
        return localized(number, locale, minOf(minimumFractionDigits, maximumFractionDigits), maximumFractionDigits, true, if (money) currency.currencyCode else null)
    }
    companion object {
        fun getCurrencyInstance(locale: Locale = Locale.getDefault()) = NumberFormat(true, locale)
        fun getIntegerInstance() = NumberFormat(false, Locale.getDefault())
        fun getNumberInstance() = getIntegerInstance()
        fun getInstance() = getIntegerInstance()
    }
}
object Normalizer {
    enum class Form { NFD, NFKD, NFC, NFKC }
    private val plain = mapOf('é' to "e", 'è' to "e", 'ê' to "e", 'á' to "a", 'à' to "a", 'ä' to "a", 'ö' to "o", 'ó' to "o", 'ü' to "u", 'ú' to "u", 'í' to "i", 'ñ' to "n", 'ç' to "c", 'É' to "E")
    fun normalize(text: CharSequence, @Suppress("UNUSED_PARAMETER") form: Form) = text.map { plain[it] ?: it.toString() }.joinToString("")
}
