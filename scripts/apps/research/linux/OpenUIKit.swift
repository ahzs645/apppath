// swift-tools-version:5.9
// Minimal Linux build graph. No Darwin targets or SwiftSyntax preview plugin.
import PackageDescription
let package = Package(
    name: "OpenUIKitProbe",
    products: [.library(name: "UIKit", targets: ["UIKit"])],
    targets: [
        .target(name: "CPortableIO"),
        .target(name: "CSTBTrueType"),
        .target(name: "CQuartz", publicHeadersPath: "include",
                cxxSettings: [.headerSearchPath("include"), .define("STBTT_STATIC"),
                              .define("STB_TRUETYPE_IMPLEMENTATION", to: "")]),
        .target(name: "OpenCoreGraphics", dependencies: ["CQuartz"]),
        .target(name: "OpenUIKit", dependencies: ["OpenCoreGraphics", "CSTBTrueType", "CPortableIO", "CQuartz"]),
        .target(name: "DeveloperToolsSupport"),
        .target(name: "OpenUIKitObjectiveC", path: "Sources/ObjectiveC"),
        .target(name: "UIKit", dependencies: ["OpenUIKit","DeveloperToolsSupport","OpenUIKitObjectiveC"],
                path: "Sources/UIKitShim"),
        .executableTarget(name:"AppPathProbe",dependencies:["UIKit"],path:"AppPath")
    ],
    cxxLanguageStandard: .cxx17
)
