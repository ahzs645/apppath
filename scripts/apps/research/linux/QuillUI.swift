// swift-tools-version:6.0
// UIKit dependencies only. These are the Linux targets in QuillUI's manifest.
import PackageDescription
let package = Package(
    name: "QuillProbe",
    products: [.library(name: "UIKit", targets: ["UIKit"])],
    targets: [
        .systemLibrary(name:"CGdkPixbuf", pkgConfig:"gdk-pixbuf-2.0"),
        .target(name: "QuillKit"),
        .target(name: "QuillFoundation", dependencies: ["QuillKit", "CGdkPixbuf"]),
        .target(name: "UniformTypeIdentifiers", path: "Sources/UniformTypeIdentifiersShim"),
        .target(name: "CoreTransferable", dependencies: ["UniformTypeIdentifiers"]),
        .target(name: "CoreGraphics", dependencies: ["QuillKit","QuillFoundation"]),
        .target(name: "Metal", dependencies: ["QuillFoundation"], path:"Sources/AppleFrameworkShims/Metal"),
        .target(name: "QuartzCore", dependencies:["QuillFoundation", "Metal"], path:"Sources/AppleFrameworkShims/QuartzCore"),
        .target(name: "CoreText", dependencies:["QuillFoundation"], path:"Sources/AppleFrameworkShims/CoreText"),
        .target(name: "UserNotifications", dependencies:["QuillKit","QuillFoundation"], path:"Sources/AppleFrameworkShims/UserNotifications"),
        .target(name: "QuillUIKit", dependencies: ["QuillFoundation", "QuillKit", "CoreGraphics", "QuartzCore", "CoreTransferable", "UniformTypeIdentifiers"]),
        .target(name: "UIKit", dependencies: ["QuillFoundation", "QuillUIKit", "QuillKit", "CoreGraphics", "UserNotifications", "QuartzCore", "CoreTransferable", "CoreText"], path: "Sources/UIKitShim"),
        .executableTarget(name:"AppPathProbe",dependencies:["UIKit"],path:"AppPath")
    ]
)
