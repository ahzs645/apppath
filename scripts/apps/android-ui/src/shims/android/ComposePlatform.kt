@file:Suppress("UNUSED_PARAMETER")
package androidx.compose.ui.platform
import androidx.compose.runtime.staticCompositionLocalOf
/** The page provides the application, screen size and font scale. */
val LocalContext = staticCompositionLocalOf<android.content.Context> { error("No context") }
class Configuration(val screenWidthDp: Int, val screenHeightDp: Int, val fontScale: Float, val orientation: Int = 1)
val LocalConfiguration = staticCompositionLocalOf { Configuration(412, 915, 1f) }
val LocalView = staticCompositionLocalOf { android.view.View() }
