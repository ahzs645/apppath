@file:Suppress("UNUSED_PARAMETER")
package androidx.activity.compose
import androidx.activity.result.contract.ActivityResultContract
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember

class ManagedActivityResultLauncher<I, O> { fun launch(input: I) {} }
/** No file or photo picker in the preview: launching one does nothing. */
@Composable fun <I, O> rememberLauncherForActivityResult(contract: ActivityResultContract<I, O>, onResult: (O) -> Unit) = remember { ManagedActivityResultLauncher<I, O>() }

@OptIn(androidx.compose.ui.ExperimentalComposeUiApi::class)
@Composable fun BackHandler(enabled: Boolean = true, onBack: () -> Unit) = androidx.compose.ui.backhandler.BackHandler(enabled, onBack)
