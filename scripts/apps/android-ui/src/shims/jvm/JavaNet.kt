package java.net

class URISyntaxException(message: String) : Exception(message)
class URI private constructor(val scheme: String?, private val authority: String?, val rawPath: String?, val rawQuery: String?, val fragment: String?) {
    private constructor(m: MatchResult) : this(m.groups[2]?.value, m.groups[4]?.value, m.groups[5]?.value, m.groups[7]?.value, m.groups[9]?.value)
    constructor(raw: String) : this(parse(raw))
    constructor(scheme: String?, userInfo: String?, host: String?, port: Int, path: String?, query: String?, fragment: String?) :
        this(scheme, host?.let { (userInfo?.let { info -> "$info@" } ?: "") + it + if (port >= 0) ":$port" else "" }, path, query, fragment)
    val userInfo: String? get() = authority?.takeIf { '@' in it }?.substringBefore('@')
    private val hostPort get() = authority?.substringAfter('@')
    val host: String? get() = hostPort?.substringBefore(':')?.ifEmpty { null }
    val port: Int get() = hostPort?.substringAfter(':', "")?.toIntOrNull() ?: -1
    val path: String? get() = rawPath?.let { URLDecoder.decode(it.replace("+", "%2B"), "UTF-8") }
    val query: String? get() = rawQuery
    val isAbsolute get() = scheme != null
    fun resolve(other: String): URI = resolve(URI(other))
    fun resolve(next: URI): URI = when {
        next.scheme != null -> next
        next.authority != null -> URI(scheme, next.authority, next.rawPath, next.rawQuery, next.fragment)
        next.rawPath.isNullOrEmpty() -> URI(scheme, authority, rawPath, next.rawQuery ?: rawQuery, next.fragment)
        next.rawPath.startsWith("/") -> URI(scheme, authority, next.rawPath, next.rawQuery, next.fragment)
        else -> {
            val parts = mutableListOf<String>()
            (rawPath.orEmpty().substringBeforeLast('/', "") + "/" + next.rawPath).split('/').forEach { if (it == "..") parts.removeLastOrNull() else if (it != ".") parts += it }
            URI(scheme, authority, parts.joinToString("/"), next.rawQuery, next.fragment)
        }
    }
    fun normalize() = this
    override fun toString() = buildString {
        scheme?.let { append(it).append(':') }; authority?.let { append("//").append(it) }; append(rawPath.orEmpty()); rawQuery?.let { append('?').append(it) }; fragment?.let { append('#').append(it) }
    }
    override fun equals(other: Any?) = other is URI && other.toString() == toString()
    override fun hashCode() = toString().hashCode()
    companion object {
        private val shape = Regex("^(([a-zA-Z][a-zA-Z0-9+.-]*):)?(//([^/?#]*))?([^?#]*)(\\?([^#]*))?(#(.*))?$")
        private fun parse(raw: String): MatchResult { if (raw.any { it <= ' ' }) throw URISyntaxException("Illegal character in $raw"); return shape.find(raw) ?: throw URISyntaxException(raw) }
        fun create(raw: String) = URI(raw)
    }
}
object URLDecoder {
    fun decode(text: String, @Suppress("UNUSED_PARAMETER") charset: String): String {
        val source = text.replace('+', ' ').encodeToByteArray(); val out = mutableListOf<Byte>(); var i = 0
        while (i < source.size) { if (source[i] == '%'.code.toByte() && i + 2 < source.size) { out += source.decodeToString(i + 1, i + 3).toInt(16).toByte(); i += 3 } else out += source[i++] }
        return out.toByteArray().decodeToString()
    }
}
object URLEncoder {
    internal fun encode(text: String, safe: String): String = text.encodeToByteArray().joinToString("") { byte ->
        val c = (byte.toInt() and 0xff).toChar()
        if (c in 'a'..'z' || c in 'A'..'Z' || c in '0'..'9' || c in safe) c.toString() else "%" + (byte.toInt() and 0xff).toString(16).uppercase().padStart(2, '0')
    }
    fun encode(text: String, @Suppress("UNUSED_PARAMETER") charset: Any): String = encode(text, ".-*_ ").replace(' ', '+')
}
class URL(private val raw: String) {
    constructor(base: URL, child: String) : this(URI(base.raw).resolve(child).toString())
    val protocol get() = URI(raw).scheme.orEmpty()
    val host get() = URI(raw).host.orEmpty()
    val path get() = URI(raw).path.orEmpty()
    fun openConnection(): HttpURLConnection = throw java.io.IOException("This preview has no network")
    override fun toString() = raw
}
abstract class HttpURLConnection : java.io.Closeable {
    var connectTimeout = 0; var readTimeout = 0; var requestMethod = "GET"; var instanceFollowRedirects = true; var useCaches = false; var doOutput = false
    val responseCode = 503; val contentLengthLong = -1L; val contentType: String? = null; val url = URL("https://preview.invalid/")
    val inputStream: java.io.InputStream get() = throw java.io.IOException("This preview has no network")
    fun setRequestProperty(@Suppress("UNUSED_PARAMETER") key: String, @Suppress("UNUSED_PARAMETER") value: String) {}
    fun getHeaderField(@Suppress("UNUSED_PARAMETER") key: String): String? = null
    fun disconnect() {}
    companion object { const val HTTP_OK = 200; const val HTTP_NOT_FOUND = 404; const val HTTP_NOT_MODIFIED = 304 }
}
