# TapalSetu — Firebase Cloud Configuration Guide
1. Create a Firebase project at https://console.firebase.google.com/ and enable **Email/Password** authentication + **Cloud Firestore**.
2. Copy `firebase/firebase-config.example.js` to `firebase/firebase-config.js` (excluded from Git via `.gitignore`) and enter your Web App keys.
3. Publish `firebase/firestore.rules` to Firestore Rules (or `firebase/database.rules.json` for Realtime Database).
4. Seed your first Officer document under `offices/{officeId}/users/{firebaseUid}` with `{ "role": "officer", "status": "active" }`.
5. Set matching `Cloud Office ID` in **Settings → General & Lock**, then sign in under **Cloud Mode**.
