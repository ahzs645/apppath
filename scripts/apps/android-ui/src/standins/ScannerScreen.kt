// Stands in for the camera screen: CameraX, ML Kit and ONNX have no web version.
package com.ahmadjalil.tcger.ui.screens

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.TextButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.ahmadjalil.tcger.data.scanner.AndroidScannerRequest
import com.ahmadjalil.tcger.data.scanner.AndroidScannerRequestHandler
import com.ahmadjalil.tcger.data.scanner.AndroidScannerResultRequestHandler
import com.ahmadjalil.tcger.domain.CatalogCard
import com.ahmadjalil.tcger.ui.AppUiState
import com.ahmadjalil.tcger.ui.AppViewModel

enum class ScannerInput { CAMERA, PHOTO_LIBRARY }

@Composable
@Suppress("UNUSED_PARAMETER")
fun ScannerScreen(
    state: AppUiState,
    contentPadding: PaddingValues,
    viewModel: AppViewModel,
    onBack: () -> Unit,
    scannerRequestHandler: AndroidScannerRequestHandler? = null,
    guidedScannerRequestHandler: AndroidScannerResultRequestHandler? = null,
    bulkScannerRequestHandler: ((List<AndroidScannerRequest>) -> Unit)? = null,
    onBulkAddToBinder: ((String, List<CatalogCard>) -> Unit)? = null,
    initialBinderId: String? = null,
    initialGame: String? = null,
    initialInput: ScannerInput = ScannerInput.CAMERA,
    startsWithSingleCard: Boolean = false,
) {
    Column(Modifier.padding(contentPadding).padding(16.dp)) {
        ScreenTitle("Scan")
        EmptyPane("The scanner needs a phone", "This preview has no camera. Install TCGer to scan a card.")
        TextButton(onClick = onBack) { Text("Back") }
    }
}
