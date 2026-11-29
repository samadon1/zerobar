# ZeroBar — 5-Minute Firebase Deployment & Verification Guide

> Follow this runbook to take ZeroBar from local dev to a live, App Check–protected Firebase Hosting deployment with database-layer Privacy Invariant rules before the **November 30, 2:00 PM PT** submission deadline.

### Live Production Deployment Reference
- **Live Firebase Hosting Demo:** [https://zerobar-hybrid-ai-2026.web.app](https://zerobar-hybrid-ai-2026.web.app)
- **Direct Mobile Field SOS URL:** [https://zerobar-hybrid-ai-2026.web.app/?mode=mobile&room=CASCADIA-01](https://zerobar-hybrid-ai-2026.web.app/?mode=mobile&room=CASCADIA-01)
- **Public GitHub Repo (MIT):** [https://github.com/samadon1/zerobar](https://github.com/samadon1/zerobar)
- **Firebase Project ID:** `zerobar-hybrid-ai-2026`

---

## Prerequisites
- Node.js 20+ and npm:
  ```bash
  git clone https://github.com/samadon1/zerobar.git
  cd zerobar
  npm install
  ```
- Firebase CLI installed and logged in:
  ```bash
  npm install -g firebase-tools
  firebase login
  ```

---

## Step 1: Create the Firebase Project & Web App (1 min)
1. Open the [Firebase Console](https://console.firebase.google.com/) and create or select project `zerobar-hybrid-ai-2026`.
2. Inside the project, click **Web (`</>`)** to register a Web App (e.g., `ZeroBar Command Center`).
3. Copy the `firebaseConfig` values (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).
4. Create your local `.firebaserc` from the template:
   ```bash
   cp .firebaserc.example .firebaserc
   ```
   Set the default project in `.firebaserc` to `"zerobar-hybrid-ai-2026"`.

---

## Step 2: Enable Firebase AI Logic & Cloud Firestore (1 min)
1. **Firebase AI Logic (Gemini Developer API):**
   - In Firebase Console, go to **Build → AI Logic** (or **Gemini in Firebase / Firebase AI Logic**).
   - Click **Get started** and select the **Gemini Developer API** backend (`GoogleAIBackend`).
   - Confirm the **Generative Language API** and **Firebase AI Logic API** are enabled for your project.
2. **Cloud Firestore:**
   - Go to **Build → Firestore Database → Create database**.
   - Choose a region (e.g., `us-west1` or `us-central1`) and start in **Production mode** (we will deploy our custom `firestore.rules` in Step 5).

---

## Step 3: Enable Firebase App Check (Required for #BuildHybridAI) (1 min)
1. In Firebase Console, go to **Build → App Check**.
2. Click **Apps** → select your Web App → click **Register** under **reCAPTCHA v3**:
   - Create a reCAPTCHA v3 site key at [Google reCAPTCHA Admin](https://www.google.com/recaptcha/admin/create) for `localhost`, `127.0.0.1`, `zerobar-hybrid-ai-2026.web.app`, and `zerobar-hybrid-ai-2026.firebaseapp.com`.
   - Paste the **Secret Key** into Firebase Console and save the **Site Key** for `.env`.
3. **Register a Debug Token (for local testing & demo recording):**
   - In App Check → **Apps** → click the `⋮` menu on your Web App → **Manage debug tokens** → **Add debug token**.
   - Alternatively, run `npm run dev` with `VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN=true`, copy the UUID printed in the browser console (`App Check debug token: ...`), and paste it into **Manage debug tokens**.
4. *(Recommended)* Under **App Check → APIs**, enable enforcement for **Cloud Firestore** and **Firebase AI Logic** once you confirm your Web App + debug token pass.
5. *(Optional — iOS Field Node)* If deploying `ios/ZeroBarField/`, register the iOS app in App Check using **App Attest** (production) and add a **Debug Token** for Xcode Simulator runs.

---

## Step 4: Configure `.env` (30 sec)
```bash
cp .env.example .env
```
Populate `.env` with your Firebase Console values for `zerobar-hybrid-ai-2026`:
```dotenv
VITE_FIREBASE_API_KEY=AIza...
VITE_FIREBASE_AUTH_DOMAIN=zerobar-hybrid-ai-2026.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=zerobar-hybrid-ai-2026
VITE_FIREBASE_STORAGE_BUCKET=zerobar-hybrid-ai-2026.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=1234567890
VITE_FIREBASE_APP_ID=1:1234567890:web:abcdef123456

# Firebase App Check
VITE_FIREBASE_APP_CHECK_SITE_KEY=6Lc...recaptcha_v3_site_key
VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN=true

# Cloud Gemini Model
VITE_GEMINI_CLOUD_MODEL=gemini-3.5-flash-lite
```
> **Note:** Before deploying to production, set `VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN=false` (so public visitors attest seamlessly via reCAPTCHA v3 without needing your local debug token) and rebuild!

---

## Step 5: Build & Deploy Hosting + Firestore Rules + Indexes (1 min)
```bash
npm run build
firebase deploy --only hosting,firestore
```
This deploys:
- `dist/` to **Firebase Hosting** with SPA fallback (`** -> /index.html`) and `no-cache` headers on `/sw.js` and `/manifest.webmanifest` (from `firebase.json`).
- `firestore.rules` enforcing the **ZeroBar Privacy Invariant** (`!('rawInputLocalOnly' in data)`, SSN regex rejection, `beaconBytes <= 2048`, and `CompactBeaconPayload` schema validation).
- `firestore.indexes.json` for `beacons` and `briefs` queries.

Your live URLs are:
- **Command Center:** [https://zerobar-hybrid-ai-2026.web.app](https://zerobar-hybrid-ai-2026.web.app)
- **Mobile Field SOS:** [https://zerobar-hybrid-ai-2026.web.app/?mode=mobile&room=CASCADIA-01](https://zerobar-hybrid-ai-2026.web.app/?mode=mobile&room=CASCADIA-01)
