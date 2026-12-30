// Stands in for TCGerApplication.kt, which opens a database and a server connection.
package com.ahmadjalil.tcger

import com.ahmadjalil.tcger.data.gamepackage.GamePackageStore
import com.ahmadjalil.tcger.data.preferences.CurrencyRates
import com.ahmadjalil.tcger.data.preferences.PreferencesStore
import com.ahmadjalil.tcger.data.scanner.model.ScannerAssetStore
import com.ahmadjalil.tcger.domain.TCGerRepository

object BuildConfig {
    const val DEBUG = false
    const val VERSION_NAME = "preview"
    const val VERSION_CODE = 1
    const val CATALOG_BASE_URL = "https://preview.invalid"
    const val SCANNER_ASSET_BASE_URL = "https://preview.invalid"
    const val REQUIRE_SIGNED_OFFICIAL_GAME_PACKAGES = true
    const val APPLICATION_ID = "com.ahmadjalil.tcger"
}

data class AppContainer(
    val preferences: PreferencesStore,
    val currencyRates: CurrencyRates,
    val scannerAssets: ScannerAssetStore,
    val gamePackages: GamePackageStore,
    val repository: TCGerRepository,
)

class TCGerApplication(repository: TCGerRepository) : android.app.Application() {
    val container = AppContainer(PreferencesStore(this), CurrencyRates(this), ScannerAssetStore(), GamePackageStore(this, BuildConfig.CATALOG_BASE_URL), repository)
}
