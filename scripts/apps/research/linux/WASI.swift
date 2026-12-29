#if os(WASI)
// Used solely by the synchronous drag-item adapter on single threaded WASI.
public final class Progress: @unchecked Sendable {
    public let totalUnitCount: Int64
    public var completedUnitCount: Int64 = 0
    public init(totalUnitCount: Int64) { self.totalUnitCount = totalUnitCount }
}
#endif
