package androidx.lifecycle
open class AndroidViewModel(@PublishedApi internal val application: android.app.Application) : ViewModel() {
    @Suppress("UNCHECKED_CAST") fun <T : android.app.Application> getApplication(): T = application as T
}
