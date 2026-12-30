package androidx.lifecycle.viewmodel.compose

import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import kotlin.reflect.KClass

/** Android builds these by reflection. The page keeps a constructor for each. */
val androidViewModels = mutableMapOf<KClass<*>, (android.app.Application, SavedStateHandle) -> ViewModel>()

@Composable
inline fun <reified T : ViewModel> viewModel(key: String): T {
    val application = LocalContext.current.applicationContext as android.app.Application
    return viewModel(key = key, factory = viewModelFactory { initializer { androidViewModels.getValue(T::class)(application, createSavedStateHandle()) as T } })
}
