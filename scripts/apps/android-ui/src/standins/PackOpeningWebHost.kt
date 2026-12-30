// Stands in for the WebView that draws TCGer's 3D packs.
package com.ahmadjalil.tcger.ui.packopening

import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Modifier

data class PackOpeningHostConfig(val remoteAssetBaseURL: String = "", val deterministic: Boolean = false, val debug: Boolean = false)

@Composable
@Suppress("UNUSED_PARAMETER")
internal fun PackOpeningWebHost(
    command: PackOpeningCommand?,
    reloadKey: Int,
    config: PackOpeningHostConfig,
    modifier: Modifier = Modifier,
    offlineDownloadManager: PackOfflineDownloadManager? = null,
    interactive: Boolean = true,
    onRemoteAssetAvailabilityChanged: (Boolean) -> Unit = {},
    onEvent: (PackOpeningBridgeEvent) -> Unit,
) {
    Box(modifier)
    LaunchedEffect(reloadKey) { onEvent(PackOpeningBridgeEvent.Error("The 3D packs run in a WebView, which this preview does not have.")) }
}
