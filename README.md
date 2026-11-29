<h1 align="center">ZeroBar</h1>

<p align="center">
  <strong>Hybrid AI emergency triage that keeps working at zero bars.</strong><br />
  Gemini Nano on the phone, Cloud Gemini when a signal appears. Web, iOS and Android.
</p>

<p align="center">
  <a href="https://zerobar-hybrid-ai-2026.web.app"><img src="https://img.shields.io/badge/Live_app-zerobar--hybrid--ai--2026.web.app-B7E852?style=for-the-badge&logo=firebase&logoColor=black" alt="Live app" /></a>
  <a href="https://vimeo.com/1250992765"><img src="https://img.shields.io/badge/Demo_video-2_min-1AB7EA?style=for-the-badge&logo=vimeo&logoColor=white" alt="Demo video" /></a>
  <a href="https://github.com/samadon1/zerobar/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/samadon1/zerobar/ci.yml?style=for-the-badge&label=CI" alt="CI status" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-F8FAFC?style=for-the-badge" alt="MIT license" /></a>
</p>

<p align="center">
  <a href="https://zerobar-hybrid-ai-2026.web.app">
    <img src="./docs/media/live-map.png" alt="ZeroBar command map: blackout zone, relay route and a Cloud Gemini incident brief" width="100%" />
  </a>
</p>

When the towers go down, a phone can still think. ZeroBar runs Gemini Nano on the phone to strip personal data from an SOS and pack it into a beacon under 400 bytes. Beacons hop from phone to phone until one finds a signal, and then Cloud Gemini fuses them, settles conflicting reports, and sends each person an instruction of about 100 bytes.

Built for the **#BuildHybridAI 2026** hackathon on Firebase AI Logic hybrid inference.

## How it works

<p align="center">
  <img src="./docs/media/architecture-diagram.jpg" alt="Three stages: on-device privacy vault, edge triage, cloud fusion" width="100%" />
</p>

| Stage | Runs on | Inference mode | Result |
| :--- | :--- | :--- | :--- |
| **1. Privacy vault** | The phone | `ONLY_ON_DEVICE` | Names, SSNs, phone numbers, house numbers and medical IDs are removed in memory. The raw message never leaves the device. |
| **2. Triage** | The phone | `PREFER_ON_DEVICE`, pinned to `ONLY_ON_DEVICE` at zero bars | A structured beacon under 400 bytes, plus first-aid steps for the people on scene. |
| **3. Fusion** | Cloud Gemini | `ONLY_IN_CLOUD` | Beacons and hazard photos from many phones merged into ranked incidents, with contradictions resolved and a directive sent back to each sender. |

One `Schema` constrains both Gemini Nano and Cloud Gemini, so the phone and the cloud write the same beacon format. Every result is labelled from `response.inferenceSource`, so the interface always says which engine answered.

## Try it in two minutes

Open the [live app](https://zerobar-hybrid-ai-2026.web.app) on a laptop.

1. **Story Tour** plays the whole pipeline with captions.
2. **PII Vault** (left panel) shows every identifier struck through next to the beacon that was sent in its place.
3. **Recon Vision** attaches a thermal drone frame to a beacon and escalates it to Cloud Gemini, which reconciles two witnesses who disagree about which bridge approach is open.
4. **Blueprint, then Test Live DB Firewall** fires two writes at the production database. The one carrying raw text and an SSN is rejected, and the clean beacon is accepted.
5. **Field SOS** is the phone node. Tap emergency tiles, press Broadcast, and watch the report get scrubbed and packed. On a phone, the [live link](https://zerobar-hybrid-ai-2026.web.app/?mode=mobile&room=CASCADIA-01) opens here directly.
6. **Overview** has the surge model: drag to 50,000 people to see what on-device triage and relay batching do to cloud cost.

| PII Vault | Field SOS |
| :---: | :---: |
| <img src="./docs/media/pii-vault.png" alt="PII Vault: identifiers struck through beside the outgoing beacon" width="100%" /> | <img src="./docs/media/field-sos.png" alt="Field SOS: the phone node with peer radar and emergency tiles" width="100%" /> |

## Measured on the production build

| What | Result |
| :--- | :--- |
| First answer after pressing Broadcast | About 0.5 seconds, with no network |
| Cloud Gemini fusion of three beacons plus a drone image | 2.1 to 2.6 seconds |
| Beacon size on the wire | 244 to 277 bytes, against a 400 byte budget |
| Rescue directive sent back to each person | 73 to 109 bytes |
| Raw personal data reaching the cloud | 0 bytes, enforced on the device and again by the database |
| Attack write carrying raw text and an SSN | Rejected with `PERMISSION_DENIED` in about half a second |
| SOS from a phone to a laptop over WebRTC | In the laptop's queue in about 0.5 seconds, with the raw report left behind on the phone |

## What is in the repo

| Platform | Path | On-device model | Firebase stack |
| :--- | :--- | :--- | :--- |
| **Web** (command center and phone PWA) | [`src/`](./src/) | Chrome Gemini Nano | `firebase/ai`, App Check with reCAPTCHA Enterprise, Firestore offline cache |
| **iOS** | [`ios/ZeroBarField/`](./ios/ZeroBarField/) | Apple Foundation Models | `FirebaseAI`, App Attest, Firestore |
| **Android** | [`android/ZeroBarField/`](./android/ZeroBarField/) | AICore Gemini Nano | `firebase-ai-ondevice`, Play Integrity, Firestore |

All three write the same beacon to the same Firestore rooms, guarded by [`firestore.rules`](./firestore.rules). The iOS app compiles against the Firebase iOS SDK for arm64.

The files worth reading first:

- [`src/services/firebase.ts`](./src/services/firebase.ts): the three model configurations, the shared schemas and App Check.
- [`src/services/hybridEngine.ts`](./src/services/hybridEngine.ts): the pipeline. Privacy vault, triage, cloud fusion, the inference queue, deadlines and fallbacks.
- [`firestore.rules`](./firestore.rules): the database refuses raw text, SSN patterns and anything outside the beacon shape.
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
npm test                              # unit tests for the privacy scrubber, beacon budget and inference queue
node scripts/verify-submission.mjs    # 14 checks across TypeScript, Swift, Kotlin and the security rules
```

**Gemini Nano in Chrome.** Use desktop Chrome 138 or later, enable `#optimization-guide-on-device-model` and `#prompt-api-for-gemini-nano` in `chrome://flags`, and restart. Without it the app still runs: it answers from local rules and labels the result `Local rules`.

**App Check on localhost.** Add `?appcheck=debug` to the URL, then register the debug token Chrome prints in Firebase Console under App Check, Apps, Manage debug tokens.

**Native apps.** Setup steps are in [`ios/README.md`](./ios/README.md) and [`android/README.md`](./android/README.md).

## License

MIT. See [LICENSE](./LICENSE).
