# TapalSetu · ટપાલસેતુ

Modern, mobile-responsive, bilingual (**Gujarati & English**) Government Office Correspondence, Register, File, and Task Management Progressive Web Application.

## Current Status: Phase 1 — Application Foundation (Completed)

### Implemented in Phase 1
- **Modular ES-Module Architecture**: Zero-build HTML5, CSS3, and JavaScript ES modules ready for GitHub Pages and GitHub Desktop.
- **Responsive Government-Office Shell**: Light theme default + Dark theme toggle, collapsible desktop sidebar, mobile slide-over drawer, mobile bottom navigation, and responsive card-tables.
- **Authentication & Mode Isolation**:
  - **Demo Mode**: Works immediately offline with 3 role accounts (`officer`, `clerk`, `employee` — password `demo123`) inside an isolated `TapalSetu_Demo_DB` IndexedDB database.
  - **Cloud Mode**: Firebase Authentication ESM integration ready (copy `firebase/firebase-config.example.js` to `firebase/firebase-config.js`) with isolated per-account IndexedDB and strict `firebase/firestore.rules`.
  - Session expiry monitoring, authenticated user switching, profile editing, and secure logout.
- **Centralized IndexedDB Engine**: Schema v1 with versioned migration framework, all 13 object stores, automatic IDs/timestamps, validation, and a live CRUD self-test in Settings.
- **Live Foundation Dashboard**: Real-time metrics (Total Inward, Total Outward, Pending Correspondence, Online Files), date range filters, category breakdown bars, quick shortcuts, and searchable/paginated Recent Correspondence with forwarding-history inspection.
- **Bilingual Support**: Instant English / Gujarati (`ગુજરાતી`) switching across the entire UI.
- **PWA Foundation**: `manifest.json`, SVG/PNG icons, and offline-shell `sw.js`.

## Project Structure
```text
├── index.html
├── manifest.json
├── sw.js
├── .gitignore
├── README.md
├── assets/icons/
├── css/
├── js/
│   ├── app.js
│   ├── core/
│   ├── services/
│   ├── components/
│   ├── modules/
│   └── utils/
├── firebase/
└── docs/
```

## Running Locally & Deploying via GitHub Pages

### Local Preview (Windows / VS Code / Python)
ES Modules require HTTP/HTTPS (do not open via `file://`):
```powershell
python -m http.server 8080
```
Open `http://localhost:8080` in your browser.

### GitHub Desktop + GitHub Pages Deployment
1. Extract the repository files directly into your GitHub repository folder.
2. Review changes in **GitHub Desktop**, commit, and push to `main`.
3. In GitHub repository **Settings → Pages**, select **Deploy from a branch** → `main` → `/ (root)` and save.
4. Access your live app at `https://<username>.github.io/<repo-name>/`.

## Firebase Cloud Setup (Optional in Phase 1)
1. Copy `firebase/firebase-config.example.js` to `firebase/firebase-config.js` (ignored by Git).
2. Fill in your Firebase Web App config values.
3. Enable **Email/Password** sign-in in Firebase Authentication.
4. Deploy `firebase/firestore.rules` to your Firestore database.
