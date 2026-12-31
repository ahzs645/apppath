// The page around TCGer's Android app: theme, text size and screen come from the browser.
@file:OptIn(ExperimentalComposeUiApi::class, androidx.compose.ui.InternalComposeUiApi::class, kotlin.js.ExperimentalJsExport::class, kotlin.js.ExperimentalWasmJsInterop::class)
package com.ahmadjalil.tcger.preview

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.LocalSystemTheme
import androidx.compose.ui.Modifier
import androidx.compose.ui.SystemTheme
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.Configuration
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFontFamilyResolver
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.LocalPlatformWindowInsets
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.platform.PlatformInsets
import androidx.compose.ui.platform.PlatformWindowInsets
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.platform.Font
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.window.ComposeViewport
import androidx.lifecycle.viewmodel.compose.androidViewModels
import androidx.navigation.NavHostController
import com.ahmadjalil.tcger.TCGerApplication
import com.ahmadjalil.tcger.ui.TCGerApp
import com.ahmadjalil.tcger.ui.screens.BackupTransferViewModel
import kotlinx.browser.document
import kotlinx.browser.window
import kotlinx.coroutines.await
import org.khronos.webgl.ArrayBuffer
import org.khronos.webgl.Int8Array
import org.khronos.webgl.get
import kotlinx.coroutines.flow.first

private fun option(name: String, fallback: String): String = js("String((globalThis.tcgerAndroid ?? {})[name] ?? fallback)")
private fun announce(name: String, value: String): Unit = js("globalThis.dispatchEvent(new CustomEvent('tcger-android', { detail: { name, value } }))")

private var theme by mutableStateOf(option("theme", "system"))
private var fontScale by mutableFloatStateOf(option("fontScale", "1").toFloatOrNull() ?: 1f)
private var wanted by mutableStateOf<String?>(option("screen", "").ifEmpty { null })

@JsExport fun setTheme(name: String) { theme = name }
@JsExport fun setFontScale(scale: Double) { fontScale = scale.toFloat() }
/** A route of TCGer's own navigation, for example `collections` or `binder/trade-binder`. */
@JsExport fun openScreen(route: String) { wanted = route }
@JsExport fun setReduceMotion(on: Boolean) { Motion.reduced = on }

/** A link such as `tcger://scan`, which MainActivity hands to the app on a phone. */
private var link by mutableStateOf<String?>(null)
@JsExport fun openLink(url: String) { link = url }

/** TCGerApp keeps its controller to itself. patches/navigation.patch hands it over here. */
internal var navigation by mutableStateOf<NavHostController?>(null)

/** The status bar and the gesture bar of the phone around the page, in CSS pixels. */
private class PhoneInsets(density: Float) : PlatformWindowInsets {
    override val statusBars = PlatformInsets(getTop = { (safeTop * density).toInt() })
    override val navigationBars = PlatformInsets(getBottom = { (safeBottom * density).toInt() })
    override val systemBars = PlatformInsets(getTop = { statusBars.top }, getBottom = { navigationBars.bottom })
}
private var safeTop by mutableFloatStateOf(option("safeTop", "0").toFloatOrNull() ?: 0f)
private var safeBottom by mutableFloatStateOf(option("safeBottom", "0").toFloatOrNull() ?: 0f)
@JsExport fun setSafeArea(top: Double, bottom: Double) { safeTop = top.toFloat(); safeBottom = bottom.toFloat() }

private suspend fun bytes(path: String): ByteArray {
    val response = window.fetch(path).await<org.w3c.fetch.Response>()
    check(response.ok) { "$path: ${response.status}" }
    val all = Int8Array(response.arrayBuffer().await<ArrayBuffer>())
    return ByteArray(all.length) { all[it] }
}
private suspend fun roboto(): FontFamily {
    val data = bytes("./fonts/roboto.ttf")
    return FontFamily(listOf(FontWeight.Normal, FontWeight.Medium, FontWeight.SemiBold, FontWeight.Bold).map {
        Font("roboto-${it.weight}", data, it, variationSettings = FontVariation.Settings(FontVariation.weight(it.weight)))
    })
}
private fun Typography.with(family: FontFamily) = Typography(
    displayLarge.copy(fontFamily = family), displayMedium.copy(fontFamily = family), displaySmall.copy(fontFamily = family),
    headlineLarge.copy(fontFamily = family), headlineMedium.copy(fontFamily = family), headlineSmall.copy(fontFamily = family),
    titleLarge.copy(fontFamily = family), titleMedium.copy(fontFamily = family), titleSmall.copy(fontFamily = family),
    bodyLarge.copy(fontFamily = family), bodyMedium.copy(fontFamily = family), bodySmall.copy(fontFamily = family),
    labelLarge.copy(fontFamily = family), labelMedium.copy(fontFamily = family), labelSmall.copy(fontFamily = family),
)

suspend fun main() {
    installMotion()
    Motion.reduced = option("reduceMotion", "") == "true"
    val direction = if (option("rightToLeft", "") == "true") LayoutDirection.Rtl else LayoutDirection.Ltr
    val family = roboto()
    // TCGer uses a few arrows and a check mark that Roboto does not have.
    val symbols = FontFamily(Font("symbols", bytes("./fonts/symbols.ttf")))
    val arrows = FontFamily(Font("arrows", bytes("./fonts/arrows.ttf")))
    val application = TCGerApplication(SampleRepository())
    androidViewModels[BackupTransferViewModel::class] = ::BackupTransferViewModel
    // Missing letters would otherwise be fetched from Google's servers.
    ComposeViewport(document.getElementById("app")!!, configure = { fontFallbackUrl = null }) {
        val fonts = LocalFontFamilyResolver.current
        var ready by remember { mutableStateOf(false) }
        LaunchedEffect(Unit) { fonts.preload(symbols); fonts.preload(arrows); ready = true }
        val density = LocalDensity.current
        val size = LocalWindowInfo.current.containerSize
        val system = when (theme) { "dark" -> SystemTheme.Dark; "light" -> SystemTheme.Light; else -> LocalSystemTheme.current }
        CompositionLocalProvider(
            LocalContext provides application,
            LocalSystemTheme provides system,
            LocalLayoutDirection provides direction,
            LocalDensity provides Density(density.density, fontScale),
            LocalConfiguration provides Configuration((size.width / density.density).toInt(), (size.height / density.density).toInt(), fontScale),
            LocalPlatformWindowInsets provides remember(density.density) { PhoneInsets(density.density) },
        ) {
            // TCGerTheme sets only colors, so it takes the letters from here.
            // Behind it is the window colour of Android's Theme.Material, which TCGer's theme builds on.
            val window = if (system == SystemTheme.Dark) Color(0xFF303030) else Color(0xFFFAFAFA)
            if (ready) MaterialTheme(typography = MaterialTheme.typography.with(family)) {
                Box(Modifier.fillMaxSize().background(window)) {
                    Watched { TCGerApp(application.container, link) { link = null } }
                }
            }
        }
        LaunchedEffect(Unit) { application.container.preferences.finishSetup() }
        LaunchedEffect(navigation) { navigation?.currentBackStackEntryFlow?.collect { announce("screen", it.destination.route.orEmpty()) } }
        LaunchedEffect(navigation, wanted) {
            val controller = navigation ?: return@LaunchedEffect
            val route = wanted ?: return@LaunchedEffect
            controller.currentBackStackEntryFlow.first()
            controller.navigate(route) { launchSingleTop = true }
            wanted = null
        }
    }
}
