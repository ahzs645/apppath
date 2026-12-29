// swift-tools-version: 6.4
// Headless SwiftUI tests. No SDL compositor, window server or preview macros.
import PackageDescription
let package = Package(
    name: "CacaoHeadless",
    targets: [
        .target(name: "CacaoRender", exclude: ["CMakeLists.txt"]),
        .target(name: "CacaoTokens", dependencies: ["CacaoRender"], exclude: ["CMakeLists.txt"]),
        .target(name: "CacaoSymbols", exclude: ["CMakeLists.txt"]),
        .target(name: "Cacao", dependencies: ["CacaoRender", "CacaoTokens", "CacaoSymbols"], exclude: ["CMakeLists.txt"]),
        .target(name: "Combine", dependencies: ["Cacao"], exclude: ["CMakeLists.txt"]),
        .target(name: "SwiftUI", dependencies: ["Cacao"], exclude: ["CMakeLists.txt"]),
        .executableTarget(name: "AppPath", dependencies: ["SwiftUI", "Combine", "CacaoRender", "Cacao"]),
        .testTarget(name: "CacaoTests", dependencies: ["Cacao", "CacaoRender", "CacaoTokens", "Combine"],
                    exclude: ["EntryMacroTests.swift", "PreviewTests.swift"])
    ])
