# TapalSetu — IndexedDB Schema (v1)

All 13 logical object stores share `keyPath: "id"` and automatic `createdAt` / `updatedAt` ISO-8601 timestamps.

| Store | Prefix | Primary Indexes | Purpose |
|---|---|---|---|
| `users` | `usr_` | `username` (unique), `email`, `role`, `status` | Office accounts & role profiles |
| `inward` | `inw_` | `inwardNumber` (unique), `inwardDate`, `category`, `priority`, `status`, `fileId`, `assignedTo` | Incoming correspondence register |
| `outward` | `out_` | `outwardNumber` (unique), `outwardDate`, `relatedInwardId`, `fileId`, `status` | Outgoing dispatched correspondence |
| `worksheets` | `wks_` | `worksheetNumber` (unique), `worksheetDate`, `inwardId`, `fileId`, `status` | Branch-level processing worksheets |
| `files` | `fil_` | `fileNumber` (unique), `category`, `status`, `branch` | Online office file register |
| `tasks` | `tsk_` | `dueDate`, `status`, `priority`, `assignedUserId` | Officer & branch tasks |
| `categories` | `cat_` | `code` (unique), `scope` | Correspondence & task categories |
| `customFields` | `cfd_` | `appliesTo`, `order` | Dynamic administrator custom fields |
| `settings` | `set_` | `key` (unique) | Office profile, numbering, security |
| `activityLogs` | `act_` | `entityType`, `entityId`, `actorId`, `createdAt` | Immutable audit trail |
| `registerPermissions` | `prm_` | `userId` (unique) | Selective per-register access rules |
| `attachments` | `att_` | `entityId`, `entityType` | Attachment metadata references |
| `forwardingHistory` | `fwd_` | `inwardId`, `createdAt` | Clerk → Officer → Branch forwarding chain |
