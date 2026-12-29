/**
 * Authentication & Session Management Service
 * Supports:
 * - Isolated Demo Mode (multi-role local accounts with SHA-256 salted password check)
 * - Firebase Cloud Mode (dynamic ESM loader when firebase/firebase-config.js is present)
 * - Session expiry & activity timeout enforcement
 * - Authenticated user switching
 * - Secure logout with complete DB handle & state teardown
 */
import { dbService, STORES } from './db.js';
import { ensureDemoSeeded } from './seedService.js';
import { logActivity } from './activityService.js';
import { state } from '../core/state.js';
import { eventBus } from '../core/eventBus.js';
import { APP_META, DEFAULT_ROLE_PERMISSIONS, ROLES } from '../core/config.js';
import { hashPassword, sanitizeNamespace } from '../utils/crypto.js';

const SESSION_KEY = 'tapalsetu_active_session_v1';

let _firebaseStatus = null; // cached probe result
let _firebaseApp = null;
let _firebaseAuth = null;
let _expiryTimer = null;

function persistSession(session) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage failure
  }
}

function readPersistedSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function clearPersistedSession() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore
  }
}

export async function checkFirebaseConfig() {
  if (_firebaseStatus) return _firebaseStatus;
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 2500) : null;
    const probe = await fetch('./firebase/firebase-config.js', {
      cache: 'no-store',
      signal: controller ? controller.signal : undefined
    });
    if (timer) clearTimeout(timer);
    const ctype = (probe.headers.get('content-type') || '').toLowerCase();
    if (probe.ok && !ctype.includes('text/html')) {
      const mod = await import('../../firebase/firebase-config.js');
      const cfg = mod?.firebaseConfig;
      if (cfg && cfg.apiKey && cfg.projectId && !String(cfg.apiKey).startsWith('YOUR_')) {
        _firebaseStatus = { configured: true, config: cfg };
        return _firebaseStatus;
      }
    }
  } catch {
    // Expected when firebase/firebase-config.js has not been created yet
  }
  _firebaseStatus = { configured: false, config: null };
  return _firebaseStatus;
}

async function getFirebaseAuthInstance() {
  const status = await checkFirebaseConfig();
  if (!status.configured) {
    throw new Error('FIREBASE_NOT_CONFIGURED');
  }
  if (_firebaseAuth) return _firebaseAuth;

  const [{ initializeApp, getApps }, { getAuth }] = await Promise.all([
    import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js')
  ]);

  _firebaseApp = getApps().length ? getApps()[0] : initializeApp(status.config);
  _firebaseAuth = getAuth(_firebaseApp);
  return _firebaseAuth;
}

async function hydrateWorkspaceAfterAuth(session) {
  await dbService.open(session.accountNamespace);

  // Load office settings & label overrides from this isolated DB
  const officeSetting = await dbService.findOneByIndex(STORES.SETTINGS, 'key', 'officeProfile');
  if (officeSetting?.value) {
    state.setOfficeSettings(officeSetting.value);
  }
  const labelSetting = await dbService.findOneByIndex(STORES.SETTINGS, 'key', 'labelOverrides');
  if (labelSetting?.value) {
    state.setLabelOverrides(labelSetting.value);
  }

  // Load register permissions for the user
  let permissions = DEFAULT_ROLE_PERMISSIONS[session.user.role] || ['dashboard', 'settings'];
  const permRecord = await dbService.findOneByIndex(STORES.REGISTER_PERMISSIONS, 'userId', session.user.id);
  if (permRecord?.registers?.length) {
    permissions = permRecord.registers;
  }

  const enrichedSession = {
    ...session,
    permissions
  };

  state.set('session', enrichedSession);
  persistSession(enrichedSession);
  startSessionExpiryWatcher();
  await refreshNavCounts();
  return enrichedSession;
}

export async function refreshNavCounts() {
  if (!dbService.db) return;
  try {
    const [inwardList, worksheetsCount, outwardCount, filesList, tasksList] = await Promise.all([
      dbService.getAll(STORES.INWARD),
      dbService.count(STORES.WORKSHEETS),
      dbService.count(STORES.OUTWARD),
      dbService.getAll(STORES.FILES),
      dbService.getAll(STORES.TASKS)
    ]);

    const pendingCount = inwardList.filter((r) => r.status !== 'disposed').length;
    const openFilesCount = filesList.filter((f) => f.status !== 'archived' && f.status !== 'closed').length;
    const openTasksCount = tasksList.filter((t) => t.status !== 'completed').length;

    state.setNavCounts({
      inward: inwardList.length,
      worksheets: worksheetsCount,
      outward: outwardCount,
      pending: pendingCount,
      files: openFilesCount,
      tasks: openTasksCount
    });
  } catch (err) {
    console.warn('[AuthService] Failed to refresh nav counts:', err.message);
  }
}

export function startSessionExpiryWatcher() {
  if (_expiryTimer) clearInterval(_expiryTimer);
  _expiryTimer = setInterval(() => {
    const session = state.get('session');
    if (!session) return;
    if (Date.now() > session.expiresAt) {
      logout({ expired: true });
    }
  }, 15000);
}

export async function restoreSession() {
  const saved = readPersistedSession();
  if (!saved) return null;

  if (Date.now() > saved.expiresAt) {
    clearPersistedSession();
    return { expired: true };
  }

  try {
    await dbService.open(saved.accountNamespace);
    if (saved.mode === 'demo') {
      await ensureDemoSeeded(false);
    }
    const session = await hydrateWorkspaceAfterAuth(saved);
    return session;
  } catch (err) {
    console.error('[AuthService] Session restore failed:', err);
    clearPersistedSession();
    return null;
  }
}

export async function loginDemo(identifier, password) {
  await dbService.open('demo');
  await ensureDemoSeeded(false);

  const cleanId = String(identifier || '').trim().toLowerCase();
  const users = await dbService.getAll(STORES.USERS);
  const matched = users.find(
    (u) => u.username.toLowerCase() === cleanId || (u.email && u.email.toLowerCase() === cleanId)
  );

  if (!matched) {
    throw new Error('INVALID_CREDENTIALS');
  }
  if (matched.status === 'disabled') {
    throw new Error('ACCOUNT_DISABLED');
  }

  const candidateHash = await hashPassword(password, matched.salt || 'demo');
  if (candidateHash !== matched.passwordHash) {
    throw new Error('INVALID_CREDENTIALS');
  }

  const officeSetting = await dbService.findOneByIndex(STORES.SETTINGS, 'key', 'officeProfile');
  const timeoutMinutes = Number(officeSetting?.value?.sessionTimeoutMinutes) || APP_META.defaultSessionMinutes;
  const now = Date.now();

  const session = {
    mode: 'demo',
    accountNamespace: 'demo',
    issuedAt: now,
    expiresAt: now + timeoutMinutes * 60 * 1000,
    user: {
      id: matched.id,
      username: matched.username,
      email: matched.email,
      name: matched.name,
      nameGu: matched.nameGu || matched.name,
      branch: matched.branch,
      role: matched.role
    }
  };

  const hydrated = await hydrateWorkspaceAfterAuth(session);
  await logActivity({
    action: 'LOGIN',
    entityType: 'session',
    entityId: matched.id,
    summary: `Signed in to Demo Mode as ${matched.name} (${matched.role})`
  });
  return hydrated;
}

export async function loginCloud(email, password) {
  const auth = await getFirebaseAuthInstance();
  const { signInWithEmailAndPassword } = await import(
    'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js'
  );

  const cred = await signInWithEmailAndPassword(auth, String(email).trim(), password);
  const fbUser = cred.user;
  const namespace = sanitizeNamespace(`fb_${fbUser.uid}`);

  await dbService.open(namespace);

  // Ensure a local user profile exists inside this isolated account DB (never mixed with Demo DB)
  let localUser = await dbService.get(STORES.USERS, fbUser.uid);
  if (!localUser) {
    localUser = await dbService.put(STORES.USERS, {
      id: fbUser.uid,
      username: fbUser.email?.split('@')[0] || 'user',
      email: fbUser.email || '',
      name: fbUser.displayName || fbUser.email || 'Officer',
      nameGu: fbUser.displayName || fbUser.email || 'અધિકારી',
      branch: 'Office Administration',
      role: ROLES.OFFICER,
      status: 'active'
    });
  }

  const now = Date.now();
  const session = {
    mode: 'cloud',
    accountNamespace: namespace,
    issuedAt: now,
    expiresAt: now + APP_META.defaultSessionMinutes * 60 * 1000,
    user: {
      id: localUser.id,
      username: localUser.username,
      email: localUser.email,
      name: localUser.name,
      nameGu: localUser.nameGu || localUser.name,
      branch: localUser.branch,
      role: localUser.role
    }
  };

  const hydrated = await hydrateWorkspaceAfterAuth(session);
  await logActivity({
    action: 'LOGIN_CLOUD',
    entityType: 'session',
    entityId: localUser.id,
    summary: `Signed in via Firebase Cloud as ${localUser.email}`
  });
  return hydrated;
}

export async function switchUser({ mode, identifier, password }) {
  if (mode === 'cloud') {
    return loginCloud(identifier, password);
  }
  return loginDemo(identifier, password);
}

export async function updateCurrentUserProfile({ name, nameGu, branch }) {
  const session = state.get('session');
  if (!session) throw new Error('No active session.');

  const updatedUser = await dbService.update(STORES.USERS, session.user.id, {
    name: String(name || '').trim(),
    nameGu: String(nameGu || name || '').trim(),
    branch: String(branch || '').trim()
  });

  const nextSession = {
    ...session,
    user: {
      ...session.user,
      name: updatedUser.name,
      nameGu: updatedUser.nameGu,
      branch: updatedUser.branch
    }
  };

  state.set('session', nextSession);
  persistSession(nextSession);

  await logActivity({
    action: 'PROFILE_UPDATED',
    entityType: 'users',
    entityId: updatedUser.id,
    summary: `Updated profile details for ${updatedUser.name}`
  });

  return nextSession;
}

export async function logout({ expired = false } = {}) {
  const current = state.get('session');
  if (current && dbService.db) {
    await logActivity({
      action: expired ? 'SESSION_EXPIRED' : 'LOGOUT',
      entityType: 'session',
      entityId: current.user.id,
      summary: expired ? 'Session automatically expired.' : 'User signed out securely.'
    });
  }

  if (current?.mode === 'cloud' && _firebaseAuth) {
    try {
      const { signOut } = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js');
      await signOut(_firebaseAuth);
    } catch (err) {
      console.warn('[AuthService] Firebase signOut warning:', err.message);
    }
  }

  if (_expiryTimer) {
    clearInterval(_expiryTimer);
    _expiryTimer = null;
  }

  clearPersistedSession();
  dbService.close();
  state.set('session', null);
  eventBus.emit('auth:loggedOut', { expired });
}

export function hasPermission(registerId) {
  const session = state.get('session');
  if (!session) return false;
  if (session.user?.role === ROLES.OFFICER) return true;
  return Array.isArray(session.permissions) && session.permissions.includes(registerId);
}

export function getDemoAccountHints() {
  return [
    { username: 'officer', role: ROLES.OFFICER, nameEn: 'Rajeshkumar Patel', nameGu: 'રાજેશકુમાર પટેલ', descEn: 'Full Access (Officer)', descGu: 'સંપૂર્ણ પ્રવેશ (અધિકારી)' },
    { username: 'clerk', role: ROLES.REGISTRY_CLERK, nameEn: 'Meenaben Desai', nameGu: 'મીનાબેન દેસાઈ', descEn: 'Inward, Outward & Pending', descGu: 'આવક, જાવક અને પડતર' },
    { username: 'employee', role: ROLES.BRANCH_EMPLOYEE, nameEn: 'Kiranbhai Solanki', nameGu: 'કિરણભાઈ સોલંકી', descEn: 'Branch Worksheets & Files', descGu: 'શાખા વર્કશીટ અને ફાઈલો' }
  ];
}
