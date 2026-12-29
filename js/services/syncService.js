/**
 * Firebase Cloud Synchronization & Offline Changes Queue Service
 */
import { dbService, STORES } from './db.js';
import { checkFirebaseConfig } from './authService.js';
import { state } from '../core/state.js';
import { logActivity } from './activityService.js';

const SYNC_META_KEY = 'syncMeta';
const SYNC_CONFLICTS_KEY = 'syncConflicts';
const SYNCABLE_STORES = [
  STORES.INWARD, STORES.OUTWARD, STORES.WORKSHEETS, STORES.FILES, STORES.TASKS,
  STORES.CATEGORIES, STORES.CUSTOM_FIELDS, STORES.SETTINGS, STORES.USERS,
  STORES.REGISTER_PERMISSIONS, STORES.ATTACHMENTS, STORES.FORWARDING_HISTORY, STORES.ACTIVITY_LOGS
];

let _firestoreCache = null;

async function getFirestoreBundle() {
  if (_firestoreCache) return _firestoreCache;
  const status = await checkFirebaseConfig();
  if (!status.configured) throw new Error('FIREBASE_NOT_CONFIGURED');
  const [appMod, fsMod, authMod] = await Promise.all([
    import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js'),
    import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js')
  ]);
  const app = appMod.getApps().length ? appMod.getApps()[0] : appMod.initializeApp(status.config);
  _firestoreCache = { app, db: fsMod.getFirestore(app), auth: authMod.getAuth(app), fsMod };
  return _firestoreCache;
}

export function getOfficeId() {
  const session = state.get('session');
  if (session?.mode === 'cloud') {
    const customId = state.get('officeSettings')?.officeId;
    return String(customId || session.accountNamespace || 'default_office').replace(/[^a-zA-Z0-9_-]/g, '_');
  }
  return 'demo_office';
}

export async function getSyncMeta() {
  if (!dbService.db) return { lastSyncAt: null, lastError: '', status: 'idle' };
  const rec = await dbService.findOneByIndex(STORES.SETTINGS, 'key', SYNC_META_KEY);
  return rec?.value || { lastSyncAt: null, lastError: '', status: 'idle' };
}

async function saveSyncMeta(patch) {
  if (!dbService.db) return;
  const existing = await dbService.findOneByIndex(STORES.SETTINGS, 'key', SYNC_META_KEY);
  const nextVal = { ...(existing?.value || {}), ...patch };
  await dbService.put(STORES.SETTINGS, { id: existing?.id || 'set_sync_meta', key: SYNC_META_KEY, value: nextVal });
  state.set('lastSyncAt', nextVal.lastSyncAt || null);
  state.set('syncStatus', nextVal.status || 'idle');
}

export async function getConflicts() {
  if (!dbService.db) return [];
  const rec = await dbService.findOneByIndex(STORES.SETTINGS, 'key', SYNC_CONFLICTS_KEY);
  return Array.isArray(rec?.value) ? rec.value : [];
}

async function saveConflicts(list) {
  if (!dbService.db) return;
  const existing = await dbService.findOneByIndex(STORES.SETTINGS, 'key', SYNC_CONFLICTS_KEY);
  await dbService.put(STORES.SETTINGS, { id: existing?.id || 'set_sync_conflicts', key: SYNC_CONFLICTS_KEY, value: list });
}

export async function getPendingQueue() {
  if (!dbService.db) return [];
  const all = await dbService.getAll(STORES.SYNC_QUEUE);
  return all.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

export async function refreshSyncBadge() {
  if (!dbService.db) return;
  try {
    const queue = await getPendingQueue();
    state.set('pendingSyncCount', queue.filter((q) => q.status === 'pending' || q.status === 'failed').length);
    const fb = await checkFirebaseConfig();
    const session = state.get('session');
    if (!state.get('isOnline')) state.set('syncStatus', 'offline');
    else if (!fb.configured || session?.mode !== 'cloud') state.set('syncStatus', 'unconfigured');
    else {
      const meta = await getSyncMeta();
      state.set('lastSyncAt', meta.lastSyncAt || null);
      if (state.get('syncStatus') === 'unconfigured' || state.get('syncStatus') === 'offline') state.set('syncStatus', meta.status || 'idle');
    }
  } catch { /* ignore */ }
}

export async function enqueueSyncChange({ storeName, recordId, operation = 'upsert', payload = null, baseUpdatedAt = null }) {
  const session = state.get('session');
  if (!session || session.mode !== 'cloud' || !dbService.db) return false;
  await dbService.create(STORES.SYNC_QUEUE, {
    storeName, recordId: String(recordId), operation, payload,
    baseUpdatedAt: baseUpdatedAt || payload?.updatedAt || new Date().toISOString(),
    status: 'pending', attempts: 0, lastError: ''
  });
  await refreshSyncBadge();
  return true;
}

export async function checkSyncReadiness() {
  const fb = await checkFirebaseConfig();
  const session = state.get('session');
  const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
  if (!fb.configured) return { ready: false, reason: 'FIREBASE_NOT_CONFIGURED' };
  if (!session || session.mode !== 'cloud') return { ready: false, reason: 'DEMO_MODE_ISOLATED' };
  if (!online) return { ready: false, reason: 'OFFLINE' };
  return { ready: true, reason: 'OK' };
}

export async function processSyncQueue() {
  const readiness = await checkSyncReadiness();
  if (!readiness.ready) {
    state.set('syncStatus', readiness.reason === 'OFFLINE' ? 'offline' : 'unconfigured');
    return { synced: 0, conflicts: 0, failed: 0, reason: readiness.reason };
  }
  state.set('syncStatus', 'syncing');
  const officeId = getOfficeId();
  let synced = 0, conflictsCount = 0, failed = 0;
  try {
    const { db, auth, fsMod } = await getFirestoreBundle();
    const { doc, getDoc, setDoc, deleteDoc } = fsMod;
    const currentUser = auth.currentUser;
    if (!currentUser) throw new Error('Firebase session expired. Sign in again to synchronize.');

    const userSnap = await getDoc(doc(db, 'offices', officeId, 'users', currentUser.uid));
    if (userSnap.exists() && userSnap.data()?.status === 'disabled') {
      throw new Error('ACCESS_REVOKED: Your cloud account has been disabled by an Officer.');
    }

    const actionable = (await getPendingQueue()).filter((q) => q.status === 'pending' || q.status === 'failed');
    const existingConflicts = await getConflicts();

    for (const item of actionable) {
      try {
        const remoteRef = doc(db, 'offices', officeId, item.storeName, item.recordId);
        const remoteSnap = await getDoc(remoteRef);
        if (remoteSnap.exists()) {
          const remoteData = remoteSnap.data();
          const remoteUpdated = String(remoteData?.updatedAt || '');
          const baseUpdated = String(item.baseUpdatedAt || '');
          if (remoteUpdated && baseUpdated && remoteUpdated > baseUpdated && remoteData?._lastEditorUid !== currentUser.uid) {
            existingConflicts.push({
              id: `cnf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              queueId: item.id, storeName: item.storeName, recordId: item.recordId,
              operation: item.operation, localPayload: item.payload, remotePayload: remoteData,
              detectedAt: new Date().toISOString()
            });
            await dbService.update(STORES.SYNC_QUEUE, item.id, { status: 'conflict', lastError: 'Newer cloud version detected.' });
            conflictsCount++;
            continue;
          }
        }
        if (item.operation === 'delete') await deleteDoc(remoteRef);
        else await setDoc(remoteRef, { ...(item.payload || {}), _lastEditorUid: currentUser.uid, _syncedAt: new Date().toISOString() }, { merge: true });
        await dbService.remove(STORES.SYNC_QUEUE, item.id);
        synced++;
      } catch (err) {
        failed++;
        await dbService.update(STORES.SYNC_QUEUE, item.id, { status: 'failed', attempts: (Number(item.attempts) || 0) + 1, lastError: err.message });
      }
    }
    await saveConflicts(existingConflicts);
    await saveSyncMeta({ lastSyncAt: new Date().toISOString(), lastError: failed > 0 ? `${failed} item(s) failed to sync.` : '', status: failed > 0 ? 'error' : 'idle' });
    await refreshSyncBadge();
    return { synced, conflicts: conflictsCount, failed, reason: 'OK' };
  } catch (err) {
    await saveSyncMeta({ lastError: err.message, status: 'error' });
    await refreshSyncBadge();
    return { synced, conflicts: conflictsCount, failed: failed + 1, reason: err.message };
  }
}

export async function resolveConflict(conflictId, resolution = 'use_cloud') {
  const conflicts = await getConflicts();
  const item = conflicts.find((c) => c.id === conflictId);
  if (!item) return false;
  if (resolution === 'use_cloud') {
    if (item.remotePayload) {
      const cleaned = { ...item.remotePayload }; delete cleaned._lastEditorUid; delete cleaned._syncedAt;
      await dbService.put(item.storeName, cleaned);
    }
    if (item.queueId) await dbService.remove(STORES.SYNC_QUEUE, item.queueId);
  } else if (resolution === 'keep_local') {
    const readiness = await checkSyncReadiness();
    if (!readiness.ready) throw new Error('Connect to Firebase Cloud Mode before pushing local override.');
    const { db, auth, fsMod } = await getFirestoreBundle();
    const remoteRef = fsMod.doc(db, 'offices', getOfficeId(), item.storeName, item.recordId);
    if (item.operation === 'delete') await fsMod.deleteDoc(remoteRef);
    else await fsMod.setDoc(remoteRef, { ...(item.localPayload || {}), updatedAt: new Date().toISOString(), _lastEditorUid: auth.currentUser?.uid || 'unknown', _syncedAt: new Date().toISOString() });
    if (item.queueId) await dbService.remove(STORES.SYNC_QUEUE, item.queueId);
  }
  await saveConflicts(conflicts.filter((c) => c.id !== conflictId));
  await refreshSyncBadge();
  await logActivity({ action: 'SYNC_CONFLICT_RESOLVED', entityType: item.storeName, entityId: item.recordId, summary: `Resolved sync conflict (${resolution}) for ${item.storeName}/${item.recordId}` });
  return true;
}

export async function uploadCloudSnapshot(snapshot, { label = 'full' } = {}) {
  const readiness = await checkSyncReadiness();
  if (!readiness.ready) throw new Error(readiness.reason);
  const { db, auth, fsMod } = await getFirestoreBundle();
  const snapId = `${label}_${Date.now()}`;
  await fsMod.setDoc(fsMod.doc(db, 'offices', getOfficeId(), 'backups', snapId), {
    id: snapId, label, createdAt: new Date().toISOString(),
    createdBy: auth.currentUser?.email || auth.currentUser?.uid || 'user',
    schemaVersion: snapshot.schemaVersion, payloadJson: JSON.stringify(snapshot)
  });
  await saveSyncMeta({ lastSyncAt: new Date().toISOString(), status: 'idle', lastError: '' });
  return { id: snapId };
}

export async function listCloudSnapshots(label = null) {
  const readiness = await checkSyncReadiness();
  if (!readiness.ready) throw new Error(readiness.reason);
  const { db, fsMod } = await getFirestoreBundle();
  const snap = await fsMod.getDocs(fsMod.collection(db, 'offices', getOfficeId(), 'backups'));
  const items = [];
  snap.forEach((docSnap) => {
    const d = docSnap.data();
    if (!label || d.label === label) items.push({ id: d.id, label: d.label, createdAt: d.createdAt, createdBy: d.createdBy, schemaVersion: d.schemaVersion, payloadJson: d.payloadJson });
  });
  return items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export async function pullLatestFromCloud() {
  const readiness = await checkSyncReadiness();
  if (!readiness.ready) throw new Error(readiness.reason);
  const { db, fsMod } = await getFirestoreBundle();
  const officeId = getOfficeId();
  let pulled = 0, conflicts = 0;
  const existingConflicts = await getConflicts();
  for (const storeName of SYNCABLE_STORES) {
    const snap = await fsMod.getDocs(fsMod.collection(db, 'offices', officeId, storeName));
    for (const d of snap.docs) {
      const cleaned = { ...d.data() }; delete cleaned._lastEditorUid; delete cleaned._syncedAt;
      if (!cleaned.id) cleaned.id = d.id;
      const local = await dbService.get(storeName, cleaned.id);
      if (local && local.updatedAt && cleaned.updatedAt && String(local.updatedAt) > String(cleaned.updatedAt)) {
        existingConflicts.push({ id: `cnf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, queueId: null, storeName, recordId: cleaned.id, operation: 'upsert', localPayload: local, remotePayload: cleaned, detectedAt: new Date().toISOString() });
        conflicts++;
      } else {
        await dbService.put(storeName, cleaned);
        pulled++;
      }
    }
  }
  await saveConflicts(existingConflicts);
  await saveSyncMeta({ lastSyncAt: new Date().toISOString(), status: 'idle', lastError: '' });
  await refreshSyncBadge();
  return { pulled, conflicts };
}

export { SYNCABLE_STORES };
