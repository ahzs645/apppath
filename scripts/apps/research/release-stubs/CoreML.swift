// No model runs in the browser. Loading one throws, which TCGer handles.
@_exported import CoreVideo
import Foundation

public struct MLModelError: Error { public init() {} }
public enum MLComputeUnits: Int, Sendable { case cpuOnly, cpuAndGPU, all, cpuAndNeuralEngine }
open class MLModelConfiguration: @unchecked Sendable {
    public init() {}
    open var computeUnits = MLComputeUnits.all
}
open class MLImageConstraint: @unchecked Sendable {
    init() {}
    public var pixelsWide: Int { 0 }
    public var pixelsHigh: Int { 0 }
}
open class MLFeatureDescription: @unchecked Sendable {
    init() {}
    public var imageConstraint: MLImageConstraint? { nil }
}
open class MLModelDescription: @unchecked Sendable {
    init() {}
    public var inputDescriptionsByName: [String: MLFeatureDescription] { [:] }
}
open class MLMultiArray: @unchecked Sendable {
    init() {}
    public var count: Int { 0 }
    public subscript(index: Int) -> NSNumber { 0 }
}
open class MLFeatureValue: @unchecked Sendable {
    public init(pixelBuffer: CVPixelBuffer) {}
    public var multiArrayValue: MLMultiArray? { nil }
}
public protocol MLFeatureProvider {
    func featureValue(for featureName: String) -> MLFeatureValue?
}
open class MLDictionaryFeatureProvider: MLFeatureProvider, @unchecked Sendable {
    public init(dictionary: [String: Any]) throws {}
    public func featureValue(for featureName: String) -> MLFeatureValue? { nil }
}
open class MLModel: @unchecked Sendable {
    public init(contentsOf url: URL, configuration: MLModelConfiguration = MLModelConfiguration()) throws { throw MLModelError() }
    public let modelDescription = MLModelDescription()
    open func prediction(from input: any MLFeatureProvider) async throws -> any MLFeatureProvider { throw MLModelError() }
}
