// Live scanning is unavailable, which TCGer checks before it opens a scanner.
import Foundation
import UIKit
import Vision

public enum RecognizedItem {
    public struct Barcode { public var payloadStringValue: String? { nil } }
    public struct Text { public var transcript: String { "" } }
    case text(Text)
    case barcode(Barcode)
}
@MainActor public protocol DataScannerViewControllerDelegate: AnyObject {
    func dataScanner(_ dataScanner: DataScannerViewController, didAdd addedItems: [RecognizedItem], allItems: [RecognizedItem])
}
@MainActor open class DataScannerViewController: UIViewController {
    public struct RecognizedDataType {
        public static func barcode(symbologies: [VNBarcodeSymbology] = []) -> Self { Self() }
        public static func text(languages: [String] = []) -> Self { Self() }
    }
    public enum QualityLevel { case balanced, fast, accurate }
    public static var isSupported: Bool { false }
    public static var isAvailable: Bool { false }
    public init(
        recognizedDataTypes: [RecognizedDataType], qualityLevel: QualityLevel = .balanced,
        recognizesMultipleItems: Bool = false, isHighFrameRateTrackingEnabled: Bool = true,
        isPinchToZoomEnabled: Bool = true, isGuidanceEnabled: Bool = true, isHighlightingEnabled: Bool = false
    ) { super.init(nibName: nil, bundle: nil) }
    public required init?(coder: NSCoder) { nil }
    public weak var delegate: (any DataScannerViewControllerDelegate)?
    public var isScanning: Bool { false }
    public func startScanning() throws { throw CancellationError() }
    public func stopScanning() {}
}
