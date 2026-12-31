// The preview has no server. Requests are built and shown in the Network tab,
// then fail like those of a phone without a connection.
@file:Suppress("UNUSED_PARAMETER")
package okhttp3
import java.io.IOException

class MediaType(private val text: String) { override fun toString() = text; companion object { fun String.toMediaType() = MediaType(this) } }
private fun tellPage(url: String, method: String, headers: String, body: String?): Unit = js("globalThis.appPathAsked?.(url, method, headers, body)")
class RequestBody private constructor(internal val text: String?) { companion object { fun String.toRequestBody(type: MediaType? = null) = RequestBody(this); fun ByteArray.toRequestBody(type: MediaType? = null) = RequestBody(null) } }
class HttpUrl(private val text: String) {
    fun newBuilder() = Builder(text)
    override fun toString() = text
    class Builder(private var text: String) {
        fun addQueryParameter(name: String, value: String?) = apply { text += (if ('?' in text) "&" else "?") + name + "=" + java.net.URLEncoder.encode(value.orEmpty(), "UTF-8") }
        fun addPathSegment(value: String) = apply { text = text.trimEnd('/') + "/" + value }
        fun addPathSegments(value: String) = addPathSegment(value)
        fun build() = HttpUrl(text)
    }
    companion object { fun String.toHttpUrl(): HttpUrl { require(startsWith("http://") || startsWith("https://")) { "Expected URL scheme 'http' or 'https'" }; return HttpUrl(this) } }
}
class Request internal constructor(internal val url: String, internal val method: String, internal val headers: Map<String, String>, internal val body: RequestBody?) {
    class Builder internal constructor(private var url: String, private var method: String, headers: Map<String, String>, private var body: RequestBody?) {
        constructor() : this("", "GET", emptyMap(), null)
        private val headers = headers.toMutableMap()
        fun url(url: String) = apply { this.url = url }
        fun url(url: HttpUrl) = url(url.toString())
        fun header(name: String, value: String) = apply { headers[name] = value }
        fun addHeader(name: String, value: String) = header(name, value)
        fun get() = method("GET", null)
        fun post(body: RequestBody) = method("POST", body)
        fun patch(body: RequestBody) = method("PATCH", body)
        fun put(body: RequestBody) = method("PUT", body)
        fun delete(body: RequestBody? = null) = method("DELETE", body)
        fun method(name: String, body: RequestBody?) = apply { method = name; this.body = body }
        fun build() = Request(url, method, headers.toMap(), body)
    }
    fun newBuilder() = Builder(url, method, headers, body)
    /** Only the names and values go to the page, one on each line. */
    internal fun tell() = tellPage(url, method, headers.entries.joinToString("\n") { "${it.key}: ${it.value}" }, body?.text)
}
class Buffer { val size = 0L }
class BufferedSource { val buffer = Buffer(); fun request(count: Long) = false; fun readByteArray() = ByteArray(0) }
class ResponseBody : java.io.Closeable { fun source() = BufferedSource(); fun string() = ""; fun bytes() = ByteArray(0); fun byteStream(): java.io.InputStream = java.io.ByteArrayInputStream(bytes()); fun contentLength() = 0L; override fun close() {} }
class Response : java.io.Closeable { val isSuccessful = false; val code = 503; val message = "No network"; val body: ResponseBody? = ResponseBody(); fun header(name: String): String? = null; override fun close() {} }
interface Callback { fun onFailure(call: Call, e: IOException); fun onResponse(call: Call, response: Response) }
class Call internal constructor(private val request: Request) { fun execute(): Response { request.tell(); throw IOException("This preview has no network") }; fun enqueue(callback: Callback) { request.tell(); callback.onFailure(this, IOException("This preview has no network")) }; fun cancel() {}; fun isCanceled() = false }
fun interface Interceptor { fun intercept(chain: Chain): Response; interface Chain { fun request(): Request; fun proceed(request: Request): Response } }
class OkHttpClient {
    fun newCall(request: Request) = Call(request)
    fun newBuilder() = Builder()
    class Builder {
        fun callTimeout(d: java.time.Duration) = this
        fun callTimeout(n: Long, unit: java.util.concurrent.TimeUnit) = this
        fun connectTimeout(n: Long, unit: java.util.concurrent.TimeUnit) = this
        fun readTimeout(n: Long, unit: java.util.concurrent.TimeUnit) = this
        fun writeTimeout(n: Long, unit: java.util.concurrent.TimeUnit) = this
        fun followRedirects(on: Boolean) = this
        fun followSslRedirects(on: Boolean) = this
        fun addInterceptor(interceptor: Interceptor) = this
        fun build() = OkHttpClient()
    }
}
class MultipartBody { class Part { companion object { fun createFormData(name: String, value: String) = Part(); fun createFormData(name: String, file: String?, body: RequestBody) = Part() } } }
