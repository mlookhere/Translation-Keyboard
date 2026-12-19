// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "KeyboardExtensionStateTests",
    platforms: [.iOS(.v18), .macOS(.v13)],
    dependencies: [.package(path: "CorePackage")],
    targets: [
        .target(
            name: "KeyboardExtensionState",
            dependencies: [.product(name: "KeyboardCore", package: "CorePackage")],
            path: "KeyboardExtension",
            exclude: ["Info.plist", "KeyboardViewController.swift", "LiveTextHost.swift",
                      "PrivacyInfo.xcprivacy", "TranslateKeyboardExtension.entitlements"],
            sources: ["KeyboardState.swift", "KeyboardPreferences.swift"]
        ),
        .testTarget(
            name: "KeyboardExtensionStateTests",
            dependencies: ["KeyboardExtensionState", .product(name: "KeyboardCore", package: "CorePackage")],
            path: "StateTests"
        )
    ]
)
