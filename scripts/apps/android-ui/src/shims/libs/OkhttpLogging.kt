package okhttp3.logging
class HttpLoggingInterceptor : okhttp3.Interceptor { enum class Level { NONE, BASIC, HEADERS, BODY }; var level = Level.NONE; fun redactHeader(@Suppress("UNUSED_PARAMETER") name: String) {}; override fun intercept(chain: okhttp3.Interceptor.Chain) = chain.proceed(chain.request()) }
