// Compiled with TCGer's own files: declarations that UIKitWeb's frameworks lack.
import Accelerate
import CoreGraphics
import CoreImage
import CoreML
import Foundation
import UIKit
import Vision

// UIKitWeb declares this in UIKit. Apple's CoreGraphics has it too.
typealias CGContext = UIKit.CGContext

nonisolated final class VNCoreMLModel {
    init(for model: MLModel) throws { throw MLModelError() }
}
nonisolated struct VNClassificationObservation {
    let identifier: String
    let confidence: VNConfidence
}
nonisolated class VNRecognizedObjectObservation: VNDetectedObjectObservation {
    var labels: [VNClassificationObservation] { [] }
}
nonisolated enum VNImageCropAndScaleOption { case centerCrop, scaleFit, scaleFill }
nonisolated final class VNCoreMLRequest: VNImageBasedRequest {
    init(model: VNCoreMLModel) { super.init(completionHandler: nil) }
    var imageCropAndScaleOption = VNImageCropAndScaleOption.centerCrop
}
nonisolated final class VNDetectDocumentSegmentationRequest: VNImageBasedRequest, VNTypedRequestResults {
    typealias ResultObservation = VNRectangleObservation
}
nonisolated final class PerspectiveCorrection {
    var inputImage: CIImage?
    var topLeft = CGPoint.zero, topRight = CGPoint.zero, bottomLeft = CGPoint.zero, bottomRight = CGPoint.zero
    // Callers keep the uncorrected picture.
    var outputImage: CIImage? { nil }
}
nonisolated extension CIFilter {
    static func perspectiveCorrection() -> PerspectiveCorrection { PerspectiveCorrection() }
}

nonisolated let VNDetectRectanglesRequestRevision1 = 1
nonisolated extension VNRectangleObservation {
    // The corners become those of the box around them.
    convenience init(requestRevision: Int, topLeft: CGPoint, topRight: CGPoint, bottomRight: CGPoint, bottomLeft: CGPoint) {
        let x = [topLeft.x, topRight.x, bottomRight.x, bottomLeft.x]
        let y = [topLeft.y, topRight.y, bottomRight.y, bottomLeft.y]
        self.init(boundingBox: CGRect(x: x.min()!, y: y.min()!, width: x.max()! - x.min()!, height: y.max()! - y.min()!))
    }
}

nonisolated extension vDSP {
    enum DCTTransformType { case II }
    final class DCT {
        let count: Int
        init?(count: Int, transformType: DCTTransformType) { self.count = count }
        func transform(_ input: [Float], result: inout [Float]) {
            for k in 0..<count {
                result[k] = (0..<count).reduce(0) { sum, n in
                    sum + input[n] * Float(cos(Double.pi / Double(count) * (Double(n) + 0.5) * Double(k)))
                }
            }
        }
    }
}

nonisolated final class ByteCountFormatter {
    enum CountStyle { case file }
    var countStyle = CountStyle.file
    func string(fromByteCount count: Int64) -> String {
        var value = Double(count), unit = 0
        while value >= 1000, unit < 4 { value /= 1000; unit += 1 }
        let digits = unit < 2 || value >= 100 ? value.rounded() : (value * 10).rounded() / 10
        return "\(digits == digits.rounded() ? String(Int(digits)) : String(digits)) \(["bytes", "KB", "MB", "GB", "TB"][unit])"
    }
    static func string(fromByteCount count: Int64, countStyle: CountStyle) -> String {
        ByteCountFormatter().string(fromByteCount: count)
    }
}
