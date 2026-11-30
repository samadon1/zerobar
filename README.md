<h1 align="center">ZeroBar</h1>

<p align="center">
  <strong>The emergency network that still works when the network is gone.</strong><br />
  One hybrid AI pipeline on Firebase AI Logic, running on Web, Android and iOS.
</p>

<p align="center">
  <a href="https://zerobar-hybrid-ai-2026.web.app"><img src="https://img.shields.io/badge/Live_app-zerobar--hybrid--ai--2026.web.app-B7E852?style=for-the-badge&logo=firebase&logoColor=black" alt="Live app" /></a>
  <a href="https://www.youtube.com/watch?v=LC_UNUr43KA"><img src="https://img.shields.io/badge/Demo_video-Web_·_Android_·_iOS-FF0000?style=for-the-badge&logo=youtube&logoColor=white" alt="Demo video" /></a>
  <a href="https://github.com/samadon1/zerobar/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/samadon1/zerobar/ci.yml?style=for-the-badge&label=CI" alt="CI status" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-F8FAFC?style=for-the-badge" alt="MIT license" /></a>
</p>

<p align="center">
  <a href="https://zerobar-hybrid-ai-2026.web.app">
    <img src="./docs/media/live-map.png" alt="ZeroBar command map: blackout zone, relay route and a Cloud Gemini incident brief" width="100%" />
  </a>
</p>

When the towers go down, a phone can still think. ZeroBar runs the on-device model to strip personal data from an SOS and pack it into a beacon under 400 bytes. Beacons pass from device to device until one reaches a signal, and then Cloud Gemini fuses them, settles conflicting reports, and sends each person an instruction of about 100 bytes.

Built for the **#BuildHybridAI 2026** hackathon on Firebase AI Logic hybrid inference.

## How it works

<p align="center">
  <img src="./docs/media/architecture-diagram.jpg" alt="Three stages: on-device privacy vault, edge triage, cloud fusion" width="100%" />
</p>

| Stage | Runs on | Inference mode | Result |
| :--- | :--- | :--- | :--- |
| **1. Privacy vault** | The phone | `ONLY_ON_DEVICE` | Names, SSNs, phone numbers, house numbers and medical IDs are removed in memory. The raw message never leaves the device. |
| **2. Triage** | The phone | `PREFER_ON_DEVICE` | A structured beacon under 400 bytes, plus first-aid steps for the people on scene. Pinned on-device at zero bars. |
| **3. Fusion** | Cloud Gemini | `ONLY_IN_CLOUD` | Beacons and hazard photos from many phones merged into ranked incidents, with contradictions resolved and a directive sent back to each sender. |

On the web, one `Schema` constrains both Gemini Nano and Cloud Gemini, so the phone and the cloud write the same beacon format. Each result is labelled with the engine that produced it, read from `response.inferenceSource`.

## Try it in two minutes

Open the [live app](https://zerobar-hybrid-ai-2026.web.app) on a laptop.

1. **Story Tour** plays the whole pipeline with captions.
2. **PII Vault** (left panel) shows every identifier struck through next to the beacon that was sent in its place.
3. **Recon Vision** attaches a hazard image to a beacon and escalates it to Cloud Gemini, which reconciles two witnesses who disagree about which bridge approach is open.
4. **Blueprint, then Test Live DB Firewall** fires two attack writes and one clean beacon at the production database, and shows what the rules did with each.
5. **Field SOS** is the phone node. Tap emergency tiles, press Broadcast, and watch the report get scrubbed and packed. On a phone, the [live link](https://zerobar-hybrid-ai-2026.web.app/?mode=mobile&room=CASCADIA-01) opens here directly.
6. **Overview** has a planning model with its assumptions shown: at 50 on-device turns per person and 20 beacons fused per uplink, cloud calls drop by 99.9 percent.

| PII Vault | Field SOS |
| :---: | :---: |
| <img src="./docs/media/pii-vault.png" alt="PII Vault: identifiers struck through beside the outgoing beacon" width="100%" /> | <img src="./docs/media/field-sos.png" alt="Field SOS: the phone node with peer radar and emergency tiles" width="100%" /> |

## Measured on the production build

| What | Result |
| :--- | :--- |
| First answer after pressing Broadcast | Under 10 milliseconds, with no network |
| Cloud Gemini fusion of three beacons plus a hazard image | 2.1 to 2.6 seconds |
| Beacon payload | 244 to 277 bytes, against a 400 byte budget |
| Rescue directive sent back to each person | 73 to 109 bytes |
| Attack write carrying the raw report | Rejected with `PERMISSION_DENIED` |
| Attack write with an SSN in the summary | Rejected with `PERMISSION_DENIED` |
| SOS from a phone to a laptop over WebRTC | In the laptop's queue in about 0.5 seconds, with the raw report left behind on the phone |

## What is in the repo

| Platform | Path | On-device model | App Check |
| :--- | :--- | :--- | :--- |
| **Web** (command center and phone PWA) | [`src/`](./src/) | Gemini Nano in Chrome | reCAPTCHA Enterprise |
| **Android** | [`android/ZeroBarField/`](./android/ZeroBarField/) | Gemini Nano through AICore | Play Integrity |
| **iOS** | [`ios/ZeroBarField/`](./ios/ZeroBarField/) | Apple Foundation Models | App Attest |

The same hybrid call on each platform:

```
// Web
getGenerativeModel(ai, { mode: InferenceMode.PREFER_ON_DEVICE, ... })

// Android
generativeModel(onDeviceConfig = OnDeviceConfig(mode = InferenceMode.PREFER_ON_DEVICE))

// iOS
generativeModelSession(
  model: .hybridModel(primary: .systemModel(), secondary: .geminiModel(name:)))
```

All three write the same beacon to the same Firestore rooms, guarded by [`firestore.rules`](./firestore.rules). The web app is the reference build and the live demo. The Android app has been run on the Android emulator and the iOS app on the iOS simulator. Neither has an on-device model, so on both the `PREFER_ON_DEVICE` call falls back to Cloud Gemini, the app labels the answer Cloud Gemini, and the beacon is delivered to the live room, which is the hybrid SDK doing its job.

<p align="center">
  <img src="./docs/media/native-apps.png" alt="The Android and iOS apps, each showing what left the phone, what was removed on it, and a beacon delivered through the hybrid fallback" width="78%" />
</p>
 [CI](https://github.com/samadon1/zerobar/actions/workflows/ci.yml) builds all three on every push: the web bundle, the Android debug APK, and the iOS app module for arm64.

The files worth reading first:

- [`src/services/firebase.ts`](./src/services/firebase.ts): the three model configurations, the shared schemas and App Check.
- [`src/services/hybridEngine.ts`](./src/services/hybridEngine.ts): the pipeline. Privacy vault, triage, cloud fusion, the inference queue, deadlines and fallbacks. The model can only point at identifiers that appear word for word in the report, and its output is validated before it is used.
- [`src/services/piiRules.ts`](./src/services/piiRules.ts): the pattern rules that run on every report, with adversarial tests beside them.
- [`firestore.rules`](./firestore.rules): the database whitelists the beacon's fields and refuses the raw report and SSN-shaped or phone-shaped numbers in any free-text field.
- [`src/services/webrtcMesh.ts`](./src/services/webrtcMesh.ts): peer-to-peer data channels between devices in a room. The raw report is stripped on send and again on receive.

## Run it locally

```bash
git clone https://github.com/samadon1/zerobar.git
cd zerobar
npm install
cp .env.example .env   # add your Firebase project keys
npm run dev
```

```bash
npm test                              # 25 unit tests: scrubber (with adversarial cases), wire boundary, beacon budget, inference queue
node scripts/verify-submission.mjs    # 14 checks across TypeScript, Swift, Kotlin and the security rules
```

**Gemini Nano in Chrome.** Use desktop Chrome 138 or later, enable `#optimization-guide-on-device-model` and `#prompt-api-for-gemini-nano` in `chrome://flags`, and restart. Without it the app still runs: it answers from local rules and labels the result `Local rules`.

**App Check on localhost.** Add `?appcheck=debug` to the URL, then register the debug token Chrome prints in Firebase Console under App Check, Apps, Manage debug tokens.

**Android.** `cd android/ZeroBarField && ./gradlew :app:assembleDebug`. Add your `google-services.json` to `app/` to connect it to Firebase. More in [`android/README.md`](./android/README.md).

**iOS.** `cd ios/ZeroBarField && swift build --triple arm64-apple-ios18.0 --sdk "$(xcrun --sdk iphoneos --show-sdk-path)"` builds the app module. To run it, add the package to an Xcode app target with your `GoogleService-Info.plist`. More in [`ios/README.md`](./ios/README.md).

## License

MIT. See [LICENSE](./LICENSE).
