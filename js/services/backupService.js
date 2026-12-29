/**
 * Complete Backup, Restore & CSV Export Service (UTF-8 BOM Gujarati safe)
 */
import { dbService, STORES } from './db.js';
import { DB_VERSION, STORE_DEFINITIONS } from './schema.js';
import { logActivity } from './activityService.js';
import { refreshNavCounts } from './authService.js';
import { listCloudSnapshots, uploadCloudSnapshot } from './syncService.js';
import { state } from '../core/state.js';

const ALL_STORES = Object.values(STORES);
const UNIQUE_KEY_FIELD = {
  [STORES.USERS]: 'username', [STORES.INWARD]: 'inwardNumber', [STORES.OUTWARD]: 'outwardNumber',
  [STORES.WORKSHEETS]: 'worksheetNumber', [STORES.FILES]: 'fileNumber', [STORES.CATEGORIES]: 'code',
  [STORES.SETTINGS]: 'key', [STORES.REGISTER_PERMISSIONS]: 'userId'
};

export async function buildFullBackupObject() {
  const stores = {}, counts = {};
  for (const storeName of ALL_STORES) {
    const records = await dbService.getAll(storeName);
    stores[storeName] = records; counts[storeName] = records.length;
  }
  const session = state.get('session');
  return { appName: 'TapalSetu', backupType: 'full', schemaVersion: DB_VERSION, exportedAt: new Date().toISOString(), exportedBy: session?.user?.name || 'System', mode: session?.mode || 'demo', counts, stores };
}

export function triggerJsonDownload(obj, filename) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportFullBackupJson() {
  const backup = await buildFullBackupObject();
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  triggerJsonDownload(backup, `TapalSetu_Backup_${stamp}.json`);
  await logActivity({ action: 'BACKUP_EXPORTED', entityType: 'backup', entityId: 'full', summary: `Exported full JSON backup (${Object.values(backup.counts).reduce((a, b) => a + b, 0)} total records).` });
  return backup;
}

export function validateBackupObject(data) {
  if (!data || typeof data !== 'object') return { valid: false, error: 'Backup file must be a valid JSON object.' };
  if (data.appName !== 'TapalSetu' || !data.stores || typeof data.stores !== 'object') return { valid: false, error: 'Unrecognized backup format. Expected a TapalSetu JSON backup.' };
  const version = Number(data.schemaVersion) || 0;
  if (version < 1 || version > DB_VERSION) return { valid: false, error: `Incompatible schemaVersion (${version}). Supported: 1 to ${DB_VERSION}.` };
  const summary = {}; let totalRecords = 0;
  for (const [storeName, records] of Object.entries(data.stores)) {
    if (!STORE_DEFINITIONS[storeName]) continue;
    if (!Array.isArray(records)) return { valid: false, error: `Store "${storeName}" must be an array of records.` };
    summary[storeName] = records.length; totalRecords += records.length;
  }
  return { valid: true, schemaVersion: version, exportedAt: data.exportedAt || 'Unknown date', exportedBy: data.exportedBy || 'Unknown user', totalRecords, summary };
}

export async function restoreFullBackup(data, { mode = 'merge' } = {}) {
  const check = validateBackupObject(data);
  if (!check.valid) throw new Error(check.error);
  let inserted = 0, updated = 0, skippedDuplicates = 0;
  if (mode === 'replace') {
    await dbService.clearAllStores();
    for (const storeName of ALL_STORES) {
      const list = Array.isArray(data.stores[storeName]) ? data.stores[storeName] : [];
      if (list.length) { await dbService.bulkPut(storeName, list); inserted += list.length; }
    }
  } else {
    for (const storeName of ALL_STORES) {
      const list = Array.isArray(data.stores[storeName]) ? data.stores[storeName] : [];
      if (!list.length) continue;
      const existing = await dbService.getAll(storeName);
      const byId = new Map(existing.map((r) => [r.id, r]));
      const uniqueKey = UNIQUE_KEY_FIELD[storeName];
      const byUnique = new Map();
      if (uniqueKey) for (const r of existing) if (r[uniqueKey] !== undefined && r[uniqueKey] !== null && r[uniqueKey] !== '') byUnique.set(String(r[uniqueKey]).toLowerCase(), r);
      for (const rec of list) {
        const matchById = rec.id ? byId.get(rec.id) : null;
        const matchByKey = uniqueKey && rec[uniqueKey] ? byUnique.get(String(rec[uniqueKey]).toLowerCase()) : null;
        const conflict = matchById || matchByKey;
        if (!conflict) { await dbService.put(storeName, rec); inserted++; }
        else if (rec.updatedAt && conflict.updatedAt && String(rec.updatedAt) > String(conflict.updatedAt) && matchById) { await dbService.put(storeName, rec); updated++; }
        else skippedDuplicates++;
      }
    }
  }
  const officeSetting = await dbService.findOneByIndex(STORES.SETTINGS, 'key', 'officeProfile');
  if (officeSetting?.value) state.setOfficeSettings(officeSetting.value);
  const labelSetting = await dbService.findOneByIndex(STORES.SETTINGS, 'key', 'labelOverrides');
  if (labelSetting?.value) state.setLabelOverrides(labelSetting.value);
  await refreshNavCounts();
  await logActivity({ action: mode === 'replace' ? 'BACKUP_FULL_RESTORED' : 'BACKUP_MERGED', entityType: 'backup', entityId: 'full', summary: `Restored backup (${mode}): ${inserted} added, ${updated} updated, ${skippedDuplicates} skipped duplicates.` });
  return { inserted, updated, skippedDuplicates };
}

export async function uploadFullCloudBackup() {
  const backup = await buildFullBackupObject();
  const res = await uploadCloudSnapshot(backup, { label: 'full' });
  await logActivity({ action: 'CLOUD_BACKUP_UPLOADED', entityType: 'backup', entityId: res.id, summary: `Uploaded full cloud backup (${res.id}).` });
  return res;
}

export async function fetchCloudBackupList(label = 'full') { return listCloudSnapshots(label); }

export function exportToCsv({ filename, columns, rows }) {
  const escapeCell = (val) => {
    const str = val === null || val === undefined ? '' : String(val);
    return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const headerLine = columns.map((c) => escapeCell(c.label)).join(',');
  const dataLines = rows.map((row, idx) => columns.map((c) => escapeCell(typeof c.value === 'function' ? c.value(row, idx) : (row[c.key] ?? ''))).join(','));
  const blob = new Blob(['\uFEFF' + [headerLine, ...dataLines].join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
