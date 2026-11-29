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

**Emergency triage that keeps working when the cell network does not.**

When the towers go down, a phone can still think. ZeroBar uses the AI model already on the phone to turn a frightened message into a small, anonymous distress beacon. The beacon hops from phone to phone until one of them finds a signal, and then Cloud Gemini reads all the beacons together and sends short instructions back.

- **Live app:** https://zerobar-hybrid-ai-2026.web.app (press **Story Tour** for a 45-second walkthrough)
- **Phone view:** https://zerobar-hybrid-ai-2026.web.app/?mode=mobile&room=CASCADIA-01
- **Source, MIT licensed:** https://github.com/samadon1/zerobar

![ZeroBar command map with a blackout zone, relay route and a Cloud Gemini brief](https://raw.githubusercontent.com/samadon1/zerobar/main/docs/media/live-map.png)

---

## Inspiration

After Hurricane Helene, FCC outage reports showed whole counties where most cell sites were out of service. The Maui fires went the same way. In both cases the network failed in the hours when people most needed to call for help.

That breaks AI in two different ways. A cloud model cannot be reached with no signal, so it can do nothing for the person who is trapped. A model on the phone still works, but on its own it sees one phone. It cannot tell that fifteen people are reporting the same collapsed bridge, or that one witness says a road is blocked while another says it is clear.

So I stopped thinking of offline as a fallback. A disaster is a problem that needs both halves: the phone does what must stay private and must work with no signal, and the cloud does what needs the whole picture.

---

## What it does

ZeroBar runs every report through three stages, and each stage uses a different Firebase AI Logic inference mode.

| Stage | Runs on | Inference mode | What happens |
| :--- | :--- | :--- | :--- |
| **1. Privacy vault** | The phone | `ONLY_ON_DEVICE` | Names, SSNs, phone numbers, house numbers and medical IDs are removed before anything leaves the device. |
| **2. Triage** | The phone | `PREFER_ON_DEVICE`, pinned to `ONLY_ON_DEVICE` at zero bars | The cleaned report becomes a structured beacon under 400 bytes, with first-aid steps for the people on scene. |
| **3. Fusion** | Cloud Gemini | `ONLY_IN_CLOUD` | Beacons from many phones are merged, contradictions are resolved, and a short directive goes back to each sender. |

![The three stages: on-device privacy vault, edge triage, cloud fusion](https://raw.githubusercontent.com/samadon1/zerobar/main/docs/media/architecture-diagram.jpg)

### Try it in two minutes

1. **Story Tour.** One click plays the whole flow with captions.
2. **PII Vault.** Open the tab in the left panel to see each identifier struck through next to the beacon that was sent instead.
3. **Recon Vision.** Attaches a drone-style hazard image to a beacon and sends it to Cloud Gemini, which reconciles two witnesses who disagree about which bridge approach is open.
4. **Blueprint, then Test Live DB Firewall.** Fires two real writes at the production database. The one carrying raw text and an SSN is rejected, and the clean beacon is accepted.
5. **Field SOS.** The phone view. Tap a few emergency tiles, press Broadcast, and watch the report get scrubbed and packed.

![The PII Vault view with identifiers struck through beside the outgoing beacon](https://raw.githubusercontent.com/samadon1/zerobar/main/docs/media/pii-vault.png)

### What is real and what is simulated

I would rather say this plainly than have a judge wonder.

- **Real:** the on-device inference (Gemini Nano through Chrome's built-in model), the Cloud Gemini calls through Firebase AI Logic, App Check, the Firestore security rules, and the firewall test against the live database.
- **Simulated:** the earthquake scenario, the three citizens on the map, the relay vehicle and its route, and the drone image, which is a generated sample. The surge view under **Overview** is a calculator with its assumptions shown, not a measurement.
- **Labelled either way:** every result says which engine produced it. If Gemini Nano is not available in your browser, the app falls back to deterministic local rules and says `Local rules` instead of pretending a model ran.

---

## How I built it

**Hybrid inference.** The web app uses `firebase/ai` with three model configurations, one per stage. A single `Schema` constrains both Gemini Nano (`responseConstraint`) and Cloud Gemini (`responseSchema`), so the phone and the cloud speak the same beacon format. Each telemetry row is labelled from `response.inferenceSource`. See [`firebase.ts`](https://github.com/samadon1/zerobar/blob/main/src/services/firebase.ts) and [`hybridEngine.ts`](https://github.com/samadon1/zerobar/blob/main/src/services/hybridEngine.ts).

**Privacy in layers.** Gemini Nano reads the report and lists the identifiers it finds, including ones a pattern would miss, such as a name that was never introduced. Pattern rules then always run over the result, so an SSN never depends on a model noticing it. The raw message lives in a field that is never serialized, and [`firestore.rules`](https://github.com/samadon1/zerobar/blob/main/firestore.rules) rejects any write that contains raw text, an SSN pattern, or a payload outside the beacon shape. App Check with reCAPTCHA Enterprise guards the cloud calls.

**Answers first, models second.** Every report gets an instant answer from the local rules. Gemini Nano then refines it in the background and replaces the result in place, so nobody watches a spinner while a small model thinks.

**Mesh and offline.** Browsers in the same room connect over WebRTC data channels, with Firestore as the store-and-forward layer and its offline cache holding beacons until a connection returns. A service worker keeps the app shell available without a network.

**Three platforms.** The web app is the reference build and the one behind the live demo. The same repository holds an iOS app (SwiftUI with Apple Foundation Models) and an Android app (Jetpack Compose with AICore) that implement the same three stages.

**Stack:** React 19, TypeScript, MapLibre GL, Firebase AI Logic, App Check, Cloud Firestore, Firebase Hosting, WebRTC.

![The Field SOS phone view with radar and emergency tiles](https://raw.githubusercontent.com/samadon1/zerobar/main/docs/media/field-sos.png)

---

## Challenges I ran into

**Gemini Nano on a busy laptop.** My first build waited on the on-device model and often timed out. Measuring showed several separate causes, and each needed its own fix.

- Creating a model session took up to 25 seconds while the prompt itself took under 2, so the model now loads once at startup and stays in memory.
- A timeout that only stops waiting leaves the generation running inside Chrome, where it blocks every later call. Each call now carries an `AbortSignal` that cancels it for real.
- A person's SOS could queue behind background work, so user requests now go first.
- At 4 to 6 tokens per second under load, every extra output token costs time, so the on-device prompts ask for short minified JSON.

On my loaded laptop a full on-device refinement still takes about a minute per report, which is why the instant local answer matters. Cloud fusion comes back in 2 to 4 seconds.

**A blackout node must never call the cloud.** `PREFER_ON_DEVICE` falls back to the cloud when the local model is not ready. That is right for a phone with one bar and wrong for a phone that is meant to have none, so zero-bar nodes get the same task pinned to `ONLY_ON_DEVICE`.

**Telling the truth in the interface.** Early versions showed a green Verified badge even when the cloud call had failed. Now a badge appears only when the thing it claims happened, including the App Check status, which reflects a real token and not just a configured key.

**Keeping four codebases in agreement.** TypeScript, Swift, Kotlin and the security rules all have to agree on the beacon shape, so a [14-check script](https://github.com/samadon1/zerobar/blob/main/scripts/verify-submission.mjs) compares them, and the unit tests and build run in CI on every push.

---

## Accomplishments I'm proud of

- **Privacy you can check yourself.** You can see what was removed, read the beacon that was sent, and fire an attack at the live database to watch it bounce.
- **A loop that closes.** Cloud Gemini does more than summarize. It notices that two witnesses disagree, works out which route is open, and sends each person an instruction of about 100 bytes.
- **An interface that does not bluff.** Every label names the engine that produced the result, including the times a model was too slow and the rules stepped in.

---

## What I learned

- **Small on-device models are good at narrow jobs.** Gemini Nano is slow at open-ended writing but dependable at pulling a few fields out of a paragraph when a schema holds it in place.
- **Hybrid is mostly a design problem.** The hard decisions were about what must never leave the phone, what should never wait on a model, and what to show when a model does not answer.
- **Showing where a token ran builds trust.** `response.inferenceSource` made the architecture visible, and it also caught my own bugs.

---

## What's next

- **Real radios.** The beacon fits comfortably in a LoRa packet, so the next step is bridging to Meshtastic, Bluetooth and the native peer-to-peer APIs on iOS and Android.
- **More languages.** On-device speech and translation, so a report in any language becomes the same beacon.
- **Dispatch formats.** Export fused incidents in the Common Alerting Protocol that emergency operations centers already use.

---

## How it maps to the judging criteria

| Criterion | In ZeroBar |
| :--- | :--- |
| **Technological implementation** | All three inference modes, one shared schema across device and cloud, App Check, security rules proven by a live test, multimodal input, and tests in CI. |
| **Design** | A map-first command view, a phone view built for one-handed use under stress, and labels that say what really ran. |
| **Potential impact** | Built for the hours when networks are down, with personal data kept on the phone and beacons small enough for weak links. |
| **Quality of the idea** | Phone and cloud as two halves of one system, where neither would be enough alone. |
