/**
 * Audit Trail / Activity Logging Service
 */
import { dbService, STORES } from './db.js';
import { state } from '../core/state.js';

export async function logActivity({ action, entityType, entityId = '', summary = '', metadata = {} }) {
  try {
    const session = state.get('session');
    await dbService.create(STORES.ACTIVITY_LOGS, {
      action,
      entityType,
      entityId,
      summary,
      metadata,
      actorId: session?.user?.id || 'system',
      actorName: session?.user?.name || 'System',
      actorRole: session?.user?.role || 'system'
    });
  } catch (err) {
    console.warn('[ActivityService] Could not record audit log:', err.message);
  }
}
