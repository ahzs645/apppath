package java.time

import kotlin.time.Instant as KInstant
import kotlinx.datetime.LocalDate as KDate
import kotlinx.datetime.TimeZone
import kotlinx.datetime.atStartOfDayIn
import kotlinx.datetime.toLocalDateTime

class DateTimeException(message: String) : RuntimeException(message)
object ZoneOffset { val UTC = ZoneId }
object ZoneId { fun systemDefault() = this; fun of(@Suppress("UNUSED_PARAMETER") id: String) = this }
class Duration(internal val millis: Long) { fun toMillis() = millis; companion object { fun ofSeconds(s: Long) = Duration(s * 1000); fun ofMillis(ms: Long) = Duration(ms); fun ofHours(h: Long) = Duration(h * 3_600_000); fun ofDays(d: Long) = Duration(d * 86_400_000); fun ofMinutes(m: Long) = Duration(m * 60_000) } }
class Instant(internal val value: KInstant) : Comparable<Instant> {
    val epochSecond get() = value.epochSeconds
    fun toEpochMilli() = value.toEpochMilliseconds()
    fun isBefore(other: Instant) = value < other.value
    fun isAfter(other: Instant) = value > other.value
    fun plusSeconds(s: Long) = ofEpochMilli(toEpochMilli() + s * 1000)
    fun minusSeconds(s: Long) = plusSeconds(-s)
    fun plusMillis(ms: Long) = ofEpochMilli(toEpochMilli() + ms)
    fun minus(d: Duration) = ofEpochMilli(toEpochMilli() - d.millis)
    fun plus(d: Duration) = ofEpochMilli(toEpochMilli() + d.millis)
    fun atZone(@Suppress("UNUSED_PARAMETER") zone: ZoneId) = ZonedDateTime(this)
    override fun compareTo(other: Instant) = value.compareTo(other.value)
    override fun equals(other: Any?) = other is Instant && other.value == value
    override fun hashCode() = value.hashCode()
    override fun toString() = value.toString()
    companion object {
        val EPOCH = ofEpochMilli(0)
        fun now() = Instant(KInstant.fromEpochMilliseconds(System.currentTimeMillis()))
        fun parse(text: String) = Instant(KInstant.parse(text))
        fun ofEpochMilli(ms: Long) = Instant(KInstant.fromEpochMilliseconds(ms))
        fun ofEpochSecond(s: Long) = ofEpochMilli(s * 1000)
    }
}
class ZonedDateTime(private val instant: Instant) {
    fun toInstant() = instant
    fun toEpochSecond() = instant.epochSecond
    fun toLocalDate() = LocalDate(instant.value.toLocalDateTime(TimeZone.UTC).date)
    companion object { fun parse(text: String?, @Suppress("UNUSED_PARAMETER") format: java.time.format.DateTimeFormatter) = ZonedDateTime(Instant.parse(requireNotNull(text))) }
}
class OffsetDateTime(private val instant: Instant) { fun toInstant() = instant; companion object { fun parse(text: String, @Suppress("UNUSED_PARAMETER") format: java.time.format.DateTimeFormatter) = OffsetDateTime(Instant.parse(Regex("([+-]\\d\\d)(\\d\\d)$").replace(text, "$1:$2"))) } }
class LocalDate(internal val value: KDate) : Comparable<LocalDate> {
    fun atStartOfDay(@Suppress("UNUSED_PARAMETER") zone: ZoneId) = ZonedDateTime(Instant(value.atStartOfDayIn(TimeZone.UTC)))
    override fun compareTo(other: LocalDate) = value.compareTo(other.value)
    override fun equals(other: Any?) = other is LocalDate && other.value == value
    override fun hashCode() = value.hashCode()
    override fun toString() = value.toString()
    companion object { fun parse(text: String?) = LocalDate(KDate.parse(requireNotNull(text))); fun now() = Instant.now().atZone(ZoneId).toLocalDate() }
}
