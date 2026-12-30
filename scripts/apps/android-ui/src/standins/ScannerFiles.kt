// The two scanner files that need Android bitmaps or a camera, reduced to the types that the settings screens read.
package com.ahmadjalil.tcger.data.scanner

import kotlinx.serialization.Serializable

enum class ScannerAttemptImageKind { ORIGINAL, CARD_CROP }
@Serializable data class ScannerAttemptImageReference(val fileName: String, val kind: ScannerAttemptImageKind, val width: Int, val height: Int, val normalizedQuad: List<List<Double>>? = null)

enum class ScannerDiagnosticStatus { PASS, FAIL, INFO }
data class ScannerAssetDiagnosticItem(val id: String, val name: String, val status: ScannerDiagnosticStatus, val detail: String)
object ScannerAttemptImageStore { fun validRelativeName(name: String) = '/' !in name }
