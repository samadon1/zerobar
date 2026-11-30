# ZeroBar for iOS

The ZeroBar field node as a native iOS app: SwiftUI, Firebase AI Logic hybrid sessions with Apple Foundation Models, App Check and offline-first Firestore. It writes the same beacon to the same Firestore rooms as the web and Android apps.

## How it uses Firebase AI Logic

| Stage | Call | What happens |
| :--- | :--- | :--- |
| Privacy vault | `ai.generativeModelSession(model: .systemModel())` | A session pinned to the on-device system model removes identifiers. There is no secondary model, so this call cannot reach the cloud. Pattern rules always run over the result. |
| Triage | `ai.generativeModelSession(model: .hybridModel(primary: .systemModel(), secondary: .geminiModel(name:)))`, or `.systemModel()` alone in zero-bar mode | The report becomes a beacon under 400 bytes with first-aid steps. With signal and no local model, the session falls back to Cloud Gemini. |

The app reads which model answered from the response and labels every answer On device, Cloud Gemini or Local rules. The code is in [`HybridAIEngine.swift`](./ZeroBarField/Services/HybridAIEngine.swift).

## Build

```bash
cd ios/ZeroBarField
swift build --triple arm64-apple-ios18.0 --sdk "$(xcrun --sdk iphoneos --show-sdk-path)"
```

This needs Xcode 16 or later; the hybrid session API needs Swift 6.2.3 (Xcode 26.2). CI runs this build on every push.

## Run

`ZeroBarField` is a Swift package with the app's entry point in `ZeroBarFieldApp.swift`. To run it:

1. In Xcode, create an iOS App target and add this package's sources (or add the package and call `ZeroBarFieldApp`).
2. In the Firebase console, add an iOS app with your bundle identifier and add its `GoogleService-Info.plist` to the target.
3. Debug builds use the App Check debug provider. Run once, copy the debug token from the console, and register it under App Check, Apps, Manage debug tokens. Release builds use App Attest.

On a device with Apple Intelligence, the privacy vault and triage run on the device. On the simulator there is no on-device model, so the vault runs on pattern rules and, once you switch off zero-bar mode, triage falls back to Cloud Gemini and the beacon syncs to Firestore.
