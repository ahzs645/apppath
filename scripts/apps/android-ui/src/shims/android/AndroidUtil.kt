package android.util
object Base64 { const val NO_WRAP = 2; const val DEFAULT = 0; fun encodeToString(bytes: ByteArray, @Suppress("UNUSED_PARAMETER") flags: Int) = kotlin.io.encoding.Base64.encode(bytes) }
object Log { fun d(tag: String, text: String) = 0.also { println("$tag $text") }; fun w(tag: String, text: String, e: Throwable? = null) = d(tag, "$text ${e?.message.orEmpty()}"); fun e(tag: String, text: String, e: Throwable? = null) = w(tag, text, e) }
