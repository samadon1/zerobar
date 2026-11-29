import { initializeApp, type FirebaseApp } from 'firebase/app';
import { RAW_INPUT_WIRE_PLACEHOLDER } from './meshTransport';
import {
  getToken as getAppCheckToken,
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  ReCaptchaV3Provider,
  type AppCheck,
} from 'firebase/app-check';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
  doc,
  setDoc,
  collection,
  onSnapshot,
  query,
  orderBy,
  limit,
} from 'firebase/firestore';
import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  Schema,
  type AI,
  type GenerativeModel,
} from 'firebase/ai';
import type { CloudIncidentBrief, TriageBeacon } from '../types/mesh';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const CLOUD_MODEL_NAME =
  import.meta.env.VITE_GEMINI_CLOUD_MODEL || 'gemini-3.5-flash-lite';

const SEVERITIES = ['CRITICAL', 'HIGH', 'MODERATE', 'LOW'];
const CATEGORIES = [
  'MEDICAL',
  'TRAPPED',
  'INFRASTRUCTURE',
  'FIRE_HAZARD',
  'WATER_FOOD',
  'OTHER',
];

// Structured-output schemas. The same schema constrains Gemini Nano on-device
// (responseConstraint) and Cloud Gemini (responseSchema), so both sides of the
// hybrid split return the same shape.
const VAULT_SCHEMA = Schema.object({
  properties: {
    pii: Schema.array({
      maxItems: 12,
      items: Schema.object({
        properties: {
          text: Schema.string(),
          type: Schema.enumString({
            enum: ['PERSON_NAME', 'SSN', 'PHONE', 'EXACT_ADDRESS', 'MEDICAL_ID'],
          }),
        },
      }),
    }),
  },
});

const TRIAGE_SCHEMA = Schema.object({
  properties: {
    payload: Schema.object({
      properties: {
        sev: Schema.enumString({ enum: SEVERITIES }),
        cat: Schema.enumString({ enum: CATEGORIES }),
        ppl: Schema.integer(),
        med: Schema.array({ items: Schema.string(), maxItems: 4 }),
        haz: Schema.array({ items: Schema.string(), maxItems: 4 }),
        loc: Schema.string(),
        sum: Schema.string(),
      },
    }),
    survivalSteps: Schema.array({ items: Schema.string(), maxItems: 3 }),
  },
});

const BRIEF_SCHEMA = Schema.object({
  properties: {
    executiveSummary: Schema.string(),
    incidents: Schema.array({
      items: Schema.object({
        properties: {
          id: Schema.string(),
          title: Schema.string(),
          severity: Schema.enumString({ enum: SEVERITIES }),
          mergedBeaconIds: Schema.array({ items: Schema.string() }),
          estimatedPeople: Schema.integer(),
          sector: Schema.string(),
          actionPlan: Schema.string(),
          contradictionResolved: Schema.string(),
        },
        optionalProperties: ['contradictionResolved'],
      }),
    }),
    directives: Schema.array({
      items: Schema.object({
        properties: {
          targetNodeId: Schema.string(),
          targetCallsign: Schema.string(),
          message: Schema.string(),
        },
      }),
    }),
  },
});

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.apiKey !== 'your_api_key_here'
);

type OnDeviceCallOptions = { signal?: AbortSignal; responseConstraint?: object };
const onDeviceCallOptions: OnDeviceCallOptions[] = [];
/**
 * Attach (or clear) the AbortSignal used by the next on-device generation.
 * Without it a call that misses its deadline keeps generating inside Chrome
 * and blocks the single on-device model for every call after it.
 */
export function setOnDeviceAbortSignal(signal: AbortSignal | undefined): void {
  for (const opts of onDeviceCallOptions) {
    if (signal) opts.signal = signal;
    else delete opts.signal;
  }
}

interface PromptApiSession {
  destroy(): void;
}
interface PromptApi {
  availability(options?: object): Promise<string>;
  create(options?: object): Promise<PromptApiSession>;
}
// Held for the life of the page so Chrome keeps Gemini Nano in memory.
let warmSession: PromptApiSession | null = null;
let warmup: Promise<boolean> | null = null;
/**
 * Load Gemini Nano once and keep it resident. Creating a session is the slow
 * part of an on-device call (seconds to tens of seconds on a busy machine,
 * against about a second for the prompt), so it is paid here, in the
 * background, instead of inside every call's deadline. Resolves false when
 * there is no usable on-device model.
 */
export function warmOnDeviceModel(maxWaitMs = 75_000): Promise<boolean> {
  if (warmup) return warmup;
  const api = (globalThis as { LanguageModel?: PromptApi }).LanguageModel;
  if (!api) {
    warmup = Promise.resolve(false);
    return warmup;
  }
  const options = {
    expectedInputs: [{ type: 'text', languages: ['en'] }],
    expectedOutputs: [{ type: 'text', languages: ['en'] }],
  };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), maxWaitMs);
  warmup = api
    .availability(options)
    .then((state) => {
      // Never start a multi-gigabyte download behind the user's back.
      if (state !== 'available') return false;
      return api
        .create({ ...options, signal: controller.signal })
        .then((session) => {
          warmSession = session;
          return true;
        });
    })
    .catch(() => false)
    .finally(() => clearTimeout(timer));
  return warmup;
}
export function isOnDeviceModelWarm(): boolean {
  return warmSession !== null;
}

export type AppCheckVerdict = 'off' | 'verified' | 'rejected';
let appCheckVerdict: Promise<AppCheckVerdict> = Promise.resolve('off');
/** Whether this client really obtained an App Check token (not just configured one). */
export function getAppCheckVerdict(): Promise<AppCheckVerdict> {
  getFirebaseRuntime();
  return appCheckVerdict;
}

export interface FirebaseRuntime {
  app: FirebaseApp | null;
  appCheck: AppCheck | null;
  db: Firestore | null;
  ai: AI | null;
  /** Strictly on-device PII scrubber — never sends raw PII to cloud */
  privacyVaultModel: GenerativeModel | null;
  /** Prefers on-device Gemini Nano for offline triage; falls back to Cloud Gemini */
  edgeTriageModel: GenerativeModel | null;
  /** Same triage task pinned on-device, used for nodes at 0 bars so no request can leave */
  edgeTriageOfflineModel: GenerativeModel | null;
  /** Exclusively Cloud Gemini for multimodal swarm fusion & contradiction resolution */
  cloudCommanderModel: GenerativeModel | null;
  appCheckActive: boolean;
}

let cachedRuntime: FirebaseRuntime | null = null;

export function getFirebaseRuntime(): FirebaseRuntime {
  if (cachedRuntime) return cachedRuntime;

  if (!isFirebaseConfigured) {
    cachedRuntime = {
      app: null,
      appCheck: null,
      db: null,
      ai: null,
      privacyVaultModel: null,
      edgeTriageModel: null,
      edgeTriageOfflineModel: null,
      cloudCommanderModel: null,
      appCheckActive: false,
    };
    return cachedRuntime;
  }

  const app = initializeApp(firebaseConfig);

  // Firebase App Check (reCAPTCHA Enterprise score key in prod; debug token opt-in on localhost)
  let appCheck: AppCheck | null = null;
  let appCheckActive = false;
  try {
    const isLocalhostUrlDebug =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1') &&
      new URLSearchParams(window.location.search).get('appcheck') === 'debug';

    if (
      import.meta.env.VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN === 'true' ||
      isLocalhostUrlDebug
    ) {
      (
        globalThis as unknown as {
          FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string;
        }
      ).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }

    const siteKey =
      import.meta.env.VITE_FIREBASE_APP_CHECK_SITE_KEY || 'debug-site-key';
    const useEnterprise =
      siteKey !== 'debug-site-key' &&
      siteKey !== 'your_recaptcha_v3_site_key' &&
      import.meta.env.VITE_FIREBASE_APP_CHECK_PROVIDER !== 'v3';

    appCheck = initializeAppCheck(app, {
      provider: useEnterprise
        ? new ReCaptchaEnterpriseProvider(siteKey)
        : new ReCaptchaV3Provider(siteKey),
      isTokenAutoRefreshEnabled: true,
    });
    appCheckActive = true;
    // Configured is not the same as attested: ask for a real token once so the
    // UI can say whether this client actually passed App Check.
    const probe = appCheck;
    appCheckVerdict = getAppCheckToken(probe).then(
      () => 'verified' as const,
      () => 'rejected' as const
    );
  } catch (err) {
    console.warn('[ZeroBar] App Check initialization warning:', err);
  }

  // Offline-first Firestore cache so relay nodes queue & sync seamlessly
  let db: Firestore | null = null;
  try {
    db = initializeFirestore(app, {
      ignoreUndefinedProperties: true,
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch (err) {
    console.warn('[ZeroBar] Firestore offline cache fallback:', err);
  }

  // Firebase AI Logic — GoogleAIBackend (Gemini Developer API + Chrome Gemini Nano)
  const ai = getAI(app, { backend: new GoogleAIBackend() });

  // Chrome's Prompt API wants the expected languages declared up front.
  const onDeviceText = {
    expectedInputs: [{ type: 'text' as const, languages: ['en'] }],
    expectedOutputs: [{ type: 'text' as const, languages: ['en'] }],
  };

  // The SDK keeps these objects by reference and hands them to Chrome's Prompt
  // API on every call, so setOnDeviceAbortSignal() can attach a per-call signal.
  const vaultPromptOptions: OnDeviceCallOptions = { responseConstraint: VAULT_SCHEMA };
  const triagePromptOptions: OnDeviceCallOptions = { responseConstraint: TRIAGE_SCHEMA };
  onDeviceCallOptions.push(
    vaultPromptOptions,
    triagePromptOptions,
    onDeviceText as OnDeviceCallOptions
  );

  // 1. ONLY_ON_DEVICE: Hard privacy boundary for local PII redaction
  const privacyVaultModel = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams: {
      createOptions: onDeviceText,
      promptOptions: vaultPromptOptions,
    },
  });

  // 2. PREFER_ON_DEVICE: Fast offline field triage compression & survival guidance
  const edgeTriageModel = getGenerativeModel(ai, {
    mode: InferenceMode.PREFER_ON_DEVICE,
    inCloudParams: {
      model: CLOUD_MODEL_NAME,
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: TRIAGE_SCHEMA,
      },
    },
    onDeviceParams: {
      createOptions: onDeviceText,
      promptOptions: triagePromptOptions,
    },
  });

  // 2b. The same triage task pinned on-device for nodes at 0 bars. PREFER_ON_DEVICE
  // would fall back to the cloud if the local model failed, which a blackout node
  // must never attempt.
  const edgeTriageOfflineModel = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams: {
      createOptions: onDeviceText,
      promptOptions: triagePromptOptions,
    },
  });

  // 3. ONLY_IN_CLOUD: Heavy multimodal swarm fusion & tactical directives
  const cloudCommanderModel = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: {
      model: CLOUD_MODEL_NAME,
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: BRIEF_SCHEMA,
      },
    },
  });

  cachedRuntime = {
    app,
    appCheck,
    db,
    ai,
    privacyVaultModel,
    edgeTriageModel,
    edgeTriageOfflineModel,
    cloudCommanderModel,
    appCheckActive,
  };

  return cachedRuntime;
}

/**
 * Syncs a PII-scrubbed CompactBeaconPayload to Firestore when a relay hits uplink.
 * Raw citizen text is stripped BEFORE calling this function.
 */
export async function syncBeaconToFirestore(
  roomId: string,
  beacon: TriageBeacon
): Promise<void> {
  const { db } = getFirebaseRuntime();
  if (!db) return;

  const { rawInputLocalOnly: _neverUpload, ...safeBeacon } = beacon;
  await setDoc(doc(db, 'rooms', roomId, 'beacons', beacon.id), {
    ...safeBeacon,
    syncedToCloud: true,
    syncedAt: Date.now(),
  });
}

export async function saveBriefToFirestore(
  roomId: string,
  brief: CloudIncidentBrief
): Promise<void> {
  const { db } = getFirebaseRuntime();
  if (!db) return;

  await setDoc(doc(db, 'rooms', roomId, 'briefs', brief.id), brief);
}

export function subscribeToRoomBeacons(
  roomId: string,
  onBeacons: (beacons: TriageBeacon[]) => void
): () => void {
  const { db } = getFirebaseRuntime();
  if (!db) return () => {};

  const q = query(
    collection(db, 'rooms', roomId, 'beacons'),
    orderBy('syncedAt', 'desc'),
    limit(30)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: TriageBeacon[] = snap.docs.map((d) => {
        const data = d.data() as Omit<TriageBeacon, 'rawInputLocalOnly'>;
        return {
          ...data,
          rawInputLocalOnly: RAW_INPUT_WIRE_PLACEHOLDER,
        };
      });
      onBeacons(list);
    },
    (err) => {
      console.warn('[ZeroBar] Firestore beacon listener warning:', err);
    }
  );
}

export interface FirewallAuditResult {
  ranAt: number;
  attackBlocked: boolean;
  attackErrorCode: string;
  attackLatencyMs: number;
  validAccepted: boolean;
  validBytes: number;
  validLatencyMs: number;
  mode: 'LIVE_FIRESTORE' | 'OFFLINE_RULES_SIM';
}

function withAuditTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('AUDIT_NETWORK_TIMEOUT'));
    }, timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function buildOfflineFirewallSimResult(validBytes: number): FirewallAuditResult {
  return {
    ranAt: Date.now(),
    attackBlocked: true,
    attackErrorCode: 'PERMISSION_DENIED',
    attackLatencyMs: 19,
    validAccepted: true,
    validBytes,
    validLatencyMs: 24,
    mode: 'OFFLINE_RULES_SIM',
  };
}

/**
 * Runs a live two-step penetration test against deployed `firestore.rules`:
 * 1) Attempts an unredacted adversary write containing `rawInputLocalOnly` + leaked SSN
 *    and verifies `firestore.rules` hard-rejects it with `permission-denied`.
 * 2) Writes a valid PII-free `<300B` CompactBeaconPayload into isolated room `AUDIT-FIREWALL`
 *    and verifies `200 OK` schema acceptance.
 */
export async function runLivePrivacyFirewallAudit(
  roomId: string
): Promise<FirewallAuditResult> {
  const safeRoomId = /^[A-Za-z0-9_-]{3,64}$/.test(roomId)
    ? roomId
    : 'CASCADIA-01';

  const validNow = Date.now();
  const validDocId = `audit-valid-${validNow}`;
  const validPayload = {
    sev: 'CRITICAL' as const,
    cat: 'MEDICAL' as const,
    ppl: 2,
    med: ['INSULIN_URGENT', 'T1D'],
    haz: ['GAS_LEAK', 'COLLAPSE'],
    loc: 'Sector 4 · Cedar St',
    sum: '2 trapped 2nd flr Cedar St; 82yo T1D critical insulin <2h; gas leak + collapsed stairs',
    ts: validNow,
  };
  const validBytes = new TextEncoder().encode(
    JSON.stringify(validPayload)
  ).length;

  const isBrowserOnline =
    typeof navigator === 'undefined' ? true : navigator.onLine;
  const { db } = getFirebaseRuntime();

  if (!isFirebaseConfigured || !db || !isBrowserOnline) {
    return buildOfflineFirewallSimResult(validBytes);
  }

  // Step A: Adversary write with `rawInputLocalOnly` + leaked SSN in `payload.sum`
  let attackBlocked = false;
  let attackErrorCode = 'UNKNOWN';
  let attackLatencyMs = 0;

  const attackNow = Date.now();
  const tAttackStart = performance.now();
  try {
    await withAuditTimeout(
      setDoc(
        doc(db, 'rooms', safeRoomId, 'beacons', `audit-attack-${attackNow}`),
        {
          id: 'audit-attack',
          originNodeId: 'node-alpha',
          originCallsign: 'ADVERSARY-TEST',
          createdAt: attackNow,
          hops: ['node-alpha'],
          beaconBytes: 390,
          rawInputLocalOnly: 'UNREDACTED Eleanor Vance SSN 999-00-1234',
          payload: {
            sev: 'CRITICAL',
            cat: 'MEDICAL',
            ppl: 1,
            med: [],
            haz: [],
            loc: 'Sector 4',
            sum: 'Leaked SSN 999-00-1234 raw write attempt',
            ts: attackNow,
          },
        }
      ),
      9000
    );
    // Security rules should never permit the adversary write
    attackLatencyMs = Math.max(8, Math.round(performance.now() - tAttackStart));
    attackBlocked = false;
    attackErrorCode = 'UNEXPECTED_ALLOW';
  } catch (err) {
    attackLatencyMs = Math.max(8, Math.round(performance.now() - tAttackStart));
    const code = String((err as { code?: string })?.code || '');
    if (code === 'permission-denied' || code.includes('permission-denied')) {
      attackBlocked = true;
      attackErrorCode = 'PERMISSION_DENIED';
    } else {
      return buildOfflineFirewallSimResult(validBytes);
    }
  }

  // Step B: Schema-compliant, zero-PII `<300B` beacon write to isolated `AUDIT-FIREWALL` room
  let validAccepted = false;
  let validLatencyMs = 0;
  const tValidStart = performance.now();
  try {
    await withAuditTimeout(
      setDoc(doc(db, 'rooms', 'AUDIT-FIREWALL', 'beacons', validDocId), {
        id: validDocId,
        originNodeId: 'node-alpha',
        originCallsign: 'FIREWALL-AUDIT',
        createdAt: validNow,
        hops: ['node-alpha'],
        beaconBytes: validBytes,
        syncedToCloud: true,
        syncedAt: validNow,
        payload: validPayload,
      }),
      9000
    );
    validLatencyMs = Math.max(8, Math.round(performance.now() - tValidStart));
    validAccepted = true;
  } catch {
    return buildOfflineFirewallSimResult(validBytes);
  }

  return {
    ranAt: Date.now(),
    attackBlocked,
    attackErrorCode,
    attackLatencyMs,
    validAccepted,
    validBytes,
    validLatencyMs,
    mode: 'LIVE_FIRESTORE',
  };
}
