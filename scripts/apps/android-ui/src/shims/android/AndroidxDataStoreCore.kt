package androidx.datastore.preferences.core
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
class Key<T>(val name: String)
fun stringPreferencesKey(name: String) = Key<String>(name)
fun booleanPreferencesKey(name: String) = Key<Boolean>(name)
open class Preferences(protected val values: MutableMap<String, Any>) {
    @Suppress("UNCHECKED_CAST") operator fun <T> get(key: Key<T>): T? = values[key.name] as T?
    fun asMap(): Map<String, Any> = values
    override fun equals(other: Any?) = other is Preferences && other.values == values
    override fun hashCode() = values.hashCode()
}
class MutablePreferences(values: MutableMap<String, Any>) : Preferences(values) {
    operator fun <T : Any> set(key: Key<T>, value: T) { values[key.name] = value }
    fun remove(key: Key<*>) { values.remove(key.name) }
}
class DataStore { internal val state = MutableStateFlow(Preferences(mutableMapOf())); val data: Flow<Preferences> = state }
suspend fun DataStore.edit(change: suspend (MutablePreferences) -> Unit): Preferences {
    val next = MutablePreferences(state.value.asMap().toMutableMap()); change(next)
    return Preferences(next.asMap().toMutableMap()).also { state.value = it }
}
