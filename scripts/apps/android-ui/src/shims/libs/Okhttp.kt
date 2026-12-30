// The preview has no server. Requests are built, then fail like a phone without a connection.
@file:Suppress("UNUSED_PARAMETER")
package okhttp3
import java.io.IOException

class MediaType(private val text: String) { override fun toString() = text; companion object { fun String.toMediaType() = MediaType(this) } }
class RequestBody { companion object { fun String.toRequestBody(type: MediaType? = null) = RequestBody(); fun ByteArray.toRequestBody(type: MediaType? = null) = RequestBody() } }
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
class Request {
    class Builder {
        fun url(url: String) = this
        fun url(url: HttpUrl) = this
        fun header(name: String, value: String) = this
        fun addHeader(name: String, value: String) = this
        fun get() = this
        fun post(body: RequestBody) = this
        fun patch(body: RequestBody) = this
        fun put(body: RequestBody) = this
        fun delete(body: RequestBody? = null) = this
        fun method(name: String, body: RequestBody?) = this
        fun build() = Request()
    }
    fun newBuilder() = Builder()
}
class Buffer { val size = 0L }
class BufferedSource { val buffer = Buffer(); fun request(count: Long) = false; fun readByteArray() = ByteArray(0) }
class ResponseBody : java.io.Closeable { fun source() = BufferedSource(); fun string() = ""; fun bytes() = ByteArray(0); fun byteStream(): java.io.InputStream = java.io.ByteArrayInputStream(bytes()); fun contentLength() = 0L; override fun close() {} }
class Response : java.io.Closeable { val isSuccessful = false; val code = 503; val message = "No network"; val body: ResponseBody? = ResponseBody(); fun header(name: String): String? = null; override fun close() {} }
interface Callback { fun onFailure(call: Call, e: IOException); fun onResponse(call: Call, response: Response) }
class Call { fun execute(): Response = throw IOException("This preview has no network"); fun enqueue(callback: Callback) = callback.onFailure(this, IOException("This preview has no network")); fun cancel() {}; fun isCanceled() = false }
fun interface Interceptor { fun intercept(chain: Chain): Response; interface Chain { fun request(): Request; fun proceed(request: Request): Response } }
class OkHttpClient {
    fun newCall(request: Request) = Call()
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
