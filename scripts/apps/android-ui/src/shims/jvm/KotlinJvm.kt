// The parts of Kotlin/JVM that TCGer uses without an import. They live in the
// `kotlin` package because that is imported by default, so no TCGer file changes.
@file:Suppress("unused", "INVISIBLE_MEMBER", "INVISIBLE_REFERENCE")
package kotlin

import kotlin.reflect.KClass
import kotlin.time.Clock

typealias Runnable = java.lang.Runnable
typealias Thread = java.lang.Thread
typealias Class<T> = java.lang.Class<T>

@Target(AnnotationTarget.FUNCTION, AnnotationTarget.PROPERTY_GETTER, AnnotationTarget.PROPERTY_SETTER)
annotation class Synchronized
@Target(AnnotationTarget.FIELD, AnnotationTarget.PROPERTY)
annotation class Volatile

inline fun <T> synchronized(@Suppress("UNUSED_PARAMETER") lock: Any, block: () -> T): T = block()

object System {
    fun currentTimeMillis(): Long = Clock.System.now().toEpochMilliseconds()
    fun nanoTime(): Long = currentTimeMillis() * 1_000_000
    fun getProperty(key: String): String? = null
}

object Charsets { val UTF_8 = Charset("UTF-8"); val US_ASCII = Charset("US-ASCII"); val ISO_8859_1 = Charset("ISO-8859-1") }
class Charset(private val label: String) { fun name() = label; override fun toString() = label }

val <T : Any> KClass<T>.java: Class<T> get() = Class(this)

fun String.toByteArray(charset: Charset = Charsets.UTF_8): ByteArray = encodeToByteArray()
fun ByteArray.toString(charset: Charset): String = decodeToString()
fun String(bytes: ByteArray, charset: Charset = Charsets.UTF_8): String = bytes.decodeToString()

fun String.format(vararg args: Any?): String = formatPrintf(this, args)
fun String.Companion.format(format: String, vararg args: Any?): String = formatPrintf(format, args)

private val spec = Regex("%(?:(\\d+)\\$)?([-0,+ ]*)(\\d+)?(?:\\.(\\d+))?([sdfxX%])")
private fun formatPrintf(format: String, args: Array<out Any?>): String {
    var next = 0
    return spec.replace(format) { match ->
        val (position, flags, width, precision, type) = match.destructured
        if (type == "%") return@replace "%"
        val arg = args.getOrNull(if (position.isEmpty()) next++ else position.toInt() - 1)
        val text = when (type) {
            "f" -> {
                val digits = precision.ifEmpty { "6" }.toInt()
                val phone = java.util.Locale.getDefault()
                if (phone.language == "en") java.text.fixed((arg as Number).toDouble(), digits, ',' in flags)
                else java.text.localized((arg as Number).toDouble(), phone, digits, digits, ',' in flags)
            }
            "x", "X" -> when (arg) {
                is Byte -> (arg.toInt() and 0xff).toString(16)
                is Number -> arg.toLong().toString(16)
                else -> arg.toString()
            }.let { if (type == "X") it.uppercase() else it }
            else -> arg.toString()
        }
        when {
            width.isEmpty() -> text
            '-' in flags -> text.padEnd(width.toInt())
            else -> text.padStart(width.toInt(), if ('0' in flags) '0' else ' ')
        }
    }
}

fun String.toBigDecimal() = java.math.BigDecimal(this)
fun String.toBigDecimalOrNull(): java.math.BigDecimal? = toDoubleOrNull()?.let { java.math.BigDecimal(this) }
fun Double.toBigDecimal() = java.math.BigDecimal(this)

/** One thread in a page: IO work runs on the default dispatcher. */
val kotlinx.coroutines.Dispatchers.IO: kotlinx.coroutines.CoroutineDispatcher get() = Default

fun <K : Comparable<K>, V> Map<out K, V>.toSortedMap(): Map<K, V> = entries.sortedBy { it.key }.associate { it.key to it.value }
fun <T : Comparable<T>> Iterable<T>.toSortedSet(): MutableSet<T> = sorted().toMutableSet()

fun String.lowercase(@Suppress("UNUSED_PARAMETER") locale: java.util.Locale) = lowercase()
fun String.uppercase(@Suppress("UNUSED_PARAMETER") locale: java.util.Locale) = uppercase()
fun <K, V> MutableMap<K, V>.replaceAll(change: (K, V) -> V) { keys.toList().forEach { key -> @Suppress("UNCHECKED_CAST") put(key, change(key, get(key) as V)) } }

/** Navigation arguments are a Bundle on Android and a SavedState here. */
fun androidx.savedstate.SavedState.getString(key: String): String? = with(androidx.savedstate.SavedStateReader(this)) { getStringOrNull(key) }
fun <K, V> Map<K, V>.getOrDefault(key: K, fallback: V): V = get(key) ?: fallback
