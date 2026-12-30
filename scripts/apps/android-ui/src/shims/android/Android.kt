// A one-page Android: preferences and files are kept in memory, intents do nothing.
@file:Suppress("UNUSED_PARAMETER", "unused")
package android.content

import java.io.File

open class Context {
    open val applicationContext: Context get() = this
    val filesDir = File("/data/files").also { it.mkdirs() }
    val cacheDir = File("/data/cache").also { it.mkdirs() }
    val noBackupFilesDir = File("/data/no_backup").also { it.mkdirs() }
    val contentResolver = ContentResolver()
    val packageName = "com.ahmadjalil.tcger"
    val assets = android.content.res.AssetManager()
    private val stores = mutableMapOf<String, SharedPreferences>()
    fun getSharedPreferences(name: String, mode: Int) = stores.getOrPut(name) { SharedPreferences() }
    fun startActivity(intent: Intent) { onShare?.invoke(intent) }
    fun getSystemService(name: String): Any = ClipboardManager()
    @Suppress("UNCHECKED_CAST") fun <T : Any> getSystemService(type: Class<T>): T = android.net.ConnectivityManager() as T
    companion object { const val MODE_PRIVATE = 0; const val CLIPBOARD_SERVICE = "clipboard"; var onShare: ((Intent) -> Unit)? = null }
}
class SharedPreferences {
    private val values = mutableMapOf<String, Any>()
    fun getString(key: String, fallback: String?) = values[key] as? String ?: fallback
    fun getLong(key: String, fallback: Long) = values[key] as? Long ?: fallback
    fun getInt(key: String, fallback: Int) = values[key] as? Int ?: fallback
    fun getBoolean(key: String, fallback: Boolean) = values[key] as? Boolean ?: fallback
    fun contains(key: String) = key in values
    val all: Map<String, Any> get() = values
    fun edit() = Editor()
    inner class Editor {
        private val changes = mutableListOf<() -> Unit>()
        private fun put(key: String, value: Any?) = apply { changes += { if (value == null) values.remove(key) else values[key] = value } }
        fun putString(key: String, value: String?) = put(key, value)
        fun putLong(key: String, value: Long) = put(key, value)
        fun putInt(key: String, value: Int) = put(key, value)
        fun putBoolean(key: String, value: Boolean) = put(key, value)
        fun remove(key: String) = put(key, null)
        fun clear() = apply { changes += { values.clear() } }
        fun commit(): Boolean { changes.forEach { it() }; changes.clear(); return true }
        fun apply() { commit() }
    }
}
class ContentResolver {
    fun openInputStream(uri: android.net.Uri): java.io.InputStream? = null
    fun openOutputStream(uri: android.net.Uri, mode: String = "w"): java.io.OutputStream? = null
    fun getType(uri: android.net.Uri): String? = null
}
class Intent(val action: String? = null, val data: android.net.Uri? = null) {
    var type: String? = null; var clipData: ClipData? = null
    private val extras = mutableMapOf<String, Any?>()
    fun putExtra(key: String, value: Any?) = apply { extras[key] = value }
    fun getStringExtra(key: String) = extras[key] as? String
    fun addFlags(flags: Int) = this
    companion object {
        const val ACTION_VIEW = "view"; const val ACTION_SEND = "send"; const val EXTRA_TEXT = "text"; const val EXTRA_SUBJECT = "subject"; const val EXTRA_TITLE = "title"; const val EXTRA_STREAM = "stream"; const val FLAG_GRANT_READ_URI_PERMISSION = 1
        fun createChooser(intent: Intent, title: String) = intent
    }
}
class ClipDescription { var extras: android.os.PersistableBundle? = null }
class ClipData private constructor(val text: String) { val description = ClipDescription(); companion object { fun newPlainText(label: String, text: String) = ClipData(text); fun newUri(resolver: ContentResolver, label: String, uri: android.net.Uri) = ClipData(uri.toString()) } }
class ClipboardManager { fun setPrimaryClip(clip: ClipData) {} }
