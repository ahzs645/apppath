package androidx.compose.ui.window
/** The Android-only parameter has no meaning in a page. */
fun DialogProperties(dismissOnBackPress: Boolean = true, dismissOnClickOutside: Boolean = true, usePlatformDefaultWidth: Boolean = true, @Suppress("UNUSED_PARAMETER") decorFitsSystemWindows: Boolean) =
    DialogProperties(dismissOnBackPress = dismissOnBackPress, dismissOnClickOutside = dismissOnClickOutside, usePlatformDefaultWidth = usePlatformDefaultWidth)
