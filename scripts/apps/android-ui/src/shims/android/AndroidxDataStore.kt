package androidx.datastore.preferences
import android.content.Context
import androidx.datastore.preferences.core.DataStore
import kotlin.properties.ReadOnlyProperty
fun preferencesDataStore(@Suppress("UNUSED_PARAMETER") name: String): ReadOnlyProperty<Context, DataStore> { val store = DataStore(); return ReadOnlyProperty { _, _ -> store } }
