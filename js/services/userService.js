/**
 * Complete User Administration & Register Permission Service
 */
import { dbService, STORES } from './db.js';
import { state } from '../core/state.js';
import { ALL_REGISTERS, DEFAULT_ROLE_PERMISSIONS, ROLES } from '../core/config.js';
import { generateId, hashPassword } from '../utils/crypto.js';
import { logActivity } from './activityService.js';
import { enqueueSyncChange } from './syncService.js';

function requireOfficer() {
  const session = state.get('session');
  if (!session || session.user?.role !== ROLES.OFFICER) throw new Error('PERMISSION_DENIED: Only Officers / Administrators can manage user accounts.');
  return session;
}

export async function getAllUsersWithPermissions() {
  const [users, perms] = await Promise.all([dbService.getAll(STORES.USERS), dbService.getAll(STORES.REGISTER_PERMISSIONS)]);
  const permMap = new Map(perms.map((p) => [p.userId, p]));
  return users.map((u) => {
    const p = permMap.get(u.id);
    return { ...u, accessMode: p?.accessMode || (u.role === ROLES.OFFICER ? 'full' : 'selective'), registers: p?.registers || DEFAULT_ROLE_PERMISSIONS[u.role] || ['dashboard', 'settings'] };
  });
}

export async function createUserAccount(payload) {
  requireOfficer();
  const username = String(payload.username || '').trim().toLowerCase();
  if (!username) throw new Error('Username is required.');
  if (await dbService.findOneByIndex(STORES.USERS, 'username', username)) throw new Error(`Username "${username}" already exists.`);
  const role = payload.role || ROLES.BRANCH_EMPLOYEE;
  const salt = generateId('slt');
  const rawPass = String(payload.password || 'demo123');
  if (rawPass.length < 4) throw new Error('Password must be at least 4 characters.');
  const user = await dbService.create(STORES.USERS, {
    username, email: String(payload.email || `${username}@tapalsetu.local`).trim().toLowerCase(),
    name: String(payload.name || '').trim(), nameGu: String(payload.nameGu || payload.name || '').trim(),
    branch: String(payload.branch || 'Establishment Branch').trim(), role,
    status: payload.status === 'disabled' ? 'disabled' : 'active', salt, passwordHash: await hashPassword(rawPass, salt)
  });
  const accessMode = payload.accessMode || (role === ROLES.OFFICER ? 'full' : 'selective');
  const registers = accessMode === 'full' ? [...ALL_REGISTERS] : (Array.isArray(payload.registers) && payload.registers.length ? payload.registers : [...(DEFAULT_ROLE_PERMISSIONS[role] || ['dashboard', 'settings'])]);
  const permRec = await dbService.put(STORES.REGISTER_PERMISSIONS, { id: `prm_${user.id}`, userId: user.id, accessMode, registers });
  await enqueueSyncChange({ storeName: STORES.USERS, recordId: user.id, operation: 'upsert', payload: { ...user, passwordHash: undefined, salt: undefined } });
  await enqueueSyncChange({ storeName: STORES.REGISTER_PERMISSIONS, recordId: permRec.id, operation: 'upsert', payload: permRec });
  await logActivity({ action: 'USER_CREATED', entityType: 'users', entityId: user.id, summary: `Created user account "${user.username}" (${user.role})` });
  return user;
}

export async function updateUserAccount(userId, payload) {
  const session = requireOfficer();
  const existing = await dbService.get(STORES.USERS, userId);
  if (!existing) throw new Error('User not found.');
  const nextRole = payload.role || existing.role;
  const nextStatus = payload.status || existing.status || 'active';
  if (existing.role === ROLES.OFFICER && (nextRole !== ROLES.OFFICER || nextStatus === 'disabled')) {
    const otherActiveOfficers = (await dbService.getAll(STORES.USERS)).filter((u) => u.id !== userId && u.role === ROLES.OFFICER && u.status !== 'disabled');
    if (otherActiveOfficers.length === 0) throw new Error('SAFEGUARD: Cannot disable or demote the last active Officer account.');
  }
  const updated = await dbService.update(STORES.USERS, userId, {
    name: String(payload.name ?? existing.name).trim(), nameGu: String(payload.nameGu ?? existing.nameGu ?? existing.name).trim(),
    email: String(payload.email ?? existing.email ?? '').trim().toLowerCase(), branch: String(payload.branch ?? existing.branch ?? '').trim(),
    role: nextRole, status: nextStatus
  });
  const accessMode = payload.accessMode || (nextRole === ROLES.OFFICER ? 'full' : 'selective');
  const registers = accessMode === 'full' ? [...ALL_REGISTERS] : (Array.isArray(payload.registers) ? payload.registers : [...(DEFAULT_ROLE_PERMISSIONS[nextRole] || ['dashboard', 'settings'])]);
  const existingPerm = await dbService.findOneByIndex(STORES.REGISTER_PERMISSIONS, 'userId', userId);
  const permRec = await dbService.put(STORES.REGISTER_PERMISSIONS, { id: existingPerm?.id || `prm_${userId}`, userId, accessMode, registers });
  await enqueueSyncChange({ storeName: STORES.USERS, recordId: userId, operation: 'upsert', payload: { ...updated, passwordHash: undefined, salt: undefined }, baseUpdatedAt: existing.updatedAt });
  await enqueueSyncChange({ storeName: STORES.REGISTER_PERMISSIONS, recordId: permRec.id, operation: 'upsert', payload: permRec });
  if (session.user.id === userId) {
    state.set('session', { ...session, permissions: registers, user: { ...session.user, name: updated.name, nameGu: updated.nameGu, branch: updated.branch, role: updated.role } });
  }
  await logActivity({ action: 'USER_UPDATED', entityType: 'users', entityId: userId, summary: `Updated user "${updated.username}" (${updated.role}, ${updated.status})` });
  return updated;
}

export async function resetUserPassword(userId, newPassword) {
  requireOfficer();
  const existing = await dbService.get(STORES.USERS, userId);
  if (!existing) throw new Error('User not found.');
  const cleanPass = String(newPassword || '');
  if (cleanPass.length < 4) throw new Error('Password must be at least 4 characters.');
  const salt = generateId('slt');
  await dbService.update(STORES.USERS, userId, { salt, passwordHash: await hashPassword(cleanPass, salt) });
  await logActivity({ action: 'USER_PASSWORD_RESET', entityType: 'users', entityId: userId, summary: `Reset password for "${existing.username}"` });
  return true;
}

export async function deleteUserAccount(userId) {
  const session = requireOfficer();
  if (session.user.id === userId) throw new Error('SAFEGUARD: You cannot delete the currently signed-in account.');
  const existing = await dbService.get(STORES.USERS, userId);
  if (!existing) throw new Error('User not found.');
  if (existing.role === ROLES.OFFICER && existing.status !== 'disabled') {
    const remainingOfficers = (await dbService.getAll(STORES.USERS)).filter((u) => u.id !== userId && u.role === ROLES.OFFICER && u.status !== 'disabled');
    if (remainingOfficers.length === 0) throw new Error('SAFEGUARD: Cannot delete the last active Officer account.');
  }
  await dbService.remove(STORES.USERS, userId);
  const perm = await dbService.findOneByIndex(STORES.REGISTER_PERMISSIONS, 'userId', userId);
  if (perm) { await dbService.remove(STORES.REGISTER_PERMISSIONS, perm.id); await enqueueSyncChange({ storeName: STORES.REGISTER_PERMISSIONS, recordId: perm.id, operation: 'delete', baseUpdatedAt: perm.updatedAt }); }
  await enqueueSyncChange({ storeName: STORES.USERS, recordId: userId, operation: 'delete', baseUpdatedAt: existing.updatedAt });
  await logActivity({ action: 'USER_DELETED', entityType: 'users', entityId: userId, summary: `Deleted user "${existing.username}"` });
  return true;
}
