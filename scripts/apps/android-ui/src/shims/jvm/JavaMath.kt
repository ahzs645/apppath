package java.math

import kotlin.math.pow
import kotlin.math.roundToLong

/** Enough for prices on screen. It is a Double, not an exact decimal. */
class BigDecimal(private val value: Double) : Comparable<BigDecimal> {
    constructor(text: String) : this(text.toDouble())
    fun multiply(other: BigDecimal) = BigDecimal(value * other.value)
    fun signum() = if (value > 0) 1 else if (value < 0) -1 else 0
    fun toDouble() = value
    fun toPlainString() = toString()
    fun movePointRight(places: Int) = BigDecimal(value * 10.0.pow(places))
    fun setScale(places: Int, mode: RoundingMode): BigDecimal {
        val scaled = value * 10.0.pow(places); val rounded = scaled.roundToLong()
        if (mode == RoundingMode.UNNECESSARY && kotlin.math.abs(scaled - rounded) > 1e-6) throw ArithmeticException("Rounding necessary")
        return BigDecimal(rounded / 10.0.pow(places))
    }
    fun longValueExact() = value.roundToLong()
    override fun compareTo(other: BigDecimal) = value.compareTo(other.value)
    override fun equals(other: Any?) = other is BigDecimal && other.value == value
    override fun hashCode() = value.hashCode()
    override fun toString() = if (value % 1.0 == 0.0) value.toLong().toString() else value.toString()
    companion object { val ZERO = BigDecimal(0.0); fun valueOf(value: Double) = BigDecimal(value) }
}
enum class RoundingMode { UNNECESSARY, HALF_UP, HALF_EVEN, DOWN, UP }
