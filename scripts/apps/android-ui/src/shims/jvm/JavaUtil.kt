package java.util

private fun phoneLanguage(): String = js("String(globalThis.tcgerAndroid?.locale || 'en-US')")
class Locale private constructor(private val tag: String) {
    val language get() = tag.substringBefore('-')
    fun toLanguageTag() = tag
    override fun toString() = tag
    companion object { val US = Locale("en-US"); val ENGLISH = US; val ROOT = US; private val phone by lazy { Locale(phoneLanguage()) }; fun getDefault() = phone }
}

class UUID private constructor(private val text: String) {
    override fun toString() = text
    override fun equals(other: Any?) = other is UUID && other.text == text
    override fun hashCode() = text.hashCode()
    companion object {
        private val shape = Regex("[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}")
        @OptIn(kotlin.uuid.ExperimentalUuidApi::class) fun randomUUID() = UUID(kotlin.uuid.Uuid.random().toString())
        fun fromString(text: String): UUID { require(text.matches(shape)) { "Invalid UUID string: $text" }; return UUID(text.lowercase()) }
        fun nameUUIDFromBytes(bytes: ByteArray): UUID { val h = java.security.MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }; return UUID("${h.substring(0, 8)}-${h.substring(8, 12)}-${h.substring(12, 16)}-${h.substring(16, 20)}-${h.substring(20, 32)}") }
    }
}

class Currency private constructor(val currencyCode: String, val displayName: String, val symbol: String, val defaultFractionDigits: Int) {
    override fun toString() = currencyCode
    override fun equals(other: Any?) = other is Currency && other.currencyCode == currencyCode
    override fun hashCode() = currencyCode.hashCode()
    companion object {
        private val all = listOf(
            Currency("USD", "US Dollar", "$", 2), Currency("CAD", "Canadian Dollar", "CA$", 2), Currency("EUR", "Euro", "€", 2), Currency("GBP", "British Pound", "£", 2),
            Currency("JPY", "Japanese Yen", "¥", 0), Currency("AUD", "Australian Dollar", "A$", 2), Currency("CHF", "Swiss Franc", "CHF ", 2), Currency("MXN", "Mexican Peso", "MX$", 2),
        )
        fun getInstance(code: String) = all.firstOrNull { it.currencyCode == code } ?: if (code.matches(Regex("[A-Z]{3}"))) Currency(code, code, "$code ", 2) else throw IllegalArgumentException(code)
        fun getAvailableCurrencies(): Set<Currency> = all.toSet()
    }
}

object Base64 {
    class Encoder { fun encodeToString(bytes: ByteArray) = kotlin.io.encoding.Base64.encode(bytes) }
    class Decoder(private val codec: kotlin.io.encoding.Base64 = kotlin.io.encoding.Base64) { fun decode(text: String) = codec.decode(text) }
    fun getEncoder() = Encoder()
    fun getDecoder() = Decoder()
    fun getUrlDecoder() = Decoder(kotlin.io.encoding.Base64.UrlSafe)
}
