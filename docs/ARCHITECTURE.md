# TapalSetu — Phase 1 Architecture

## Overview
TapalSetu is a zero-build, modular ES-Module Progressive Web Application designed for GitHub Pages hosting and GitHub Desktop maintenance.

## Module Layers
- **`js/core/`**: Application configuration (`config.js`), reactive state (`state.js`), event bus (`eventBus.js`), hash-based router (`router.js`), and Gujarati/English localization (`i18n.js`).
- **`js/services/`**: Versioned IndexedDB wrapper (`db.js`), 13-store schema & validators (`schema.js`), isolated Demo seeder (`seedService.js`), Demo + Firebase Cloud authentication (`authService.js`), and audit logger (`activityService.js`).
- **`js/components/`**: Reusable UI building blocks — responsive shell, modal & confirmation dialogs, toast queue, form field builder + validation, sortable/searchable/paginated responsive data table, local SVG icon set, empty/loading/error states, and profile/user-switcher modals.
- **`js/modules/`**: Page controllers (`authView.js`, `dashboard.js`, `moduleRegistry.js`).
- **`js/utils/`**: Pure helpers for date formatting/filtering, Web Crypto SHA-256 hashing & ID generation, and XSS-safe DOM escaping.

## Account & Mode Isolation
- **Demo Mode** opens `TapalSetu_Demo_DB` and seeds realistic sample government-office records.
- **Cloud Mode** opens `TapalSetu_Account_<firebaseUid>_DB` — physically separate from `TapalSetu_Demo_DB` so demo records can never mix with real office records.
- Server-side authorization for Cloud Mode is enforced through `firebase/firestore.rules` (not client-side UI hiding).
