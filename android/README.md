# ZeroBar for Android

The ZeroBar field node as a native Android app: Jetpack Compose, Firebase AI Logic hybrid inference with Gemini Nano through AICore, App Check and offline-first Firestore. It writes the same beacon to the same Firestore rooms as the web and iOS apps.

## How it uses Firebase AI Logic

| Stage | Call | What happens |
| :--- | :--- | :--- |
| Privacy vault | `generativeModel(onDeviceConfig = OnDeviceConfig(mode = InferenceMode.ONLY_ON_DEVICE))` | Identifiers are removed on the device. Pattern rules always run over the result. |
| Triage | `OnDeviceConfig(mode = InferenceMode.PREFER_ON_DEVICE)`, or `ONLY_ON_DEVICE` in zero-bar mode | The report becomes a beacon under 400 bytes with first-aid steps. With signal and no local model, the call falls back to Cloud Gemini. |

The app reads `response.inferenceSource` and labels every answer On device, Cloud Gemini or Local rules, so you can see which engine answered. The code is in [`HybridAIEngine.kt`](./ZeroBarField/app/src/main/java/app/zerobar/field/services/HybridAIEngine.kt).

## Build

```bash
cd android/ZeroBarField
./gradlew :app:assembleDebug
```

This needs JDK 17 or later and the Android SDK (platform 35). The APK is written to `app/build/outputs/apk/debug/`. CI runs this build on every push.

## Connect it to Firebase

1. In the Firebase console, add an Android app with the package name `app.zerobar.field`.
2. Download `google-services.json` into `ZeroBarField/app/`. The Google Services plugin turns on by itself when the file is there.
3. Debug builds use the App Check debug provider. Run the app once, copy the debug token it prints to Logcat, and register it under App Check, Apps, Manage debug tokens. Release builds use Play Integrity.

Without `google-services.json` the app still runs, on local rules only.

## Run

On a device with AICore and Gemini Nano, the privacy vault and triage run on the device. On the emulator there is no on-device model, so the vault runs on pattern rules and, once you switch off zero-bar mode, triage falls back to Cloud Gemini and the beacon syncs to Firestore.

Versions: Kotlin 2.3.21, Android Gradle Plugin 8.7.3, Gradle 8.11.1, Firebase BoM 35.2.0, `firebase-ai-ondevice` 16.0.0-beta08.
