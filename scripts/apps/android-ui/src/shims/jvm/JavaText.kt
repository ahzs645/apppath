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
class NumberFormat private constructor(private val money: Boolean) {
    var currency: Currency = Currency.getInstance("USD")
        set(value) { field = value; minimumFractionDigits = value.defaultFractionDigits; maximumFractionDigits = value.defaultFractionDigits }
    var maximumFractionDigits = if (money) 2 else 0
    var minimumFractionDigits = maximumFractionDigits
    fun format(value: Any): String {
        val number = when (value) { is java.math.BigDecimal -> value.toDouble(); is Number -> value.toDouble(); else -> error("Not a number: $value") }
        val text = fixed(abs(number), maximumFractionDigits, true)
        return (if (number < 0) "-" else "") + (if (money) currency.symbol else "") + text
    }
    companion object {
        fun getCurrencyInstance(@Suppress("UNUSED_PARAMETER") locale: Locale = Locale.US) = NumberFormat(true)
        fun getIntegerInstance() = NumberFormat(false)
        fun getNumberInstance() = NumberFormat(false)
        fun getInstance() = NumberFormat(false)
    }
}
object Normalizer {
    enum class Form { NFD, NFKD, NFC, NFKC }
    private val plain = mapOf('é' to "e", 'è' to "e", 'ê' to "e", 'á' to "a", 'à' to "a", 'ä' to "a", 'ö' to "o", 'ó' to "o", 'ü' to "u", 'ú' to "u", 'í' to "i", 'ñ' to "n", 'ç' to "c", 'É' to "E")
    fun normalize(text: CharSequence, @Suppress("UNUSED_PARAMETER") form: Form) = text.map { plain[it] ?: it.toString() }.joinToString("")
}
