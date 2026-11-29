# ZeroBar: Devpost Submission (#BuildHybridAI 2026)

> Everything below the horizontal rule is the Devpost story, pasted as is.

### Devpost Form Quick-Fill Fields
- **Project Name:** `ZeroBar`
- **Elevator Pitch (under 200 chars):** `Off-grid crisis mesh across Web, iOS & Android: on-device AI scrubs PII in RAM & compresses SOS calls into ~291B P2P beacons at 0 bars; Cloud Gemini fuses relays into ~84B rescue directives.`
- **Try It Out Links:**
  - `https://zerobar-hybrid-ai-2026.web.app` *(Live Spatial Command Center + 1-Click Story Tour)*
  - `https://zerobar-hybrid-ai-2026.web.app/?mode=mobile&room=CASCADIA-01` *(Zero-Bar Mobile Field SOS)*
  - `https://github.com/samadon1/zerobar` *(Public MIT Monorepo: Web + iOS SwiftUI + Android AICore)*
- **Built With Tags:** `firebase` `firebase-ai-logic` `gemini` `gemini-nano` `apple-foundation-models` `android-aicore` `firebase-app-check` `recaptcha-enterprise` `cloud-firestore` `firebase-hosting` `react` `typescript` `swiftui` `kotlin` `jetpack-compose` `maplibre-gl` `webrtc` `pwa`

---

# ZeroBar

**Hybrid AI emergency triage that keeps working at zero bars, on Web, iOS and Android.**

When the towers go down, a phone can still think. ZeroBar runs Gemini Nano on the phone to strip personal data from an SOS and pack it into a beacon under 400 bytes. Beacons hop from phone to phone until one finds a signal, and then Cloud Gemini fuses them, settles conflicting reports, and sends each person an instruction of about 100 bytes.

- **Live production app:** https://zerobar-hybrid-ai-2026.web.app (press **Story Tour** for a 45-second walkthrough)
- **Phone node:** https://zerobar-hybrid-ai-2026.web.app/?mode=mobile&room=CASCADIA-01
- **Source, MIT licensed:** https://github.com/samadon1/zerobar

![ZeroBar command map: blackout zone, relay route and a Cloud Gemini incident brief](https://raw.githubusercontent.com/samadon1/zerobar/main/docs/media/live-map.png)

---

## At a glance

| Judging criterion | What ZeroBar ships | Where to check it |
| :--- | :--- | :--- |
| **Technological implementation** | All three Firebase AI Logic inference modes in one pipeline, one schema shared by Gemini Nano and Cloud Gemini, multimodal fusion, App Check, and security rules proven by a live attack test | [`firebase.ts`](https://github.com/samadon1/zerobar/blob/main/src/services/firebase.ts), [`hybridEngine.ts`](https://github.com/samadon1/zerobar/blob/main/src/services/hybridEngine.ts), [`firestore.rules`](https://github.com/samadon1/zerobar/blob/main/firestore.rules) |
| **Design** | A map-first command center, a phone node built for one-handed use under stress, and telemetry that names the engine behind every answer | [Live app](https://zerobar-hybrid-ai-2026.web.app) |
| **Potential impact** | Triage and first aid with no network, zero raw personal data in the cloud, and messages small enough for the weakest radio link | Measured numbers below |
| **Quality of the idea** | Phone and cloud as two halves of one rescue system, where neither could do the job alone | Architecture below |

---

## The problem

After Hurricane Helene, FCC outage reports showed whole counties where most cell sites were out of service. The Maui fires went the same way. The network fails in the same hours that people most need to call for help.

That breaks today's AI in two ways. A cloud model cannot be reached with no signal, so it does nothing for the person who is trapped. A model on the phone still runs, but alone it sees one phone. It cannot tell that fifteen people are reporting the same collapsed bridge, or that one witness says a road is blocked while another says it is clear.

Disaster response needs both halves at once. The phone handles what must stay private and must work with no signal. The cloud handles what needs the whole picture.

---

## How it works

![Three stages: on-device privacy vault, edge triage, cloud fusion](https://raw.githubusercontent.com/samadon1/zerobar/main/docs/media/architecture-diagram.jpg)

| Stage | Runs on | Inference mode | Result |
| :--- | :--- | :--- | :--- |
| **1. Privacy vault** | The phone | `ONLY_ON_DEVICE` | Names, SSNs, phone numbers, house numbers and medical IDs are removed in memory. The raw message never leaves the device. |
| **2. Triage** | The phone | `PREFER_ON_DEVICE`, pinned to `ONLY_ON_DEVICE` at zero bars | A structured beacon under 400 bytes, plus first-aid steps for the people on scene. |
| **3. Fusion** | Cloud Gemini | `ONLY_IN_CLOUD` | Beacons and hazard photos from many phones merged into ranked incidents, with contradictions resolved and a directive sent back to each sender. |

The three stages are three model configurations, shown here condensed from [`firebase.ts`](https://github.com/samadon1/zerobar/blob/main/src/services/firebase.ts):

```ts
// 1. Hard privacy boundary: never leaves the device
const privacyVaultModel = getGenerativeModel(ai, {
  mode: InferenceMode.ONLY_ON_DEVICE,
  onDeviceParams: { promptOptions: { responseConstraint: VAULT_SCHEMA } },
});

// 2. Triage on-device, with a cloud fallback only for phones that have signal
const edgeTriageModel = getGenerativeModel(ai, {
  mode: InferenceMode.PREFER_ON_DEVICE,
  inCloudParams: { model: CLOUD_MODEL_NAME, generationConfig: { responseSchema: TRIAGE_SCHEMA } },
  onDeviceParams: { promptOptions: { responseConstraint: TRIAGE_SCHEMA } },
});

// 3. Swarm fusion across every beacon and photo
const cloudCommanderModel = getGenerativeModel(ai, {
  mode: InferenceMode.ONLY_IN_CLOUD,
  inCloudParams: { model: CLOUD_MODEL_NAME, generationConfig: { responseSchema: BRIEF_SCHEMA } },
});
```

One `Schema` constrains both Gemini Nano and Cloud Gemini, so the phone and the cloud write the same beacon format, and every result is labelled from `response.inferenceSource`.

---

## Measured on the production build

| What | Result |
| :--- | :--- |
| First answer after pressing Broadcast | About 0.5 seconds, with no network |
| Cloud Gemini fusion of three beacons plus a drone image | 2.1 to 2.6 seconds |
| Beacon size on the wire | 244 to 277 bytes, against a 400 byte budget |
| Rescue directive sent back to each person | 73 to 109 bytes |
| Raw personal data reaching the cloud | 0 bytes, enforced on the device and again by the database |
| Attack write carrying raw text and an SSN | Rejected with `PERMISSION_DENIED` in about half a second |
| Codebase | 10,300 lines of TypeScript, 2,400 of Kotlin, 1,500 of Swift |
| Automated checks | 12 unit tests and a 14-check verifier, with tests and build in CI on every push |

---

## Verify it yourself in two minutes

1. **Story Tour.** One click plays the whole pipeline with captions.
2. **PII Vault.** Open the tab in the left panel. Every identifier is struck through next to the beacon that was sent in its place.
3. **Recon Vision.** Attaches a thermal drone frame to a beacon and escalates it to Cloud Gemini as an `InlineDataPart`. Gemini reconciles two witnesses who disagree about which bridge approach is open and reroutes responders.
4. **Blueprint, then Test Live DB Firewall.** Fires two writes at the production Firestore database. The one carrying raw text and an SSN is rejected, and the clean beacon is accepted.
5. **Field SOS.** The phone node. Tap emergency tiles, press Broadcast, and watch the report get scrubbed, packed and queued for the next relay.
6. **Overview.** Drag the surge slider to 50,000 people to see the cost model: on-device turns cost nothing, and relay batching cuts cloud calls by 99 percent.

![PII Vault: identifiers struck through beside the outgoing beacon](https://raw.githubusercontent.com/samadon1/zerobar/main/docs/media/pii-vault.png)

---

## How I built it

**Privacy in layers.** Gemini Nano reads the report and lists the identifiers it finds, including ones a pattern would miss, such as a name that was never introduced. Pattern rules then always run over the result, so an SSN never depends on a model noticing it. The raw message lives in a field that is never serialized. On top of that, [`firestore.rules`](https://github.com/samadon1/zerobar/blob/main/firestore.rules) rejects any write that contains raw text, an SSN pattern, or a payload outside the beacon shape, so a modified client still cannot leak. App Check with reCAPTCHA Enterprise guards every cloud call.

**Answers first, models second.** Every report gets an answer from deterministic local rules in about half a second. Gemini Nano then refines it in the background and replaces the result in place under the same beacon ID. Nobody in an emergency watches a spinner.

**An on-device engine that behaves.** The model loads once at startup and stays in memory. Calls run one at a time, a person's request preempts background work, every call carries an `AbortSignal` so a deadline cancels the generation for real, and a circuit breaker drops to local rules if the model stalls.

**Mesh and offline.** Devices in the same room connect over WebRTC data channels ([`webrtcMesh.ts`](https://github.com/samadon1/zerobar/blob/main/src/services/webrtcMesh.ts)), with Firestore as the store-and-forward layer and its offline cache holding beacons until a connection returns. A service worker keeps the app shell available with no network.

**Three platforms, one beacon.** The web app is the reference build. The same repository holds an [iOS app](https://github.com/samadon1/zerobar/blob/main/ios/ZeroBarField/Services/HybridAIEngine.swift) in SwiftUI with Apple Foundation Models and App Attest, and an [Android app](https://github.com/samadon1/zerobar/blob/main/android/ZeroBarField/app/src/main/java/app/zerobar/field/services/HybridAIEngine.kt) in Jetpack Compose with AICore Gemini Nano and Play Integrity. All three produce the same beacon and write to the same Firestore rooms.

**Stack:** React 19, TypeScript, MapLibre GL, Firebase AI Logic, App Check, Cloud Firestore, Firebase Hosting, WebRTC, SwiftUI, Kotlin.

![Field SOS: the phone node with peer radar and emergency tiles](https://raw.githubusercontent.com/samadon1/zerobar/main/docs/media/field-sos.png)

---

## Challenges I solved

**Making Gemini Nano dependable.** My first build waited on the on-device model and often timed out. Profiling showed four separate causes, and each needed its own fix.

- Creating a model session took up to 25 seconds while the prompt itself took under 2, so the model now loads once and stays resident.
- A timeout that only stops waiting leaves the generation running inside Chrome, where it blocks every later call. Each call now carries an `AbortSignal`.
- A person's SOS could queue behind background work, so user requests now preempt it.
- At 4 to 6 tokens per second under load, every output token costs time, so on-device prompts ask for short minified JSON.

**A blackout node must never call the cloud.** `PREFER_ON_DEVICE` falls back to the cloud when the local model is not ready. That is right for a phone with one bar and wrong for a phone with none, so zero-bar nodes get the same task pinned to `ONLY_ON_DEVICE`.

**Telemetry that cannot bluff.** A badge appears only when the thing it claims happened. Recon is marked verified only when Cloud Gemini read the frame, and App Check is marked live only when the browser holds a real token.

**Four codebases, one contract.** TypeScript, Swift, Kotlin and the security rules all have to agree on the beacon shape. A [14-check verifier](https://github.com/samadon1/zerobar/blob/main/scripts/verify-submission.mjs) compares them, and the unit tests and build run in CI on every push.

---

## What I'm proud of

- **Privacy you can attack.** Anyone can fire a malicious write at the production database from the app and watch the rules reject it.
- **A loop that closes.** Cloud Gemini does more than summarize. It notices that two witnesses disagree, works out which route is open, and sends each person an instruction small enough for a failing link.
- **Hybrid inference used for what each side is best at.** Private and offline work stays on the phone. Work that needs every report at once goes to the cloud.

---

## What I learned

- **Small on-device models shine at narrow jobs.** Gemini Nano is dependable at pulling a few fields out of a paragraph when a schema holds it in place.
- **Hybrid is a design problem as much as a model problem.** The hard decisions were what must never leave the phone, what should never wait on a model, and what to show when a model does not answer.
- **Showing where a token ran builds trust.** `response.inferenceSource` makes the architecture visible to the person using it.

---

## What's next

- **Real radios.** The beacon fits in a LoRa packet, so the next step is bridging to Meshtastic, Bluetooth and the native peer-to-peer APIs on iOS and Android.
- **More languages.** On-device speech and translation, so a report in any language becomes the same beacon.
- **Dispatch formats.** Export fused incidents in the Common Alerting Protocol that emergency operations centers already use.
