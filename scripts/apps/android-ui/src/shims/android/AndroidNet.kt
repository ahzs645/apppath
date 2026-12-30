package android.net
class Uri private constructor(private val raw: String) {
    override fun toString() = raw
    val lastPathSegment: String? get() = raw.substringAfterLast('/')
    companion object {
        fun parse(text: String) = Uri(text)
        fun encode(text: String?): String? = text?.let { java.net.URLEncoder.encode(it, "_-!.~'()*") }
        fun decode(text: String): String = java.net.URLDecoder.decode(text.replace("+", "%2B"), "UTF-8")
        fun fromFile(file: java.io.File) = Uri("file://" + file.path)
    }
}
class Network
class ConnectivityManager {
    abstract class NetworkCallback { open fun onAvailable(network: Network) {}; open fun onLost(network: Network) {} }
    fun registerDefaultNetworkCallback(@Suppress("UNUSED_PARAMETER") callback: NetworkCallback) {}
    fun unregisterNetworkCallback(@Suppress("UNUSED_PARAMETER") callback: NetworkCallback) {}
}
