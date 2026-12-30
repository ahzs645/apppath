@file:Suppress("UNUSED_PARAMETER")
package retrofit2
interface Converter { interface Factory }
class Retrofit {
    fun <T : Any> create(type: Class<T>): T = throw java.io.IOException("This preview has no server")
    class Builder { fun baseUrl(url: String) = this; fun baseUrl(url: okhttp3.HttpUrl) = this; fun client(client: okhttp3.OkHttpClient) = this; fun addConverterFactory(factory: Converter.Factory) = this; fun build() = Retrofit() }
}
class Response<T> { val isSuccessful = false; fun body(): T? = null; fun code() = 503; fun message() = "No network"; fun errorBody(): okhttp3.ResponseBody? = null }
class HttpException : RuntimeException("No network") { fun code() = 503; fun response(): Response<*>? = null }
