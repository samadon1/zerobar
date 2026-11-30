import SwiftUI
import Speech
import AVFoundation

// MARK: - Lightweight Native Voice Dictation Helper

@MainActor
private final class VoiceSOSController: ObservableObject {
    @Published var isRecording: Bool = false
    @Published var statusNote: String?

    private let audioEngine = AVAudioEngine()
    private var recognitionRequest: SFSpeechAudioBufferRecognitionRequest?
    private var recognitionTask: SFSpeechRecognitionTask?
    private let speechRecognizer = SFSpeechRecognizer(locale: Locale(identifier: "en-US"))

    func toggleRecording(onTranscript: @escaping (String) -> Void) {
        if isRecording {
            stop()
            return
        }

        SFSpeechRecognizer.requestAuthorization { [weak self] authStatus in
            Task { @MainActor in
                guard let self else { return }
                guard authStatus == .authorized else {
                    self.statusNote = "Allow speech recognition to use voice"
                    return
                }
                self.start(onTranscript: onTranscript)
            }
        }
    }

    private func start(onTranscript: @escaping (String) -> Void) {
        stop()

        guard let recognizer = speechRecognizer, recognizer.isAvailable else {
            statusNote = "Voice is not available on this device"
            return
        }

        let request = SFSpeechAudioBufferRecognitionRequest()
        request.shouldReportPartialResults = true
        if recognizer.supportsOnDeviceRecognition {
            request.requiresOnDeviceRecognition = true
        }
        recognitionRequest = request

        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.record, mode: .measurement, options: .duckOthers)
            try session.setActive(true, options: .notifyOthersOnDeactivation)

            let inputNode = audioEngine.inputNode
            let format = inputNode.outputFormat(forBus: 0)
            inputNode.removeTap(onBus: 0)
            inputNode.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
                request.append(buffer)
            }

            audioEngine.prepare()
            try audioEngine.start()
            isRecording = true
            statusNote = recognizer.supportsOnDeviceRecognition
                ? "Listening on this device"
                : "Listening"

            recognitionTask = recognizer.recognitionTask(with: request) { [weak self] result, error in
                Task { @MainActor in
                    if let result {
                        onTranscript(result.bestTranscription.formattedString)
                    }
                    if error != nil || (result?.isFinal ?? false) {
                        self?.stop()
                    }
                }
            }
        } catch {
            statusNote = "Mic unavailable: \(error.localizedDescription)"
            stop()
        }
    }

    func stop() {
        audioEngine.stop()
        audioEngine.inputNode.removeTap(onBus: 0)
        recognitionRequest?.endAudio()
        recognitionTask?.cancel()
        recognitionRequest = nil
        recognitionTask = nil
        isRecording = false
    }
}

// MARK: - Palette

private enum Ink {
    static let page = Color(red: 0.953, green: 0.961, blue: 0.969)      // #F3F5F7
    static let card = Color.white
    static let text = Color(red: 0.067, green: 0.094, blue: 0.153)      // #111827
    static let muted = Color(red: 0.42, green: 0.45, blue: 0.50)        // #6B7280
    static let line = Color.black.opacity(0.07)
    static let red = Color(red: 0.851, green: 0.220, blue: 0.227)       // #D9383A
    static let green = Color(red: 0.020, green: 0.588, blue: 0.412)     // #059669
    static let blue = Color(red: 0.145, green: 0.388, blue: 0.922)      // #2563EB
    static let amber = Color(red: 0.851, green: 0.467, blue: 0.024)     // #D97706
}

// MARK: - FieldNodeView

public struct FieldNodeView: View {
    @ObservedObject private var engine: HybridAIEngine
    @StateObject private var voice = VoiceSOSController()

    @State private var sosText: String = FieldCrisisPreset.samples[0].rawText
    @State private var editingRoom: Bool = false
    @State private var roomDraft: String = "CASCADIA-01"

    public init(engine: HybridAIEngine) {
        self.engine = engine
    }

    public var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                header
                connectionCard

                // The latest result sits above the composer so it is the first thing seen after sending.
                if let latest = engine.beacons.first {
                    beaconCard(latest)
                    if !latest.localSurvivalSteps.isEmpty {
                        firstAidCard(latest)
                    }
                }

                composerCard
                commandCard
                footer
            }
            .padding(.horizontal, 18)
            .padding(.top, 8)
            .padding(.bottom, 28)
        }
        .background(Ink.page.ignoresSafeArea())
        .alert("Room", isPresented: $editingRoom) {
            TextField("CASCADIA-01", text: $roomDraft)
            Button("Join") {
                let clean = roomDraft.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
                if !clean.isEmpty {
                    engine.listenForCloudDirectives(roomId: clean)
                }
            }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("Use the same room as the command center to share beacons and directives.")
        }
    }

    // MARK: Header

    private var header: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .center) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("ZeroBar")
                        .font(.system(size: 30, weight: .bold))
                        .foregroundStyle(Ink.text)
                    Text(engine.sectorLabel)
                        .font(.subheadline)
                        .foregroundStyle(Ink.muted)
                }
                Spacer()
                enginePill
            }
            Text(engine.statusBanner)
                .font(.footnote)
                .foregroundStyle(Ink.muted)
        }
        .padding(.top, 6)
    }

    private var enginePill: some View {
        let (label, color): (String, Color) = {
            switch engine.lastInferenceSource {
            case .onDevice: return ("On device", Ink.green)
            case .inCloud: return ("Cloud Gemini", Ink.blue)
            case .localRules: return ("Local rules", Ink.amber)
            }
        }()
        return HStack(spacing: 6) {
            Circle().fill(color).frame(width: 7, height: 7)
            Text(label)
                .font(.footnote.weight(.semibold))
                .foregroundStyle(color)
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 7)
        .background(color.opacity(0.10), in: Capsule())
    }

    // MARK: Connection

    private var connectionCard: some View {
        let offline = engine.isOfflineZeroBarMode
        return card {
            HStack(spacing: 14) {
                Image(systemName: offline ? "wifi.slash" : "wifi")
                    .font(.system(size: 20, weight: .semibold))
                    .foregroundStyle(offline ? Ink.red : Ink.green)
                    .frame(width: 44, height: 44)
                    .background((offline ? Ink.red : Ink.green).opacity(0.10), in: Circle())

                VStack(alignment: .leading, spacing: 2) {
                    Text(offline ? "No signal" : "Signal found")
                        .font(.headline)
                        .foregroundStyle(Ink.text)
                    Text(offline
                         ? "Everything runs on this phone. Beacons wait for a relay."
                         : "On-device first, Cloud Gemini if this phone has no model.")
                        .font(.footnote)
                        .foregroundStyle(Ink.muted)
                        .fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 4)
                Toggle("Zero-bar mode", isOn: $engine.isOfflineZeroBarMode)
                    .labelsHidden()
                    .tint(Ink.red)
            }
        }
    }

    // MARK: Composer

    private var composerCard: some View {
        card {
            VStack(alignment: .leading, spacing: 12) {
                Text("What is happening?")
                    .font(.headline)
                    .foregroundStyle(Ink.text)

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(FieldCrisisPreset.samples) { preset in
                            Button {
                                sosText = preset.rawText
                            } label: {
                                Text(preset.label)
                                    .font(.footnote.weight(.medium))
                                    .foregroundStyle(Ink.text)
                                    .padding(.horizontal, 12)
                                    .padding(.vertical, 7)
                                    .background(Ink.page, in: Capsule())
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }

                TextEditor(text: $sosText)
                    .font(.body)
                    .foregroundStyle(Ink.text)
                    .scrollContentBackground(.hidden)
                    .frame(minHeight: 128)
                    .padding(10)
                    .background(Ink.page, in: RoundedRectangle(cornerRadius: 14))

                if let note = voice.statusNote {
                    Text(note)
                        .font(.caption)
                        .foregroundStyle(Ink.muted)
                }

                HStack(spacing: 10) {
                    Button {
                        voice.toggleRecording { transcript in
                            sosText = transcript
                        }
                    } label: {
                        Image(systemName: voice.isRecording ? "stop.fill" : "mic.fill")
                            .font(.system(size: 17, weight: .semibold))
                            .foregroundStyle(voice.isRecording ? Ink.red : Ink.text)
                            .frame(width: 52, height: 52)
                            .background(Ink.page, in: RoundedRectangle(cornerRadius: 16))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(voice.isRecording ? "Stop recording" : "Speak your report")

                    Button {
                        Task { await engine.submitDistress(rawInput: sosText) }
                    } label: {
                        HStack(spacing: 8) {
                            if engine.isProcessing {
                                ProgressView().tint(.white)
                                Text("Scrubbing on this phone")
                            } else {
                                Image(systemName: "paperplane.fill")
                                Text("Send SOS")
                            }
                        }
                        .font(.headline)
                        .foregroundStyle(.white)
                        .frame(maxWidth: .infinity)
                        .frame(height: 52)
                        .background(Ink.red.opacity(engine.isProcessing ? 0.6 : 1), in: RoundedRectangle(cornerRadius: 16))
                    }
                    .buttonStyle(.plain)
                    .disabled(engine.isProcessing || sosText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
        }
    }

    // MARK: Beacon

    private func friendlyType(_ raw: String) -> String {
        switch raw {
        case "PERSON_NAME": return "Name"
        case "SSN": return "SSN"
        case "PHONE": return "Phone"
        case "EXACT_ADDRESS": return "Address"
        case "MEDICAL_ID": return "Medical ID"
        case "EMAIL": return "Email"
        default: return raw.capitalized
        }
    }

    private func beaconCard(_ beacon: TriageBeacon) -> some View {
        card {
            VStack(alignment: .leading, spacing: 14) {
                HStack(alignment: .firstTextBaseline) {
                    Text("What left this phone")
                        .font(.headline)
                        .foregroundStyle(Ink.text)
                    Spacer()
                    Text("\(beacon.beaconBytes) bytes")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(Ink.green)
                        .monospacedDigit()
                }

                VStack(alignment: .leading, spacing: 8) {
                    HStack(spacing: 8) {
                        Text(beacon.payload.sev.rawValue.capitalized)
                            .font(.caption.weight(.bold))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 9)
                            .padding(.vertical, 4)
                            .background(Ink.red, in: Capsule())
                        Text("\(beacon.payload.cat.rawValue.replacingOccurrences(of: "_", with: " ").capitalized) · \(beacon.payload.ppl) \(beacon.payload.ppl == 1 ? "person" : "people")")
                            .font(.subheadline.weight(.medium))
                            .foregroundStyle(Ink.text)
                        Spacer()
                    }
                    Text(beacon.payload.sum)
                        .font(.body)
                        .foregroundStyle(Ink.text)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .padding(14)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Ink.page, in: RoundedRectangle(cornerRadius: 14))

                if !beacon.piiRedactedTypes.isEmpty {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Removed on this phone")
                            .font(.footnote.weight(.semibold))
                            .foregroundStyle(Ink.muted)
                        FlowChips(items: beacon.piiRedactedTypes.map(friendlyType))
                    }
                }

                Divider().overlay(Ink.line)

                HStack(spacing: 8) {
                    Image(systemName: beacon.syncedToCloud ? "checkmark.circle.fill" : "clock.fill")
                        .foregroundStyle(beacon.syncedToCloud ? Ink.green : Ink.amber)
                    Text(beacon.syncedToCloud ? "Delivered to the command room" : "Queued until a relay or signal")
                        .font(.footnote.weight(.medium))
                        .foregroundStyle(Ink.text)
                    Spacer()
                    Text("was \(beacon.rawBytes) bytes")
                        .font(.footnote)
                        .foregroundStyle(Ink.muted)
                        .monospacedDigit()
                }
            }
        }
    }

    // MARK: First aid

    private func firstAidCard(_ beacon: TriageBeacon) -> some View {
        card {
            VStack(alignment: .leading, spacing: 12) {
                Text("Do this now")
                    .font(.headline)
                    .foregroundStyle(Ink.text)
                ForEach(Array(beacon.localSurvivalSteps.enumerated()), id: \.offset) { index, step in
                    HStack(alignment: .top, spacing: 12) {
                        Text("\(index + 1)")
                            .font(.footnote.weight(.bold))
                            .foregroundStyle(Ink.red)
                            .frame(width: 26, height: 26)
                            .background(Ink.red.opacity(0.10), in: Circle())
                        Text(step)
                            .font(.body)
                            .foregroundStyle(Ink.text)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
            }
        }
    }

    // MARK: Command

    private var commandCard: some View {
        card {
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    Text("From command")
                        .font(.headline)
                        .foregroundStyle(Ink.text)
                    Spacer()
                    if !engine.directives.isEmpty {
                        Text("\(engine.directives.count)")
                            .font(.footnote.weight(.semibold))
                            .foregroundStyle(Ink.blue)
                            .padding(.horizontal, 9)
                            .padding(.vertical, 3)
                            .background(Ink.blue.opacity(0.10), in: Capsule())
                    }
                }

                if let summary = engine.latestBriefSummary {
                    Text(summary)
                        .font(.subheadline)
                        .foregroundStyle(Ink.muted)
                        .fixedSize(horizontal: false, vertical: true)
                }

                if engine.directives.isEmpty {
                    Text("Instructions from responders appear here once a relay reaches signal.")
                        .font(.subheadline)
                        .foregroundStyle(Ink.muted)
                } else {
                    ForEach(engine.directives.prefix(3)) { directive in
                        VStack(alignment: .leading, spacing: 4) {
                            HStack {
                                Text(directive.targetCallsign.replacingOccurrences(of: "CITIZEN-", with: "").capitalized)
                                    .font(.footnote.weight(.semibold))
                                    .foregroundStyle(Ink.blue)
                                Spacer()
                                Text("\(directive.bytes) bytes")
                                    .font(.caption)
                                    .foregroundStyle(Ink.muted)
                                    .monospacedDigit()
                            }
                            Text(directive.message)
                                .font(.subheadline)
                                .foregroundStyle(Ink.text)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        .padding(12)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Ink.page, in: RoundedRectangle(cornerRadius: 12))
                    }
                }
            }
        }
    }

    // MARK: Footer

    private var footer: some View {
        HStack(spacing: 10) {
            Button {
                roomDraft = engine.roomId
                editingRoom = true
            } label: {
                Label("Room \(engine.roomId)", systemImage: "link")
                    .font(.footnote.weight(.medium))
                    .foregroundStyle(Ink.muted)
            }
            .buttonStyle(.plain)
            Spacer()
            Label(engine.appCheckActive ? "App Check on" : "App Check off", systemImage: "checkmark.shield")
                .font(.footnote)
                .foregroundStyle(Ink.muted)
        }
        .padding(.horizontal, 4)
        .padding(.top, 2)
    }

    // MARK: Card container

    private func card<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
        content()
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Ink.card, in: RoundedRectangle(cornerRadius: 22))
            .shadow(color: Color.black.opacity(0.05), radius: 12, x: 0, y: 4)
    }
}

/// A simple wrapping row of small chips.
private struct FlowChips: View {
    let items: [String]

    var body: some View {
        let columns = [GridItem(.adaptive(minimum: 84), spacing: 8, alignment: .leading)]
        LazyVGrid(columns: columns, alignment: .leading, spacing: 8) {
            ForEach(items, id: \.self) { item in
                HStack(spacing: 5) {
                    Image(systemName: "checkmark")
                        .font(.system(size: 10, weight: .bold))
                    Text(item)
                        .font(.footnote.weight(.medium))
                        .lineLimit(1)
                }
                .foregroundStyle(Ink.green)
                .padding(.horizontal, 10)
                .padding(.vertical, 6)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Ink.green.opacity(0.10), in: Capsule())
            }
        }
    }
}
