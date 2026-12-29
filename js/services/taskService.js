/**
 * Complete Task Manager Service
 */
import { dbService, STORES } from './db.js';
import { logActivity } from './activityService.js';
import { refreshNavCounts } from './authService.js';
import { enqueueSyncChange, listCloudSnapshots, uploadCloudSnapshot } from './syncService.js';
import { triggerJsonDownload } from './backupService.js';
import { state } from '../core/state.js';
import { generateId } from '../utils/crypto.js';
import { toISODate } from '../utils/date.js';

export const DEFAULT_TASK_CATEGORIES = ['Office Work', 'File', 'Meeting', 'Reminder', 'Personal', 'Other'];
export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'];
export const TASK_STATUSES = ['pending', 'in_progress', 'completed'];
export const REPEAT_FREQUENCIES = ['none', 'daily', 'weekly', 'monthly'];

export function isTaskOverdue(task) {
  if (!task || task.status === 'completed' || !task.dueDate) return false;
  return task.dueDate < toISODate(new Date());
}

export function computeNextDueDate(dateStr, frequency) {
  const base = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? new Date(`${dateStr}T00:00:00`) : new Date();
  if (frequency === 'daily') base.setDate(base.getDate() + 1);
  else if (frequency === 'weekly') base.setDate(base.getDate() + 7);
  else if (frequency === 'monthly') base.setMonth(base.getMonth() + 1);
  else return '';
  return toISODate(base);
}

export async function getTaskCategories() {
  const allCats = await dbService.queryByIndex(STORES.CATEGORIES, 'scope', 'task');
  if (!allCats.length) {
    return DEFAULT_TASK_CATEGORIES.map((name) => ({
      id: `cat_task_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      code: `task_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      nameEn: name, nameGu: name, scope: 'task'
    }));
  }
  return allCats;
}

export async function addTaskCategory(nameEn, nameGu = '') {
  const clean = String(nameEn || '').trim();
  if (!clean) throw new Error('Category name is required.');
  const code = `task_${clean.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
  if (await dbService.findOneByIndex(STORES.CATEGORIES, 'code', code)) throw new Error('A task category with that name already exists.');
  const created = await dbService.create(STORES.CATEGORIES, { code, nameEn: clean, nameGu: String(nameGu || clean).trim(), scope: 'task' });
  await enqueueSyncChange({ storeName: STORES.CATEGORIES, recordId: created.id, operation: 'upsert', payload: created });
  return created;
}

export async function deleteTaskCategory(id) {
  const existing = await dbService.get(STORES.CATEGORIES, id);
  await dbService.remove(STORES.CATEGORIES, id);
  if (existing) await enqueueSyncChange({ storeName: STORES.CATEGORIES, recordId: id, operation: 'delete', baseUpdatedAt: existing.updatedAt });
  return true;
}

export async function createTask(payload) {
  const session = state.get('session');
  const users = await dbService.getAll(STORES.USERS);
  const assignee = users.find((u) => u.id === payload.assignedUserId) || session?.user || null;
  const repeatFrequency = payload.repeatFrequency || 'none';
  const record = await dbService.create(STORES.TASKS, {
    title: String(payload.title || '').trim(), description: String(payload.description || '').trim(),
    category: payload.category || 'Office Work', priority: payload.priority || 'medium',
    dueDate: payload.dueDate || '', dueTime: payload.dueTime || '',
    assignedUserId: assignee?.id || '', assignedUserName: assignee?.name || '',
    repeatFrequency, seriesId: repeatFrequency !== 'none' ? generateId('ser') : '',
    nextOccurrenceGenerated: false, reminderNote: String(payload.reminderNote || '').trim(),
    status: payload.status || 'pending'
  });
  await enqueueSyncChange({ storeName: STORES.TASKS, recordId: record.id, operation: 'upsert', payload: record });
  await logActivity({ action: 'TASK_CREATED', entityType: 'tasks', entityId: record.id, summary: `Created task "${record.title}" (${record.priority})` });
  await refreshNavCounts();
  return record;
}

export async function updateTask(id, payload) {
  const existing = await dbService.get(STORES.TASKS, id);
  if (!existing) throw new Error('Task not found.');
  const users = await dbService.getAll(STORES.USERS);
  const assigneeId = payload.assignedUserId ?? existing.assignedUserId;
  const assignee = users.find((u) => u.id === assigneeId);
  const nextFreq = payload.repeatFrequency ?? existing.repeatFrequency ?? 'none';
  const updated = await dbService.update(STORES.TASKS, id, {
    title: (payload.title ?? existing.title).trim(),
    description: (payload.description ?? existing.description ?? '').trim(),
    category: payload.category ?? existing.category, priority: payload.priority ?? existing.priority,
    dueDate: payload.dueDate ?? existing.dueDate, dueTime: payload.dueTime ?? existing.dueTime,
    assignedUserId: assignee?.id ?? assigneeId, assignedUserName: assignee?.name ?? existing.assignedUserName,
    repeatFrequency: nextFreq, seriesId: nextFreq !== 'none' ? (existing.seriesId || generateId('ser')) : '',
    reminderNote: (payload.reminderNote ?? existing.reminderNote ?? '').trim(), status: payload.status ?? existing.status
  });
  await enqueueSyncChange({ storeName: STORES.TASKS, recordId: id, operation: 'upsert', payload: updated, baseUpdatedAt: existing.updatedAt });
  await logActivity({ action: 'TASK_UPDATED', entityType: 'tasks', entityId: id, summary: `Updated task "${updated.title}"` });
  await refreshNavCounts();
  return updated;
}

export async function disableTaskRecurring(id) {
  const existing = await dbService.get(STORES.TASKS, id);
  if (!existing) throw new Error('Task not found.');
  const updated = await dbService.update(STORES.TASKS, id, { repeatFrequency: 'none' });
  await enqueueSyncChange({ storeName: STORES.TASKS, recordId: id, operation: 'upsert', payload: updated, baseUpdatedAt: existing.updatedAt });
  await logActivity({ action: 'TASK_RECURRING_DISABLED', entityType: 'tasks', entityId: id, summary: `Disabled recurring schedule on "${existing.title}"` });
  return updated;
}

export async function completeTask(id) {
  const existing = await dbService.get(STORES.TASKS, id);
  if (!existing) throw new Error('Task not found.');
  if (existing.status === 'completed') return { task: existing, nextTask: null };
  const completedTask = await dbService.update(STORES.TASKS, id, { status: 'completed', completedAt: new Date().toISOString() });
  let nextTask = null;
  const freq = existing.repeatFrequency || 'none';
  if (freq !== 'none' && !existing.nextOccurrenceGenerated) {
    const nextDueDate = computeNextDueDate(existing.dueDate || toISODate(new Date()), freq);
    const seriesId = existing.seriesId || existing.id;
    const allTasks = await dbService.getAll(STORES.TASKS);
    const alreadyExists = allTasks.some((t) => (t.seriesId === seriesId || t.parentTaskId === existing.id) && t.dueDate === nextDueDate && t.status !== 'completed');
    if (!alreadyExists && nextDueDate) {
      nextTask = await dbService.create(STORES.TASKS, {
        title: existing.title, description: existing.description || '', category: existing.category || 'Office Work',
        priority: existing.priority || 'medium', dueDate: nextDueDate, dueTime: existing.dueTime || '',
        assignedUserId: existing.assignedUserId || '', assignedUserName: existing.assignedUserName || '',
        repeatFrequency: freq, seriesId, parentTaskId: existing.id, nextOccurrenceGenerated: false,
        reminderNote: existing.reminderNote || '', status: 'pending'
      });
      await dbService.update(STORES.TASKS, id, { seriesId, nextOccurrenceGenerated: true });
      await enqueueSyncChange({ storeName: STORES.TASKS, recordId: nextTask.id, operation: 'upsert', payload: nextTask });
    }
  }
  await enqueueSyncChange({ storeName: STORES.TASKS, recordId: id, operation: 'upsert', payload: completedTask, baseUpdatedAt: existing.updatedAt });
  await logActivity({ action: 'TASK_COMPLETED', entityType: 'tasks', entityId: id, summary: `Completed task "${existing.title}"${nextTask ? ` (next occurrence scheduled for ${nextTask.dueDate})` : ''}` });
  await refreshNavCounts();
  return { task: completedTask, nextTask };
}

export async function deleteTask(id) {
  const existing = await dbService.get(STORES.TASKS, id);
  if (!existing) throw new Error('Task not found.');
  await dbService.remove(STORES.TASKS, id);
  await enqueueSyncChange({ storeName: STORES.TASKS, recordId: id, operation: 'delete', baseUpdatedAt: existing.updatedAt });
  await logActivity({ action: 'TASK_DELETED', entityType: 'tasks', entityId: id, summary: `Deleted task "${existing.title}"` });
  await refreshNavCounts();
  return true;
}

export async function clearCompletedTasks() {
  const completed = (await dbService.getAll(STORES.TASKS)).filter((t) => t.status === 'completed');
  for (const t of completed) {
    await dbService.remove(STORES.TASKS, t.id);
    await enqueueSyncChange({ storeName: STORES.TASKS, recordId: t.id, operation: 'delete', baseUpdatedAt: t.updatedAt });
  }
  await logActivity({ action: 'TASKS_CLEARED_COMPLETED', entityType: 'tasks', entityId: 'bulk', summary: `Cleared ${completed.length} completed task(s).` });
  await refreshNavCounts();
  return completed.length;
}

export async function exportTasksBackup() {
  const tasks = await dbService.getAll(STORES.TASKS);
  const categories = await getTaskCategories();
  const backup = { appName: 'TapalSetu', backupType: 'tasks', schemaVersion: 2, exportedAt: new Date().toISOString(), counts: { tasks: tasks.length, categories: categories.length }, tasks, categories };
  triggerJsonDownload(backup, `TapalSetu_Tasks_Backup_${new Date().toISOString().slice(0, 10)}.json`);
  return backup;
}

export async function restoreTasksBackup(data, { mode = 'merge' } = {}) {
  if (!data || data.appName !== 'TapalSetu' || data.backupType !== 'tasks' || !Array.isArray(data.tasks)) throw new Error('Invalid TapalSetu Task backup file.');
  let added = 0, skipped = 0;
  if (mode === 'replace') {
    await dbService.clearStore(STORES.TASKS);
    for (const t of data.tasks) { await dbService.put(STORES.TASKS, t); added++; }
  } else {
    const idSet = new Set((await dbService.getAll(STORES.TASKS)).map((t) => t.id));
    for (const t of data.tasks) { if (t.id && idSet.has(t.id)) { skipped++; continue; } await dbService.put(STORES.TASKS, t); added++; }
  }
  if (Array.isArray(data.categories)) {
    for (const c of data.categories) {
      if (!(c.code && await dbService.findOneByIndex(STORES.CATEGORIES, 'code', c.code))) await dbService.put(STORES.CATEGORIES, { ...c, scope: 'task' });
    }
  }
  await refreshNavCounts();
  return { added, skipped };
}

export async function uploadTasksCloudBackup() {
  const tasks = await dbService.getAll(STORES.TASKS);
  const categories = await getTaskCategories();
  return uploadCloudSnapshot({ appName: 'TapalSetu', backupType: 'tasks', schemaVersion: 2, exportedAt: new Date().toISOString(), tasks, categories }, { label: 'tasks' });
}

export async function listTasksCloudBackups() { return listCloudSnapshots('tasks'); }
