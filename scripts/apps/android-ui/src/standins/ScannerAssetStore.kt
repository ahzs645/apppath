// Stands in for the store that downloads recognition models. None can be installed here.
package com.ahmadjalil.tcger.data.scanner.model

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

data class ScannerAssetManifestFile(val file: String, val bytes: Long, val sha256: String)
data class ScannerAssetManifest(val version: String, val displayedCardCount: Int, val downloadBytes: Long)

sealed interface ScannerAssetInstallStatus {
    data object NotInstalled : ScannerAssetInstallStatus
    data class Installing(val completedBytes: Long, val totalBytes: Long) : ScannerAssetInstallStatus { val progress = 0f }
    data class Installed(val manifest: ScannerAssetManifest) : ScannerAssetInstallStatus
    data class Failed(val message: String, val installedManifest: ScannerAssetManifest? = null) : ScannerAssetInstallStatus
}

class ScannerAssetStore {
    val availableDownloadGames = supportedDownloadGames
    private val current = MutableStateFlow<Map<String, ScannerAssetInstallStatus>>(emptyMap())
    val statuses: StateFlow<Map<String, ScannerAssetInstallStatus>> = current
    val remoteManifests: StateFlow<Map<String, ScannerAssetManifest>> = MutableStateFlow(emptyMap())
    internal fun setPackageSources(@Suppress("UNUSED_PARAMETER") sources: Map<String, Pair<String, ScannerAssetManifestFile>>) {}
    fun refreshManifest(@Suppress("UNUSED_PARAMETER") game: String) {}
    fun install(game: String) { current.value += game to ScannerAssetInstallStatus.Failed("Scanner models are not part of this preview.") }
    fun remove(game: String) { current.value -= game }
    companion object { val supportedDownloadGames = listOf("pokemon", "magic", "yugioh") }
}
