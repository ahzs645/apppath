// swift-tools-version: 6.2
// Staged beside the UIKitWeb examples by build-uikit.sh.
import PackageDescription

let package = Package(
    name: "AppPathUIKit",
    dependencies: [
        .package(name: "SwiftUIWeb", path: "../.."),
        .package(path: "../../Packages/UIKitWeb"),
        .package(path: "../../Packages/WebGraphics"),
        .package(url: "https://github.com/swiftwasm/JavaScriptKit.git", exact: "0.58.0"),
    ],
    targets: [
        .executableTarget(
            name: "TCGerIOS",
            dependencies: [
                .product(name: "UIKit", package: "UIKitWeb"),
                .product(name: "SwiftUI", package: "SwiftUIWeb"),
                .product(name: "JavaScriptKit", package: "JavaScriptKit"),
            ],
            swiftSettings: [.swiftLanguageMode(.v5), .defaultIsolation(MainActor.self)],
            linkerSettings: [.unsafeFlags(["-Xlinker", "-z", "-Xlinker", "stack-size=4194304"])]
        ),
        .executableTarget(
            name: "AppPathUIKit",
            dependencies: [
                .product(name: "UIKit", package: "UIKitWeb"),
                .product(name: "WebGraphics", package: "WebGraphics"),
                .product(name: "WebGraphicsCanvas", package: "WebGraphics"),
                .product(name: "JavaScriptKit", package: "JavaScriptKit"),
                .product(name: "JavaScriptEventLoop", package: "JavaScriptKit"),
            ],
            linkerSettings: [.unsafeFlags(["-Xlinker", "-z", "-Xlinker", "stack-size=4194304"])]
        )
    ]
)
