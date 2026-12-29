# TapalSetu · ટપાલસેતુ

Modern, mobile-responsive, bilingual (**Gujarati & English**) Government Office Correspondence, Register, File, and Task Management Progressive Web Application.

## Current Status: Phase 2 — Complete Correspondence & File Management (Completed)

### Implemented in Phase 1 (Preserved & Active)
- Modular ES-Module architecture (zero build step, GitHub Pages & GitHub Desktop ready).
- Responsive Government-Office Shell (light default + dark theme, collapsible sidebar, mobile drawer, bottom nav, responsive card-tables).
- Isolated Demo Mode (`TapalSetu_Demo_DB`) with 3 role accounts (`officer`, `clerk`, `employee`, password `demo123`) & Firebase Cloud Auth integration ready.
- Centralized versioned IndexedDB engine (13 object stores, automatic IDs/timestamps, validation, CRUD self-test in Settings).
- Live Dashboard computed dynamically from IndexedDB records.

### Implemented in Phase 2
- **Inward Register & Forwarding Workflow**: Automatic unique inward numbering, Edit/View/Authorized Delete, Officer → Branch/Employee forwarding, Branch Receive authorization checks (prevents unauthorized branch modification), complete forwarding history.
- **Worksheet Register**: Auto-numbered worksheets with smart-fill linkage to Inward records & Online Files, pending/completed tracking, and clean A4 printable Worksheet Register.
- **Outward Register**: Automatic outward numbering, Smart Fill from Pending Inward, File/Inward linking, search/dispatch filters, and clean A4 printable Outward Register.
- **Pending Correspondence Register**: Dedicated pending view with Date & Register No. sorting, Category/Priority filters, responsible branch/employee display, and direct Disposal trigger.
- **Atomic Disposal Workflow**: Two-path workflow (File-only disposal OR auto-populated Outward creation + atomic inward disposal with rollback protection).
- **Unified Master Register**: Zero-duplication historical view across Inward, Worksheet & Outward with type tabs, customizable columns, search, sorting, pagination, edit & authorized delete.
- **Online File Register**: Create/Edit files, File Workspace with Linked Papers tabs, Link/Unlink without duplication, **Auto-Link Existing Records**, File Timeline, Attachments, Notes/Remarks, and Status tracking.
- **Offline QR Acknowledgement Receipt & Privacy-Safe Tracking**: Pure-JS offline SVG QR generator, printable & reprintable Acknowledgement Receipts, and public/safe QR tracking (`#/?track=...`) that never exposes confidential record details to unauthorized visitors.
- **Global Search (`Ctrl+K`)**: Unified search across Inward, Outward, Worksheets, Master Register & Online Files by number, subject, sender, recipient, file number, date, and category.

## Local Preview & GitHub Pages Deployment
```powershell
python -m http.server 8080
```
Open `http://localhost:8080` (or push directly via **GitHub Desktop** to deploy on **GitHub Pages**).
