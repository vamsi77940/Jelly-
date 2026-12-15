# Deploying the AI backend (Phase 3)

This turns off the "paste your own Gemini key into Settings" dev-mode
warning by moving the key server-side. It's optional - the app keeps
working with the local dev-key client if you skip this.

## App Check and account data

The app uses Firebase Authentication for account sync. The Gemini endpoint
requires both a verified Firebase ID token from a non-anonymous account and
**Firebase App Check** from the registered web app before it can use the
server-side API key. App Check is not a replacement for authentication or
server-side authorization. Assistant tool calls are returned by the function
and executed in the signed-in browser against that user's local stores.

## One-time setup

1. **Create a Firebase project** at https://console.firebase.google.com if
   you don't have one, and enable the **Blaze (pay-as-you-go) plan** -
   required for functions that call external APIs. Gemini's free tier
   should keep actual cost near zero for personal use.

2. **Register a Web App** inside the project (Project Settings  General 
   Add app  Web). Copy the config object it gives you - you'll need it for
   the frontend `.env`.

3. **Enable App Check**: Project Settings  App Check  your web app 
   register **reCAPTCHA Enterprise** with a score-based Web key. The key is
   invisible to users; copy its public site key. The function rejects requests
   without a valid App Check token.

4. **Point this repo at your project**:
   ```bash
   npm install -g firebase-tools   # if you don't have it
   firebase login
   ```
   Edit `.firebaserc` and replace `REPLACE_WITH_YOUR_FIREBASE_PROJECT_ID`
   with your actual project ID.

5. **Set the Gemini key as a secret** (never committed, never in client code):
   ```bash
   cd functions
   npm install
   firebase functions:secrets:set GEMINI_API_KEY
   # paste your key when prompted
   ```

6. **Review Firestore access rules** in `firestore.rules`. They limit synced
   data reads and writes to the authenticated user's own `/users/{uid}/data`
   documents.

7. **Deploy**:
   ```bash
   firebase deploy --only functions,firestore:rules
   ```
   Firebase prints the function's HTTPS URL when it finishes - you'll need
   it for the frontend.

## Frontend configuration

Copy `.env.example` to `.env` in the project root and fill in:

```
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_APP_ID=...
VITE_RECAPTCHA_ENTERPRISE_SITE_KEY=...
VITE_ASSISTANT_API_URL=https://us-central1-YOUR_PROJECT.cloudfunctions.net/assistantChat
```

The first four come from step 2, the reCAPTCHA key from step 3, the public Enterprise site key from step 3, and the function URL from step 7. Once `VITE_ASSISTANT_API_URL` is set, the app
automatically switches from the local dev-key client to this backend (see
`src/store/useAssistantStore.ts`'s `getClient()`) - no code changes needed,
and Settings' API-key field simply stops being used.

## Local testing without deploying

```bash
cd functions
npm run serve
```
runs the Firebase emulator. Point `VITE_ASSISTANT_API_URL` at the emulator's
printed local URL to test end-to-end before deploying for real. This function
verifies App Check tokens itself, so emulator requests also need a valid
token for the registered app; the emulator does not bypass that check.

