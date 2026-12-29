# TapalSetu — Phase 2 Operational Workflows

## End-to-End Correspondence Lifecycle
1. **Registry Clerk (or Officer)** registers incoming tapal in **Inward Register** (`createInwardRecord`).
   - Automatic collision-free Inward Number (`INW/YYYY/NNNN`) and opaque QR Tracking Code (`TS-...`) are assigned.
   - Printable official bilingual Acknowledgement Receipt with offline-generated ISO-18004 SVG QR code opens immediately (and can be reprinted anytime).
2. **Officer** reviews registered tapal and clicks **Forward** (`forwardInwardToBranch`), selecting target branch, responsible employee, and instructions.
3. **Branch Employee** views assigned tapal and clicks **Receive** (`receiveAssignedInward`). Unauthorized employees are blocked in `correspondenceService.js` from receiving or modifying another branch's records.
4. **Branch Employee / Officer** creates a **Worksheet** (`createWorksheetRecord`) pre-populated from the Inward record, maintaining `inwardId` and `fileId` links and updating Inward status to `in_process`.
5. **Disposal Workflow** (`disposeInwardRecord`):
   - Prompts for Office/Branch File Number and whether a new Outward reply is required.
   - **If NO**: Marks inward `disposed`, auto-completes linked open worksheets, records disposal info & forwarding history.
   - **If YES**: Registers linked Outward first (auto-populated from inward); only upon success marks inward `disposed` (with automatic rollback if inward update fails).
6. **Master Register**: Dynamically projects Inward, Worksheet, and Outward stores without duplicating any records, with tab filtering and customizable columns.
7. **Online Files**: Associates Inward, Outward, and Worksheet records via relational `fileId`/`fileNumber` pointers (never duplicating records), includes **Auto-Link Existing Records**, File Timeline, Attachments, and Notes.
8. **Privacy-Safe QR Tracking**: Scanning/opening `#/?track=TS-...` exposes only non-confidential status milestones to unauthenticated visitors; authenticated users can open the full record directly.
