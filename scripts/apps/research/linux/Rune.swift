// swift-tools-version: 6.0
// Standalone API checks and Swift scene evaluation on Linux, without
// an external preview macro, developer tools or the Rust/Vulkan presenter.
import PackageDescription
let package = Package(
    name: "RuneAPICheck",
    products: [.library(name: "PreviewStack", type: .dynamic, targets: [
        "CoreGraphics","CoreLocation","MapKit","Combine","UIKit","SwiftUI","PreviewRuntime"
    ])],
    targets: [
        .target(name: "CoreGraphics",path:"Sources/CoreGraphicsStub"),
        .target(name: "CoreLocation",path:"Sources/CoreLocationStub"),
        .target(name: "Combine",path:"Sources/CombineStub"),
        .target(name: "SwiftUI",dependencies:["CoreGraphics","Combine"],path:"Sources/SwiftUILinux"),
        .target(name: "MapKit",dependencies:["SwiftUI","CoreLocation","CoreGraphics"],path:"Sources/MapKitStub"),
        .target(name: "UIKit",dependencies:["CoreGraphics"],path:"Sources/UIKitStub"),
        .target(name: "PreviewRuntime",dependencies:["SwiftUI"]),
        .executableTarget(name: "SceneLab",dependencies:["SwiftUI","Combine"],
                          swiftSettings:[.define("PORTABLE")])
    ],
    swiftLanguageModes:[.v5]
)
