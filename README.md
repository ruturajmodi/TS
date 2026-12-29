# TapalSetu · ટપાલસેતુ (v3.0.0 — Complete Phases 1, 2 & 3)

A modular, mobile-responsive, bilingual (**Gujarati & English**) Government Office Correspondence, File, Task, Analytics & Print Management Progressive Web Application (zero build step, GitHub Pages & GitHub Desktop ready).

## Features Included
- **Phase 1 — Foundation**: Responsive light/dark government-office shell, isolated Demo Mode (`officer` / `clerk` / `employee`, password `demo123`) & Firebase Auth Cloud Mode, IndexedDB v2 (14 stores, non-destructive migration, live CRUD self-test), bilingual EN/GU switcher.
- **Phase 2 — Correspondence & Files**: Inward Register & Clerk→Officer→Branch forwarding workflow, Worksheets, Outward Register + Smart Fill, Pending Register, Atomic Two-Path Disposal Workflow, Zero-Duplication Master Register with customizable columns, Online Files (Auto-Link, Timeline, Notes, Attachments), Offline ISO-18004 QR Receipts & Privacy-Safe Tracking (`#/?track=...`), Global Search (`Ctrl+K`).
- **Phase 3 — Tasks, Analytics, Print, Admin, Cloud Sync & PWA**: Task Manager (My/All/Calendar, Overdue, Daily/Weekly/Monthly recurrence with duplicate guard, Categories, independent Task Backup), Analytics & Report Builder (offline SVG charts, date/category/status/branch filters, PDF Portrait/Landscape, UTF-8 BOM CSV), Official Print & Export Manager (A4 live preview, Acknowledgement Certificate), User Management (safeguards + selective register permissions), Full Settings Suite (App Lock PIN, Numbering + safeguarded reset, Staff Directory, live EN/GU Label Editor, 13-type Dynamic Custom Fields integrated into forms/search/views/registers/reports/CSV, password-protected Danger Zone), Local/Cloud Backup & Restore (Merge vs Full Restore), Firestore Cloud Sync Queue & Conflict Resolution, and Offline PWA (`sw.js` v3.0.0).

## Quick Start (Windows / GitHub Pages)
```powershell
python -m http.server 8080
```
Open `http://localhost:8080` or commit & push via **GitHub Desktop** to deploy on **GitHub Pages** (`Settings -> Pages -> main / root`).
