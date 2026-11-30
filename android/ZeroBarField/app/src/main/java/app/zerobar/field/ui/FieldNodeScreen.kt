package app.zerobar.field.ui

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material.icons.filled.Wifi
import androidx.compose.material.icons.filled.WifiOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import app.zerobar.field.models.FieldCrisisPreset
import app.zerobar.field.models.InferenceSource
import app.zerobar.field.models.TriageBeacon
import app.zerobar.field.services.FieldNodeUiState
import app.zerobar.field.services.HybridAIEngine
import java.util.Locale

private val Page = Color(0xFFF3F5F7)
private val InkText = Color(0xFF111827)
private val InkMuted = Color(0xFF6B7280)
private val SignalRed = Color(0xFFD9383A)
private val SafeGreen = Color(0xFF059669)
private val CloudBlue = Color(0xFF2563EB)
private val WaitAmber = Color(0xFFD97706)

@Composable
fun FieldNodeScreen(engine: HybridAIEngine) {
    val state by engine.uiState.collectAsState()
    val context = LocalContext.current

    var sosText by rememberSaveable { mutableStateOf(FieldCrisisPreset.samples.first().rawText) }
    var showRoomDialog by rememberSaveable { mutableStateOf(false) }
    var roomDraft by rememberSaveable { mutableStateOf(state.roomId) }

    // Android SpeechRecognizer state for offline-capable Voice SOS
    var isListeningVoice by remember { mutableStateOf(false) }
    var voiceStatusNote by remember { mutableStateOf<String?>(null) }

    val speechRecognizer = remember(context) {
        if (SpeechRecognizer.isRecognitionAvailable(context)) {
            SpeechRecognizer.createSpeechRecognizer(context)
        } else {
            null
        }
    }

    DisposableEffect(speechRecognizer) {
        val listener = object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) {
                isListeningVoice = true
                voiceStatusNote = "Listening"
            }

            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}

            override fun onEndOfSpeech() {
                isListeningVoice = false
            }

            override fun onError(error: Int) {
                isListeningVoice = false
                voiceStatusNote = "Voice stopped. Tap the microphone to try again."
            }

            override fun onResults(results: Bundle?) {
                isListeningVoice = false
                val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                val transcript = matches?.firstOrNull()
                if (!transcript.isNullOrBlank()) {
                    sosText = transcript
                    voiceStatusNote = "Transcribed on this phone"
                }
            }

            override fun onPartialResults(partialResults: Bundle?) {
                val partial = partialResults
                    ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    ?.firstOrNull()
                if (!partial.isNullOrBlank()) {
                    sosText = partial
                }
            }

            override fun onEvent(eventType: Int, params: Bundle?) {}
        }

        speechRecognizer?.setRecognitionListener(listener)
        onDispose {
            speechRecognizer?.destroy()
        }
    }

    fun startSpeechCapture() {
        if (speechRecognizer == null) {
            voiceStatusNote = "Voice is not available on this device"
            return
        }
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(
                RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
            )
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault())
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
        }
        speechRecognizer.startListening(intent)
    }

    val micPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            startSpeechCapture()
        } else {
            voiceStatusNote = "Allow the microphone to use voice"
        }
    }

    fun toggleVoiceSos() {
        if (isListeningVoice) {
            speechRecognizer?.stopListening()
            isListeningVoice = false
            voiceStatusNote = "Voice paused"
            return
        }
        val hasMicPerm = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED

        if (hasMicPerm) {
            startSpeechCapture()
        } else {
            micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Page)
            .statusBarsPadding()
            .navigationBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 18.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Header(state)
        ConnectionCard(
            offline = state.isOfflineZeroBarMode,
            onToggle = { engine.setOfflineZeroBarMode(it) }
        )
        // The latest result sits above the composer so it is the first thing seen after sending.
        state.beacons.firstOrNull()?.let { latest ->
            BeaconCard(latest)
            if (latest.localSurvivalSteps.isNotEmpty()) {
                FirstAidCard(latest.localSurvivalSteps)
            }
        }

        ComposerCard(
            text = sosText,
            onTextChange = { sosText = it },
            onPreset = { preset ->
                sosText = preset.rawText
                engine.setCategoryOverride(preset.defaultCategory)
            },
            isProcessing = state.isProcessing,
            isListening = isListeningVoice,
            voiceNote = voiceStatusNote,
            onVoice = { toggleVoiceSos() },
            onSend = { engine.submitDistress(sosText) }
        )
        CommandCard(state)
        Footer(
            state = state,
            onRoom = {
                roomDraft = state.roomId
                showRoomDialog = true
            }
        )
    }

    if (showRoomDialog) {
        AlertDialog(
            onDismissRequest = { showRoomDialog = false },
            containerColor = Color.White,
            title = { Text("Room", fontWeight = FontWeight.SemiBold, color = InkText) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        "Use the same room as the command center to share beacons and directives.",
                        fontSize = 14.sp,
                        color = InkMuted
                    )
                    OutlinedTextField(
                        value = roomDraft,
                        onValueChange = { roomDraft = it },
                        singleLine = true
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        engine.listenForCloudDirectives(roomDraft)
                        showRoomDialog = false
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = InkText)
                ) { Text("Join") }
            },
            dismissButton = {
                TextButton(onClick = { showRoomDialog = false }) {
                    Text("Cancel", color = InkMuted)
                }
            }
        )
    }
}

@Composable
private fun Panel(content: @Composable ColumnScope.() -> Unit) {
    Surface(
        color = Color.White,
        shape = RoundedCornerShape(22.dp),
        shadowElevation = 1.dp,
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            content = content
        )
    }
}

@Composable
private fun PanelTitle(text: String) {
    Text(text, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, color = InkText)
}

@Composable
private fun Header(state: FieldNodeUiState) {
    Column(
        modifier = Modifier.padding(top = 6.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(modifier = Modifier.weight(1f)) {
                Text("ZeroBar", fontSize = 30.sp, fontWeight = FontWeight.Bold, color = InkText)
                Text(state.sectorLabel, fontSize = 14.sp, color = InkMuted)
            }
            EnginePill(state.lastInferenceSource)
        }
        Text(state.statusBanner, fontSize = 13.sp, color = InkMuted)
    }
}

@Composable
private fun EnginePill(source: InferenceSource) {
    val (label, color) = when (source) {
        InferenceSource.ON_DEVICE -> "On device" to SafeGreen
        InferenceSource.IN_CLOUD -> "Cloud Gemini" to CloudBlue
        InferenceSource.LOCAL_RULES -> "Local rules" to WaitAmber
    }
    Row(
        modifier = Modifier
            .background(color.copy(alpha = 0.10f), CircleShape)
            .padding(horizontal = 12.dp, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Box(Modifier.size(7.dp).background(color, CircleShape))
        Text(label, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = color)
    }
}

@Composable
private fun ConnectionCard(offline: Boolean, onToggle: (Boolean) -> Unit) {
    val tone = if (offline) SignalRed else SafeGreen
    Panel {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Box(
                modifier = Modifier.size(44.dp).background(tone.copy(alpha = 0.10f), CircleShape),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = if (offline) Icons.Filled.WifiOff else Icons.Filled.Wifi,
                    contentDescription = null,
                    tint = tone,
                    modifier = Modifier.size(22.dp)
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    if (offline) "No signal" else "Signal found",
                    fontSize = 17.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = InkText
                )
                Text(
                    if (offline) "Everything runs on this phone. Beacons wait for a relay."
                    else "On-device first, Cloud Gemini if this phone has no model.",
                    fontSize = 13.sp,
                    lineHeight = 18.sp,
                    color = InkMuted
                )
            }
            Switch(
                checked = offline,
                onCheckedChange = onToggle,
                colors = SwitchDefaults.colors(
                    checkedThumbColor = Color.White,
                    checkedTrackColor = SignalRed,
                    uncheckedThumbColor = Color.White,
                    uncheckedTrackColor = Color(0xFFD1D5DB),
                    uncheckedBorderColor = Color.Transparent
                )
            )
        }
    }
}

@Composable
private fun ComposerCard(
    text: String,
    onTextChange: (String) -> Unit,
    onPreset: (FieldCrisisPreset) -> Unit,
    isProcessing: Boolean,
    isListening: Boolean,
    voiceNote: String?,
    onVoice: () -> Unit,
    onSend: () -> Unit
) {
    Panel {
        PanelTitle("What is happening?")
        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(FieldCrisisPreset.samples, key = { it.id }) { preset ->
                Text(
                    preset.label,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Medium,
                    color = InkText,
                    modifier = Modifier
                        .clip(CircleShape)
                        .background(Page)
                        .clickable { onPreset(preset) }
                        .padding(horizontal = 12.dp, vertical = 7.dp)
                )
            }
        }
        BasicTextField(
            value = text,
            onValueChange = onTextChange,
            textStyle = TextStyle(fontSize = 16.sp, lineHeight = 23.sp, color = InkText),
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 128.dp)
                .background(Page, RoundedCornerShape(14.dp))
                .padding(14.dp)
        )
        if (voiceNote != null) {
            Text(voiceNote, fontSize = 12.sp, color = InkMuted)
        }
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(52.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(Page)
                    .clickable { onVoice() },
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = if (isListening) Icons.Filled.Stop else Icons.Filled.Mic,
                    contentDescription = if (isListening) "Stop recording" else "Speak your report",
                    tint = if (isListening) SignalRed else InkText
                )
            }
            Button(
                onClick = onSend,
                enabled = !isProcessing && text.isNotBlank(),
                shape = RoundedCornerShape(16.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = SignalRed,
                    contentColor = Color.White,
                    disabledContainerColor = SignalRed.copy(alpha = 0.6f),
                    disabledContentColor = Color.White
                ),
                modifier = Modifier.weight(1f).height(52.dp)
            ) {
                if (isProcessing) {
                    CircularProgressIndicator(
                        color = Color.White,
                        strokeWidth = 2.dp,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(Modifier.width(10.dp))
                    Text("Scrubbing on this phone", fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                } else {
                    Text("Send SOS", fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}

private fun friendlyType(raw: String): String = when (raw) {
    "PERSON_NAME" -> "Name"
    "SSN" -> "SSN"
    "PHONE" -> "Phone"
    "EXACT_ADDRESS" -> "Address"
    "MEDICAL_ID" -> "Medical ID"
    "EMAIL" -> "Email"
    else -> raw.lowercase().replace('_', ' ').replaceFirstChar { it.uppercase() }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun BeaconCard(beacon: TriageBeacon) {
    Panel {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                "What left this phone",
                fontSize = 17.sp,
                fontWeight = FontWeight.SemiBold,
                color = InkText,
                modifier = Modifier.weight(1f)
            )
            Text(
                "${beacon.beaconBytes} bytes",
                fontSize = 15.sp,
                fontWeight = FontWeight.SemiBold,
                color = SafeGreen
            )
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(Page, RoundedCornerShape(14.dp))
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    beacon.payload.sev.wireValue.lowercase().replaceFirstChar { it.uppercase() },
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White,
                    modifier = Modifier
                        .background(SignalRed, CircleShape)
                        .padding(horizontal = 9.dp, vertical = 3.dp)
                )
                Text(
                    "${beacon.payload.cat.chipLabel} · ${beacon.payload.ppl} " +
                        if (beacon.payload.ppl == 1) "person" else "people",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Medium,
                    color = InkText
                )
            }
            Text(beacon.payload.sum, fontSize = 16.sp, lineHeight = 23.sp, color = InkText)
        }

        if (beacon.piiRedactedTypes.isNotEmpty()) {
            Text(
                "Removed on this phone",
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold,
                color = InkMuted
            )
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                beacon.piiRedactedTypes.forEach { type ->
                    Row(
                        modifier = Modifier
                            .background(SafeGreen.copy(alpha = 0.10f), CircleShape)
                            .padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Icon(
                            Icons.Filled.Check,
                            contentDescription = null,
                            tint = SafeGreen,
                            modifier = Modifier.size(13.dp)
                        )
                        Text(
                            friendlyType(type),
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Medium,
                            color = SafeGreen
                        )
                    }
                }
            }
        }

        if (beacon.localPiiDiffSegments.any { it.isRedactedPii }) {
            Text(
                buildAnnotatedString {
                    beacon.localPiiDiffSegments.forEach { segment ->
                        if (segment.isRedactedPii) {
                            withStyle(
                                SpanStyle(
                                    color = SignalRed,
                                    textDecoration = TextDecoration.LineThrough
                                )
                            ) { append(segment.text) }
                        } else {
                            append(segment.text)
                        }
                    }
                },
                fontSize = 14.sp,
                lineHeight = 21.sp,
                color = InkMuted
            )
        }

        HorizontalDivider(color = Color(0x12000000))

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(
                imageVector = if (beacon.syncedToCloud) Icons.Filled.CheckCircle else Icons.Filled.Schedule,
                contentDescription = null,
                tint = if (beacon.syncedToCloud) SafeGreen else WaitAmber,
                modifier = Modifier.size(18.dp)
            )
            Text(
                if (beacon.syncedToCloud) "Delivered to the command room"
                else "Queued until a relay or signal",
                fontSize = 13.sp,
                fontWeight = FontWeight.Medium,
                color = InkText,
                modifier = Modifier.weight(1f)
            )
            Text("was ${beacon.rawBytes} bytes", fontSize = 13.sp, color = InkMuted)
        }
    }
}

@Composable
private fun FirstAidCard(steps: List<String>) {
    Panel {
        PanelTitle("Do this now")
        steps.forEachIndexed { index, step ->
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Box(
                    modifier = Modifier
                        .size(26.dp)
                        .background(SignalRed.copy(alpha = 0.10f), CircleShape),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        "${index + 1}",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                        color = SignalRed
                    )
                }
                Text(
                    step.replace(Regex("^\\d+[.)]\\s*"), ""),
                    fontSize = 16.sp,
                    lineHeight = 23.sp,
                    color = InkText,
                    modifier = Modifier.weight(1f)
                )
            }
        }
    }
}

@Composable
private fun CommandCard(state: FieldNodeUiState) {
    Panel {
        PanelTitle("From command")
        state.latestBriefSummary?.let {
            Text(it, fontSize = 14.sp, lineHeight = 20.sp, color = InkMuted)
        }
        if (state.directives.isEmpty()) {
            Text(
                "Instructions from responders appear here once a relay reaches signal.",
                fontSize = 14.sp,
                lineHeight = 20.sp,
                color = InkMuted
            )
        } else {
            state.directives.take(3).forEach { directive ->
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Page, RoundedCornerShape(12.dp))
                        .padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Row {
                        Text(
                            directive.targetCallsign.removePrefix("CITIZEN-")
                                .lowercase().replaceFirstChar { it.uppercase() },
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = CloudBlue,
                            modifier = Modifier.weight(1f)
                        )
                        Text("${directive.bytes} bytes", fontSize = 12.sp, color = InkMuted)
                    }
                    Text(directive.message, fontSize = 14.sp, lineHeight = 20.sp, color = InkText)
                }
            }
        }
    }
}

@Composable
private fun Footer(state: FieldNodeUiState, onRoom: () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 2.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            modifier = Modifier.weight(1f).clickable { onRoom() },
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Icon(Icons.Filled.Link, contentDescription = null, tint = InkMuted, modifier = Modifier.size(16.dp))
            Text("Room ${state.roomId}", fontSize = 13.sp, fontWeight = FontWeight.Medium, color = InkMuted)
        }
        Icon(Icons.Filled.Shield, contentDescription = null, tint = InkMuted, modifier = Modifier.size(15.dp))
        Spacer(Modifier.width(5.dp))
        Text(
            if (state.appCheckActive) "App Check on" else "App Check off",
            fontSize = 13.sp,
            color = InkMuted
        )
    }
}
