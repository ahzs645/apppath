// Reports a failure, so callers treat the frame as unreadable.
@_exported import CoreVideo
import CoreGraphics
import Foundation

public func VTCreateCGImageFromCVPixelBuffer(
    _ pixelBuffer: CVPixelBuffer, options: CFDictionary?, imageOut: UnsafeMutablePointer<CGImage?>
) -> OSStatus { OSStatus(kCVReturnError) }
