/**
 * Complete Correspondence, Workflow, Disposal, Online Files & Global Search Service
 * Enforces role & branch authorization rules directly inside the service layer.
 */
import { dbService, STORES } from './db.js';
import { allocateNextNumber, generateTrackingCode } from './numberingService.js';
import { logActivity } from './activityService.js';
import { hasPermission, refreshNavCounts } from './authService.js';
import { enqueueSyncChange } from './syncService.js';
import { state } from '../core/state.js';
import { ROLES } from '../core/config.js';
import { toISODate } from '../utils/date.js';

export const RECEIVING_METHODS = ['Post', 'By hand', 'Courier', 'Email', 'Speed Post'];
export const DISPATCH_METHODS = ['By hand', 'RPAD', 'Speed Post', 'Email', 'E-Sarkar'];
export const CATEGORIES = ['general', 'rti', 'mp_mla', 'resolution', 'court', 'government'];
export const PRIORITIES = ['normal', 'important', 'urgent'];
export const FILE_STATUSES = ['open', 'pending', 'closed', 'archived'];

function requireSession() {
  const session = state.get('session');
  if (!session?.user) throw new Error('AUTH_REQUIRED');
  return session;
}

function isOfficer(session) {
  return session.user.role === ROLES.OFFICER;
}

function isClerk(session) {
  return session.user.role === ROLES.REGISTRY_CLERK;
}

function canModifyInwardRecord(session, record) {
  if (isOfficer(session)) return true;
  if (isClerk(session) && record.status === 'registered') return true;
  if (session.user.role === ROLES.BRANCH_EMPLOYEE) {
    return record.assignedTo === session.user.id;
  }
  return false;
}

export function canViewFileNumber(record, session = state.get('session')) {
  if (!record || !session?.user) return false;
  if (session.user.role === ROLES.OFFICER) return true;
  if (record.assignedTo && record.assignedTo === session.user.id) return true;
  if (record.receivedById && record.receivedById === session.user.id) return true;
  if (record.registeredById && record.registeredById === session.user.id && record.status === 'registered') return true;
  return false;
}

export async function getActiveStaffList() {
  const users = await dbService.getAll(STORES.USERS);
  return users.filter((u) => u.status !== 'disabled');
}

export async function resolveFileReference(fileId, fileNumber) {
  if (fileId) {
    const found = await dbService.get(STORES.FILES, fileId);
    if (found) return { fileId: found.id, fileNumber: found.fileNumber };
  }
  if (fileNumber && String(fileNumber).trim()) {
    const trimmed = String(fileNumber).trim();
    const byNum = await dbService.findOneByIndex(STORES.FILES, 'fileNumber', trimmed);
    if (byNum) return { fileId: byNum.id, fileNumber: byNum.fileNumber };
    return { fileId: '', fileNumber: trimmed };
  }
  return { fileId: '', fileNumber: '' };
}

// ===========================================================================
// 1. INWARD REGISTER & FORWARDING WORKFLOW
// ===========================================================================

export async function createInwardRecord(payload) {
  const session = requireSession();
  if (!hasPermission('inward') || (!isOfficer(session) && !isClerk(session))) {
    throw new Error('PERMISSION_DENIED: Only Registry Clerks or Officers can register new inward correspondence.');
  }

  const inwardDate = payload.inwardDate || toISODate(new Date());
  const inwardNumber = payload.inwardNumber?.trim() || await allocateNextNumber('inward', inwardDate);
  const trackingCode = generateTrackingCode(inwardNumber);
  const fileRef = await resolveFileReference(payload.fileId, payload.fileNumber);

  const record = await dbService.create(STORES.INWARD, {
    inwardNumber,
    trackingCode,
    inwardDate,
    senderOutwardNumber: (payload.senderOutwardNumber || '').trim(),
    senderOutwardDate: payload.senderOutwardDate || '',
    senderName: (payload.senderName || '').trim(),
    receivingMethod: payload.receivingMethod || 'Post',
    attachmentCount: Math.max(0, Number(payload.attachmentCount) || 0),
    subject: (payload.subject || '').trim(),
    category: payload.category || 'general',
    priority: payload.priority || 'normal',
    remarks: (payload.remarks || '').trim(),
    status: 'registered',
    branch: session.user.branch || 'Central Registry',
    assignedTo: '',
    assignedName: '',
    fileId: fileRef.fileId,
    fileNumber: fileRef.fileNumber,
    registeredById: session.user.id,
    registeredByName: session.user.name,
    customFields: payload.customFields && typeof payload.customFields === 'object' ? { ...payload.customFields } : {}
  });
  await enqueueSyncChange({ storeName: STORES.INWARD, recordId: record.id, operation: 'upsert', payload: record });

  await dbService.create(STORES.FORWARDING_HISTORY, {
    inwardId: record.id,
    action: 'Registered',
    fromUser: `${session.user.name} (${session.user.role})`,
    toStage: 'Officer Review',
    branch: record.branch,
    remarks: record.remarks || 'Registered in Inward Register; awaiting Officer marking.'
  });

  await logActivity({
    action: 'INWARD_CREATED',
    entityType: 'inward',
    entityId: record.id,
    summary: `Registered inward ${record.inwardNumber}: ${record.subject}`
  });

  await refreshNavCounts();
  return record;
}

export async function updateInwardRecord(id, payload) {
  const session = requireSession();
  const existing = await dbService.get(STORES.INWARD, id);
  if (!existing) throw new Error('Inward record not found.');
  if (!canModifyInwardRecord(session, existing)) {
    throw new Error('PERMISSION_DENIED: You are not authorized to modify another branch\'s correspondence.');
  }

  const fileRef = await resolveFileReference(payload.fileId, payload.fileNumber);
  const updated = await dbService.update(STORES.INWARD, id, {
    inwardDate: payload.inwardDate || existing.inwardDate,
    senderOutwardNumber: (payload.senderOutwardNumber ?? existing.senderOutwardNumber).trim(),
    senderOutwardDate: payload.senderOutwardDate ?? existing.senderOutwardDate,
    senderName: (payload.senderName ?? existing.senderName).trim(),
    receivingMethod: payload.receivingMethod || existing.receivingMethod,
    attachmentCount: Math.max(0, Number(payload.attachmentCount ?? existing.attachmentCount) || 0),
    subject: (payload.subject ?? existing.subject).trim(),
    category: payload.category || existing.category,
    priority: payload.priority || existing.priority,
    remarks: (payload.remarks ?? existing.remarks).trim(),
    fileId: fileRef.fileId,
    fileNumber: fileRef.fileNumber,
    trackingCode: existing.trackingCode || generateTrackingCode(existing.inwardNumber),
    customFields: { ...(existing.customFields || {}), ...(payload.customFields || {}) }
  });
  await enqueueSyncChange({ storeName: STORES.INWARD, recordId: id, operation: 'upsert', payload: updated, baseUpdatedAt: existing.updatedAt });

  await logActivity({
    action: 'INWARD_UPDATED',
    entityType: 'inward',
    entityId: id,
    summary: `Updated inward ${updated.inwardNumber}`
  });
  await refreshNavCounts();
  return updated;
}

export async function deleteInwardRecord(id) {
  const session = requireSession();
  if (!isOfficer(session)) {
    throw new Error('PERMISSION_DENIED: Only Officers can delete inward records.');
  }
  const existing = await dbService.get(STORES.INWARD, id);
  if (!existing) throw new Error('Inward record not found.');

  await dbService.remove(STORES.INWARD, id);
  await enqueueSyncChange({ storeName: STORES.INWARD, recordId: id, operation: 'delete', baseUpdatedAt: existing.updatedAt });
  await logActivity({
    action: 'INWARD_DELETED',
    entityType: 'inward',
    entityId: id,
    summary: `Deleted inward ${existing.inwardNumber}`
  });
  await refreshNavCounts();
  return true;
}

export async function forwardInwardToBranch(id, { branch, assignedTo, instructions }) {
  const session = requireSession();
  if (!isOfficer(session)) {
    throw new Error('PERMISSION_DENIED: Only Officers can forward correspondence to branches.');
  }

  const existing = await dbService.get(STORES.INWARD, id);
  if (!existing) throw new Error('Inward record not found.');
  if (existing.status === 'disposed') throw new Error('Cannot forward an already disposed record.');

  const assignee = assignedTo ? await dbService.get(STORES.USERS, assignedTo) : null;
  if (!assignee) throw new Error('Please select a valid responsible employee.');

  const targetBranch = (branch || assignee.branch || '').trim();
  const updated = await dbService.update(STORES.INWARD, id, {
    branch: targetBranch,
    assignedTo: assignee.id,
    assignedName: assignee.name,
    status: 'forwarded',
    forwardingInstructions: (instructions || '').trim()
  });
  await enqueueSyncChange({ storeName: STORES.INWARD, recordId: id, operation: 'upsert', payload: updated, baseUpdatedAt: existing.updatedAt });

  await dbService.create(STORES.FORWARDING_HISTORY, {
    inwardId: id,
    action: 'Forwarded to Branch',
    fromUser: `${session.user.name} (Officer)`,
    toStage: `${assignee.name} (${targetBranch})`,
    branch: targetBranch,
    remarks: (instructions || '').trim() || `Forwarded to ${assignee.name}`
  });

  await logActivity({
    action: 'INWARD_FORWARDED',
    entityType: 'inward',
    entityId: id,
    summary: `Forwarded ${existing.inwardNumber} to ${assignee.name} (${targetBranch})`
  });
  await refreshNavCounts();
  return updated;
}

export async function receiveAssignedInward(id, { remarks = '' } = {}) {
  const session = requireSession();
  const existing = await dbService.get(STORES.INWARD, id);
  if (!existing) throw new Error('Inward record not found.');
  if (existing.status === 'disposed') throw new Error('Record is already disposed.');

  const isAssignee = existing.assignedTo === session.user.id;
  if (!isAssignee && !isOfficer(session)) {
    throw new Error('PERMISSION_DENIED: Only the assigned branch employee can receive this correspondence.');
  }

  const updated = await dbService.update(STORES.INWARD, id, {
    status: 'received',
    receivedAt: new Date().toISOString(),
    receivedById: session.user.id,
    receivedByName: session.user.name
  });
  await enqueueSyncChange({ storeName: STORES.INWARD, recordId: id, operation: 'upsert', payload: updated, baseUpdatedAt: existing.updatedAt });

  await dbService.create(STORES.FORWARDING_HISTORY, {
    inwardId: id,
    action: 'Received by Branch',
    fromUser: `${session.user.name} (${session.user.role})`,
    toStage: 'Branch Processing',
    branch: existing.branch,
    remarks: remarks.trim() || 'Correspondence acknowledged and received at branch desk.'
  });

  await logActivity({
    action: 'INWARD_RECEIVED',
    entityType: 'inward',
    entityId: id,
    summary: `${session.user.name} received ${existing.inwardNumber}`
  });
  await refreshNavCounts();
  return updated;
}

export async function updateInwardProcessing(id, { status, remarks = '' }) {
  const session = requireSession();
  const existing = await dbService.get(STORES.INWARD, id);
  if (!existing) throw new Error('Inward record not found.');
  if (!canModifyInwardRecord(session, existing)) {
    throw new Error('PERMISSION_DENIED: Cannot update status of another branch\'s correspondence.');
  }

  const updated = await dbService.update(STORES.INWARD, id, {
    status,
    remarks: remarks.trim() ? remarks.trim() : existing.remarks
  });
  await enqueueSyncChange({ storeName: STORES.INWARD, recordId: id, operation: 'upsert', payload: updated, baseUpdatedAt: existing.updatedAt });

  await dbService.create(STORES.FORWARDING_HISTORY, {
    inwardId: id,
    action: `Status → ${status}`,
    fromUser: `${session.user.name} (${session.user.role})`,
    toStage: status,
    branch: existing.branch,
    remarks: remarks.trim() || `Processing status updated to ${status}.`
  });

  await logActivity({
    action: 'INWARD_STATUS_UPDATED',
    entityType: 'inward',
    entityId: id,
    summary: `Updated ${existing.inwardNumber} status to ${status}`
  });
  await refreshNavCounts();
  return updated;
}

// ===========================================================================
// 2. WORKSHEET REGISTER
// ===========================================================================

export async function createWorksheetRecord(payload) {
  const session = requireSession();
  if (!hasPermission('worksheets')) {
    throw new Error('PERMISSION_DENIED: You do not have access to Worksheet Register.');
  }

  let linkedInward = null;
  if (payload.inwardId) {
    linkedInward = await dbService.get(STORES.INWARD, payload.inwardId);
    if (linkedInward && !isOfficer(session) && linkedInward.assignedTo && linkedInward.assignedTo !== session.user.id) {
      throw new Error('PERMISSION_DENIED: Cannot create worksheet for another employee\'s assigned correspondence.');
    }
  }

  const worksheetDate = payload.worksheetDate || toISODate(new Date());
  const worksheetNumber = payload.worksheetNumber?.trim() || await allocateNextNumber('worksheet', worksheetDate);
  const fileRef = await resolveFileReference(
    payload.fileId || linkedInward?.fileId,
    payload.fileNumber || linkedInward?.fileNumber
  );

  const record = await dbService.create(STORES.WORKSHEETS, {
    worksheetNumber,
    worksheetDate,
    branch: (payload.branch || linkedInward?.branch || session.user.branch || '').trim(),
    senderOutwardNumber: (payload.senderOutwardNumber || linkedInward?.senderOutwardNumber || '').trim(),
    senderOutwardDate: payload.senderOutwardDate || linkedInward?.senderOutwardDate || '',
    senderName: (payload.senderName || linkedInward?.senderName || '').trim(),
    inwardId: linkedInward?.id || '',
    inwardNumber: (payload.inwardNumber || linkedInward?.inwardNumber || '').trim(),
    inwardDate: payload.inwardDate || linkedInward?.inwardDate || '',
    subject: (payload.subject || linkedInward?.subject || '').trim(),
    category: payload.category || linkedInward?.category || 'general',
    status: payload.status || 'in_progress',
    fileId: fileRef.fileId,
    fileNumber: fileRef.fileNumber,
    remarks: (payload.remarks || '').trim(),
    createdById: session.user.id,
    createdByName: session.user.name
  });
  await enqueueSyncChange({ storeName: STORES.WORKSHEETS, recordId: record.id, operation: 'upsert', payload: record });

  if (linkedInward && linkedInward.status !== 'disposed') {
    const inwUpd = await dbService.update(STORES.INWARD, linkedInward.id, {
      status: record.status === 'completed' ? 'disposed' : 'in_process',
      worksheetId: record.id,
      worksheetNumber: record.worksheetNumber,
      fileId: fileRef.fileId || linkedInward.fileId,
      fileNumber: fileRef.fileNumber || linkedInward.fileNumber
    });
    await enqueueSyncChange({ storeName: STORES.INWARD, recordId: linkedInward.id, operation: 'upsert', payload: inwUpd, baseUpdatedAt: linkedInward.updatedAt });
    await dbService.create(STORES.FORWARDING_HISTORY, {
      inwardId: linkedInward.id,
      action: 'Worksheet Created',
      fromUser: `${session.user.name} (${session.user.role})`,
      toStage: `Worksheet ${worksheetNumber}`,
      branch: record.branch,
      remarks: record.remarks || `Worksheet ${worksheetNumber} created for processing.`
    });
  }

  await logActivity({
    action: 'WORKSHEET_CREATED',
    entityType: 'worksheets',
    entityId: record.id,
    summary: `Created worksheet ${record.worksheetNumber}`
  });
  await refreshNavCounts();
  return record;
}

export async function updateWorksheetRecord(id, payload) {
  const session = requireSession();
  if (!hasPermission('worksheets')) throw new Error('PERMISSION_DENIED');
  const existing = await dbService.get(STORES.WORKSHEETS, id);
  if (!existing) throw new Error('Worksheet not found.');
  if (!isOfficer(session) && existing.createdById && existing.createdById !== session.user.id) {
    throw new Error('PERMISSION_DENIED: Cannot edit another employee\'s worksheet.');
  }

  const fileRef = await resolveFileReference(payload.fileId, payload.fileNumber);
  const updated = await dbService.update(STORES.WORKSHEETS, id, {
    worksheetDate: payload.worksheetDate || existing.worksheetDate,
    branch: (payload.branch ?? existing.branch).trim(),
    senderOutwardNumber: (payload.senderOutwardNumber ?? existing.senderOutwardNumber).trim(),
    senderOutwardDate: payload.senderOutwardDate ?? existing.senderOutwardDate,
    senderName: (payload.senderName ?? existing.senderName).trim(),
    inwardNumber: (payload.inwardNumber ?? existing.inwardNumber).trim(),
    inwardDate: payload.inwardDate ?? existing.inwardDate,
    subject: (payload.subject ?? existing.subject).trim(),
    category: payload.category || existing.category,
    status: payload.status || existing.status,
    fileId: fileRef.fileId,
    fileNumber: fileRef.fileNumber,
    remarks: (payload.remarks ?? existing.remarks).trim()
  });
  await enqueueSyncChange({ storeName: STORES.WORKSHEETS, recordId: id, operation: 'upsert', payload: updated, baseUpdatedAt: existing.updatedAt });

  if (existing.inwardId) {
    const parentInw = await dbService.get(STORES.INWARD, existing.inwardId);
    if (parentInw) {
      const nextInwStatus = updated.status === 'completed' ? 'disposed' : parentInw.status;
      const inwPatch = {
        status: nextInwStatus,
        worksheetNumber: updated.worksheetNumber,
        fileId: fileRef.fileId || parentInw.fileId,
        fileNumber: fileRef.fileNumber || parentInw.fileNumber
      };
      const inwUpd = await dbService.update(STORES.INWARD, parentInw.id, inwPatch);
      await enqueueSyncChange({ storeName: STORES.INWARD, recordId: parentInw.id, operation: 'upsert', payload: inwUpd, baseUpdatedAt: parentInw.updatedAt });
      if (updated.status === 'completed' && parentInw.status !== 'disposed') {
        await dbService.create(STORES.FORWARDING_HISTORY, {
          inwardId: parentInw.id,
          action: 'Disposed (Worksheet Completed)',
          fromUser: `${session.user.name} (${session.user.role})`,
          toStage: fileRef.fileNumber ? `File ${fileRef.fileNumber}` : 'Filed',
          branch: updated.branch || parentInw.branch,
          remarks: updated.remarks || `Worksheet ${updated.worksheetNumber} marked completed.`
        });
      }
    }
  }

  await logActivity({
    action: 'WORKSHEET_UPDATED',
    entityType: 'worksheets',
    entityId: id,
    summary: `Updated worksheet ${updated.worksheetNumber}`
  });
  await refreshNavCounts();
  return updated;
}

export async function deleteWorksheetRecord(id) {
  const session = requireSession();
  if (!isOfficer(session)) {
    throw new Error('PERMISSION_DENIED: Only Officers can delete worksheets.');
  }
  const existing = await dbService.get(STORES.WORKSHEETS, id);
  if (!existing) throw new Error('Worksheet not found.');
  await dbService.remove(STORES.WORKSHEETS, id);
  await enqueueSyncChange({ storeName: STORES.WORKSHEETS, recordId: id, operation: 'delete', baseUpdatedAt: existing.updatedAt });
  await logActivity({
    action: 'WORKSHEET_DELETED',
    entityType: 'worksheets',
    entityId: id,
    summary: `Deleted worksheet ${existing.worksheetNumber}`
  });
  await refreshNavCounts();
  return true;
}

// ===========================================================================
// 3. OUTWARD REGISTER
// ===========================================================================

export async function createOutwardRecord(payload) {
  const session = requireSession();
  if (!hasPermission('outward') && !isOfficer(session)) {
    throw new Error('PERMISSION_DENIED: You do not have permission to create outward entries.');
  }

  let linkedInward = null;
  if (payload.relatedInwardId) {
    linkedInward = await dbService.get(STORES.INWARD, payload.relatedInwardId);
  } else if (payload.relatedInwardNumber?.trim()) {
    linkedInward = await dbService.findOneByIndex(STORES.INWARD, 'inwardNumber', payload.relatedInwardNumber.trim());
  }

  const outwardDate = payload.outwardDate || toISODate(new Date());
  const outwardNumber = payload.outwardNumber?.trim() || await allocateNextNumber('outward', outwardDate);
  const fileRef = await resolveFileReference(
    payload.fileId || linkedInward?.fileId,
    payload.fileNumber || linkedInward?.fileNumber
  );

  const record = await dbService.create(STORES.OUTWARD, {
    outwardNumber,
    outwardDate,
    recipientName: (payload.recipientName || '').trim(),
    subject: (payload.subject || '').trim(),
    dispatchMethod: payload.dispatchMethod || 'By hand',
    relatedInwardId: linkedInward?.id || '',
    relatedInwardNumber: linkedInward?.inwardNumber || (payload.relatedInwardNumber || '').trim(),
    fileId: fileRef.fileId,
    fileNumber: fileRef.fileNumber,
    attachmentCount: Math.max(0, Number(payload.attachmentCount) || 0),
    category: payload.category || linkedInward?.category || 'general',
    status: payload.status || 'dispatched',
    remarks: (payload.remarks || '').trim(),
    dispatchedById: session.user.id,
    dispatchedByName: session.user.name,
    customFields: payload.customFields && typeof payload.customFields === 'object' ? { ...payload.customFields } : {}
  });
  await enqueueSyncChange({ storeName: STORES.OUTWARD, recordId: record.id, operation: 'upsert', payload: record });

  await logActivity({
    action: 'OUTWARD_CREATED',
    entityType: 'outward',
    entityId: record.id,
    summary: `Registered outward ${record.outwardNumber} to ${record.recipientName}`
  });
  await refreshNavCounts();
  return record;
}

export async function updateOutwardRecord(id, payload) {
  const session = requireSession();
  if (!hasPermission('outward') && !isOfficer(session)) throw new Error('PERMISSION_DENIED');
  const existing = await dbService.get(STORES.OUTWARD, id);
  if (!existing) throw new Error('Outward record not found.');

  const fileRef = await resolveFileReference(payload.fileId, payload.fileNumber);
  const updated = await dbService.update(STORES.OUTWARD, id, {
    outwardDate: payload.outwardDate || existing.outwardDate,
    recipientName: (payload.recipientName ?? existing.recipientName).trim(),
    subject: (payload.subject ?? existing.subject).trim(),
    dispatchMethod: payload.dispatchMethod || existing.dispatchMethod,
    relatedInwardNumber: (payload.relatedInwardNumber ?? existing.relatedInwardNumber).trim(),
    fileId: fileRef.fileId,
    fileNumber: fileRef.fileNumber,
    attachmentCount: Math.max(0, Number(payload.attachmentCount ?? existing.attachmentCount) || 0),
    status: payload.status || existing.status,
    remarks: (payload.remarks ?? existing.remarks).trim(),
    customFields: { ...(existing.customFields || {}), ...(payload.customFields || {}) }
  });
  await enqueueSyncChange({ storeName: STORES.OUTWARD, recordId: id, operation: 'upsert', payload: updated, baseUpdatedAt: existing.updatedAt });

  await logActivity({
    action: 'OUTWARD_UPDATED',
    entityType: 'outward',
    entityId: id,
    summary: `Updated outward ${updated.outwardNumber}`
  });
  await refreshNavCounts();
  return updated;
}

export async function deleteOutwardRecord(id) {
  const session = requireSession();
  if (!isOfficer(session)) {
    throw new Error('PERMISSION_DENIED: Only Officers can delete outward records.');
  }
  const existing = await dbService.get(STORES.OUTWARD, id);
  if (!existing) throw new Error('Outward record not found.');
  await dbService.remove(STORES.OUTWARD, id);
  await enqueueSyncChange({ storeName: STORES.OUTWARD, recordId: id, operation: 'delete', baseUpdatedAt: existing.updatedAt });
  await logActivity({
    action: 'OUTWARD_DELETED',
    entityType: 'outward',
    entityId: id,
    summary: `Deleted outward ${existing.outwardNumber}`
  });
  await refreshNavCounts();
  return true;
}

// ===========================================================================
// 4. ATOMIC DISPOSAL WORKFLOW
// ===========================================================================

export async function disposeInwardRecord(inwardId, {
  fileId = '',
  fileNumber = '',
  outwardRequired = false,
  disposalRemarks = '',
  outwardPayload = null
}) {
  const session = requireSession();
  const inward = await dbService.get(STORES.INWARD, inwardId);
  if (!inward) throw new Error('Inward record not found.');
  if (inward.status === 'disposed') throw new Error('Inward record is already disposed.');
  if (!canModifyInwardRecord(session, inward)) {
    throw new Error('PERMISSION_DENIED: You are not authorized to dispose this correspondence.');
  }

  const trimmedFileNo = String(fileNumber || '').trim();
  if (!trimmedFileNo) {
    throw new Error('Office / Branch file number is required to complete disposal.');
  }
  const fileRef = await resolveFileReference(fileId, trimmedFileNo);

  let createdOutward = null;
  if (outwardRequired) {
    if (!outwardPayload || !outwardPayload.recipientName?.trim() || !outwardPayload.subject?.trim()) {
      throw new Error('Outward recipient and subject are required when dispatching outward correspondence.');
    }
    // Step 1: Register outward first. If this throws, inward stays untouched (pending).
    createdOutward = await createOutwardRecord({
      ...outwardPayload,
      relatedInwardId: inward.id,
      relatedInwardNumber: inward.inwardNumber,
      fileId: fileRef.fileId,
      fileNumber: fileRef.fileNumber,
      category: inward.category
    });
  }

  // Step 2: Mark inward as disposed (with rollback of outward if inward update fails)
  try {
    const updatedInward = await dbService.update(STORES.INWARD, inward.id, {
      status: 'disposed',
      fileId: fileRef.fileId,
      fileNumber: fileRef.fileNumber,
      disposalInfo: {
        disposedAt: new Date().toISOString(),
        disposedById: session.user.id,
        disposedByName: session.user.name,
        fileNumber: fileRef.fileNumber,
        outwardRequired: Boolean(outwardRequired),
        outwardId: createdOutward?.id || '',
        outwardNumber: createdOutward?.outwardNumber || '',
        remarks: (disposalRemarks || '').trim()
      }
    });
    await enqueueSyncChange({ storeName: STORES.INWARD, recordId: inward.id, operation: 'upsert', payload: updatedInward, baseUpdatedAt: inward.updatedAt });

    // Complete any linked open worksheets automatically
    const linkedWorksheets = await dbService.queryByIndex(STORES.WORKSHEETS, 'inwardId', inward.id);
    for (const wks of linkedWorksheets) {
      if (wks.status !== 'completed') {
        const wksUpd = await dbService.update(STORES.WORKSHEETS, wks.id, {
          status: 'completed',
          fileId: fileRef.fileId || wks.fileId,
          fileNumber: fileRef.fileNumber || wks.fileNumber
        });
        await enqueueSyncChange({ storeName: STORES.WORKSHEETS, recordId: wks.id, operation: 'upsert', payload: wksUpd, baseUpdatedAt: wks.updatedAt });
      }
    }

    await dbService.create(STORES.FORWARDING_HISTORY, {
      inwardId: inward.id,
      action: outwardRequired ? 'Disposed via Outward' : 'Disposed (Filed)',
      fromUser: `${session.user.name} (${session.user.role})`,
      toStage: outwardRequired ? `Outward ${createdOutward.outwardNumber}` : `File ${fileRef.fileNumber}`,
      branch: inward.branch,
      remarks: (disposalRemarks || '').trim()
        || (outwardRequired
          ? `Disposed and linked to Outward ${createdOutward.outwardNumber} under File ${fileRef.fileNumber}.`
          : `Disposed without outward under File ${fileRef.fileNumber}.`)
    });

    await logActivity({
      action: 'INWARD_DISPOSED',
      entityType: 'inward',
      entityId: inward.id,
      summary: `Disposed ${inward.inwardNumber} (File: ${fileRef.fileNumber}${createdOutward ? `, Outward: ${createdOutward.outwardNumber}` : ''})`
    });

    await refreshNavCounts();
    return { inward: updatedInward, outward: createdOutward };
  } catch (err) {
    // Atomic rollback if outward was created but inward disposal failed
    if (createdOutward) {
      try {
        await dbService.remove(STORES.OUTWARD, createdOutward.id);
      } catch {
        // Best-effort rollback
      }
    }
    throw err;
  }
}

// ===========================================================================
// 5. ONLINE FILE MANAGEMENT & AUTO-LINKING
// ===========================================================================

export async function createOnlineFile(payload) {
  const session = requireSession();
  if (!hasPermission('files')) throw new Error('PERMISSION_DENIED');

  const record = await dbService.create(STORES.FILES, {
    fileNumber: (payload.fileNumber || '').trim(),
    category: payload.category || 'general',
    subject: (payload.subject || '').trim(),
    branch: (payload.branch || session.user.branch || '').trim(),
    openingDate: payload.openingDate || toISODate(new Date()),
    responsibleOfficer: (payload.responsibleOfficer || session.user.name).trim(),
    priority: payload.priority || 'normal',
    status: payload.status || 'open',
    remarks: (payload.remarks || '').trim(),
    notes: []
  });
  await enqueueSyncChange({ storeName: STORES.FILES, recordId: record.id, operation: 'upsert', payload: record });

  await logActivity({
    action: 'FILE_CREATED',
    entityType: 'files',
    entityId: record.id,
    summary: `Opened file ${record.fileNumber}: ${record.subject}`
  });
  await refreshNavCounts();
  return record;
}

export async function updateOnlineFile(id, payload) {
  const session = requireSession();
  if (!hasPermission('files')) throw new Error('PERMISSION_DENIED');
  const existing = await dbService.get(STORES.FILES, id);
  if (!existing) throw new Error('File not found.');

  const updated = await dbService.update(STORES.FILES, id, {
    fileNumber: (payload.fileNumber ?? existing.fileNumber).trim(),
    category: payload.category || existing.category,
    subject: (payload.subject ?? existing.subject).trim(),
    branch: (payload.branch ?? existing.branch).trim(),
    openingDate: payload.openingDate || existing.openingDate,
    responsibleOfficer: (payload.responsibleOfficer ?? existing.responsibleOfficer).trim(),
    priority: payload.priority || existing.priority,
    status: payload.status || existing.status,
    remarks: (payload.remarks ?? existing.remarks).trim()
  });
  await enqueueSyncChange({ storeName: STORES.FILES, recordId: id, operation: 'upsert', payload: updated, baseUpdatedAt: existing.updatedAt });

  await logActivity({
    action: 'FILE_UPDATED',
    entityType: 'files',
    entityId: id,
    summary: `Updated file ${updated.fileNumber} (${updated.status})`
  });
  await refreshNavCounts();
  return updated;
}

export async function addFileNote(fileId, noteText) {
  const session = requireSession();
  if (!hasPermission('files')) throw new Error('PERMISSION_DENIED');
  const existing = await dbService.get(STORES.FILES, fileId);
  if (!existing) throw new Error('File not found.');

  const note = {
    id: `note_${Date.now()}`,
    text: String(noteText || '').trim(),
    author: session.user.name,
    role: session.user.role,
    createdAt: new Date().toISOString()
  };
  const notes = [...(Array.isArray(existing.notes) ? existing.notes : []), note];
  const updated = await dbService.update(STORES.FILES, fileId, { notes });
  await enqueueSyncChange({ storeName: STORES.FILES, recordId: fileId, operation: 'upsert', payload: updated, baseUpdatedAt: existing.updatedAt });
  await logActivity({
    action: 'FILE_NOTE_ADDED',
    entityType: 'files',
    entityId: fileId,
    summary: `Added note to file ${existing.fileNumber}`
  });
  return updated;
}

export async function addFileAttachment(fileId, { fileName, fileType = '', fileSize = 0, note = '' }) {
  const session = requireSession();
  if (!hasPermission('files')) throw new Error('PERMISSION_DENIED');
  const file = await dbService.get(STORES.FILES, fileId);
  if (!file) throw new Error('File not found.');

  const att = await dbService.create(STORES.ATTACHMENTS, {
    entityType: 'files',
    entityId: fileId,
    fileName: String(fileName || '').trim(),
    fileType,
    fileSize: Number(fileSize) || 0,
    note: String(note || '').trim(),
    uploadedBy: session.user.name
  });
  await enqueueSyncChange({ storeName: STORES.ATTACHMENTS, recordId: att.id, operation: 'upsert', payload: att });
  const fileUpd = await dbService.update(STORES.FILES, fileId, { updatedAt: new Date().toISOString() });
  await enqueueSyncChange({ storeName: STORES.FILES, recordId: fileId, operation: 'upsert', payload: fileUpd, baseUpdatedAt: file.updatedAt });
  return att;
}

export async function removeAttachment(attId) {
  const session = requireSession();
  if (!hasPermission('files')) throw new Error('PERMISSION_DENIED');
  const existing = await dbService.get(STORES.ATTACHMENTS, attId);
  await dbService.remove(STORES.ATTACHMENTS, attId);
  if (existing) await enqueueSyncChange({ storeName: STORES.ATTACHMENTS, recordId: attId, operation: 'delete', baseUpdatedAt: existing.updatedAt });
  return true;
}

export async function getFileBundle(fileId) {
  const file = await dbService.get(STORES.FILES, fileId);
  if (!file) throw new Error('File not found.');

  const [allInward, allOutward, allWorksheets, allAttachments] = await Promise.all([
    dbService.getAll(STORES.INWARD),
    dbService.getAll(STORES.OUTWARD),
    dbService.getAll(STORES.WORKSHEETS),
    dbService.queryByIndex(STORES.ATTACHMENTS, 'entityId', fileId)
  ]);

  const numLower = file.fileNumber.toLowerCase();
  const match = (r) => r.fileId === file.id || (r.fileNumber && r.fileNumber.toLowerCase() === numLower);

  const inward = allInward.filter(match);
  const outward = allOutward.filter(match);
  const worksheets = allWorksheets.filter(match);

  const timeline = [
    {
      date: file.openingDate || file.createdAt,
      kind: 'file',
      title: `File Opened · ${file.fileNumber}`,
      subtitle: `${file.branch} · ${file.responsibleOfficer}`,
      remarks: file.remarks
    },
    ...inward.map((r) => ({
      date: r.inwardDate || r.createdAt,
      kind: 'inward',
      title: `Inward ${r.inwardNumber}`,
      subtitle: `${r.senderName} · ${r.subject}`,
      remarks: r.remarks
    })),
    ...worksheets.map((r) => ({
      date: r.worksheetDate || r.createdAt,
      kind: 'worksheets',
      title: `Worksheet ${r.worksheetNumber}`,
      subtitle: `${r.branch} · ${r.subject}`,
      remarks: r.remarks
    })),
    ...outward.map((r) => ({
      date: r.outwardDate || r.createdAt,
      kind: 'outward',
      title: `Outward ${r.outwardNumber}`,
      subtitle: `${r.recipientName} · ${r.subject}`,
      remarks: r.remarks
    })),
    ...(file.notes || []).map((n) => ({
      date: n.createdAt,
      kind: 'note',
      title: `File Note by ${n.author}`,
      subtitle: n.text,
      remarks: ''
    }))
  ].sort((a, b) => String(b.date).localeCompare(String(a.date)));

  return {
    file,
    inward,
    outward,
    worksheets,
    attachments: allAttachments,
    timeline,
    totalPapers: inward.length + outward.length + worksheets.length,
    pendingCount: inward.filter((r) => r.status !== 'disposed').length
  };
}

export async function linkRecordToFile(entityType, recordId, fileId) {
  const session = requireSession();
  if (!hasPermission('files')) throw new Error('PERMISSION_DENIED');
  const file = await dbService.get(STORES.FILES, fileId);
  if (!file) throw new Error('Target file not found.');

  const storeMap = { inward: STORES.INWARD, outward: STORES.OUTWARD, worksheets: STORES.WORKSHEETS };
  const storeName = storeMap[entityType];
  if (!storeName) throw new Error(`Unsupported entity type: ${entityType}`);

  // Pointer update ONLY — never duplicates the record
  const prevRec = await dbService.get(storeName, recordId);
  const updated = await dbService.update(storeName, recordId, {
    fileId: file.id,
    fileNumber: file.fileNumber
  });
  await enqueueSyncChange({ storeName, recordId, operation: 'upsert', payload: updated, baseUpdatedAt: prevRec?.updatedAt });
  await dbService.update(STORES.FILES, file.id, { updatedAt: new Date().toISOString() });
  await logActivity({
    action: 'RECORD_LINKED_TO_FILE',
    entityType: 'files',
    entityId: file.id,
    summary: `Linked ${entityType} (${recordId}) to file ${file.fileNumber}`
  });
  return updated;
}

export async function unlinkRecordFromFile(entityType, recordId) {
  const session = requireSession();
  if (!hasPermission('files')) throw new Error('PERMISSION_DENIED');
  const storeMap = { inward: STORES.INWARD, outward: STORES.OUTWARD, worksheets: STORES.WORKSHEETS };
  const storeName = storeMap[entityType];
  if (!storeName) throw new Error(`Unsupported entity type: ${entityType}`);

  const prevRec = await dbService.get(storeName, recordId);
  const updated = await dbService.update(storeName, recordId, { fileId: '', fileNumber: '' });
  await enqueueSyncChange({ storeName, recordId, operation: 'upsert', payload: updated, baseUpdatedAt: prevRec?.updatedAt });
  return updated;
}

/**
 * Auto-Link Existing Records:
 * Safely associates unlinked Inward, Outward, and Worksheet records with matching
 * Online Files (matching by fileNumber or category+branch/subject keywords) without duplicating records.
 */
export async function autoLinkExistingRecords(targetFileId = null) {
  const session = requireSession();
  if (!hasPermission('files')) throw new Error('PERMISSION_DENIED');

  const [files, inwardList, outwardList, worksheetList] = await Promise.all([
    dbService.getAll(STORES.FILES),
    dbService.getAll(STORES.INWARD),
    dbService.getAll(STORES.OUTWARD),
    dbService.getAll(STORES.WORKSHEETS)
  ]);

  const activeFiles = targetFileId ? files.filter((f) => f.id === targetFileId) : files;
  let linkedCount = 0;

  const findBestFile = (rec) => {
    // 1. Exact fileNumber match (even if fileId was blank)
    if (rec.fileNumber) {
      const exact = activeFiles.find((f) => f.fileNumber.toLowerCase() === rec.fileNumber.trim().toLowerCase());
      if (exact) return exact;
    }
    // 2. If already linked to a valid fileId, skip
    if (rec.fileId) return null;

    // 3. Heuristic match: exact category + shared significant words in subject/branch
    const recWords = new Set(
      `${rec.subject || ''} ${rec.branch || ''}`.toLowerCase().split(/[^a-z0-9઀-૿]+/).filter((w) => w.length >= 4)
    );
    let best = null;
    let bestScore = 0;
    for (const f of activeFiles) {
      let score = 0;
      if (rec.category && f.category === rec.category) score += 2;
      if (rec.branch && f.branch && rec.branch.toLowerCase().includes(f.branch.toLowerCase().split(' ')[0])) score += 1;
      const fWords = `${f.subject || ''} ${f.fileNumber || ''}`.toLowerCase().split(/[^a-z0-9઀-૿]+/).filter((w) => w.length >= 4);
      let overlap = 0;
      for (const w of fWords) {
        if (recWords.has(w)) overlap += 1;
      }
      score += overlap * 2;
      if (overlap >= 1 && score >= 4 && score > bestScore) {
        bestScore = score;
        best = f;
      }
    }
    return best;
  };

  for (const r of inwardList) {
    if (r.fileId && (!targetFileId || r.fileId !== targetFileId)) continue;
    const match = findBestFile(r);
    if (match && r.fileId !== match.id) {
      const upd = await dbService.update(STORES.INWARD, r.id, { fileId: match.id, fileNumber: match.fileNumber });
      await enqueueSyncChange({ storeName: STORES.INWARD, recordId: r.id, operation: 'upsert', payload: upd, baseUpdatedAt: r.updatedAt });
      linkedCount++;
    }
  }

  for (const r of outwardList) {
    if (r.fileId && (!targetFileId || r.fileId !== targetFileId)) continue;
    const match = findBestFile(r);
    if (match && r.fileId !== match.id) {
      const upd = await dbService.update(STORES.OUTWARD, r.id, { fileId: match.id, fileNumber: match.fileNumber });
      await enqueueSyncChange({ storeName: STORES.OUTWARD, recordId: r.id, operation: 'upsert', payload: upd, baseUpdatedAt: r.updatedAt });
      linkedCount++;
    }
  }

  for (const r of worksheetList) {
    if (r.fileId && (!targetFileId || r.fileId !== targetFileId)) continue;
    const match = findBestFile(r);
    if (match && r.fileId !== match.id) {
      const upd = await dbService.update(STORES.WORKSHEETS, r.id, { fileId: match.id, fileNumber: match.fileNumber });
      await enqueueSyncChange({ storeName: STORES.WORKSHEETS, recordId: r.id, operation: 'upsert', payload: upd, baseUpdatedAt: r.updatedAt });
      linkedCount++;
    }
  }

  if (linkedCount > 0) {
    await logActivity({
      action: 'AUTO_LINK_FILES',
      entityType: 'files',
      entityId: targetFileId || 'all',
      summary: `Auto-linked ${linkedCount} existing correspondence record(s) to online files.`
    });
  }

  return linkedCount;
}

// ===========================================================================
// 6. SAFE QR TRACKING LOOKUP (NO CONFIDENTIAL LEAKAGE TO UNAUTHORIZED VISITORS)
// ===========================================================================

export async function lookupTrackingSafe(trackingQuery, { isAuthenticated = false } = {}) {
  const clean = String(trackingQuery || '').trim().toLowerCase();
  if (!clean) return null;

  const inwardList = await dbService.getAll(STORES.INWARD);
  const match = inwardList.find(
    (r) =>
      (r.trackingCode && r.trackingCode.toLowerCase() === clean) ||
      (r.inwardNumber && r.inwardNumber.toLowerCase() === clean)
  );
  if (!match) return null;

  const history = await dbService.queryByIndex(STORES.FORWARDING_HISTORY, 'inwardId', match.id);
  history.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));

  // Public / unauthorized visitors receive ONLY sanitized non-confidential status milestones
  const safeStages = history.map((h) => ({
    action: h.action,
    stage: h.branch ? `${h.branch}` : 'Office Desk',
    timestamp: h.createdAt
  }));

  return {
    found: true,
    isAuthenticated,
    trackingCode: match.trackingCode || generateTrackingCode(match.inwardNumber),
    inwardNumber: match.inwardNumber,
    inwardDate: match.inwardDate,
    category: match.category,
    status: match.status,
    currentBranch: match.branch || 'Central Registry',
    updatedAt: match.updatedAt,
    stages: safeStages,
    // Full record reference is ONLY exposed when caller is authenticated
    recordId: isAuthenticated ? match.id : null
  };
}

// ===========================================================================
// 7. GLOBAL SEARCH ACROSS ALL PHASE 2 REGISTERS
// ===========================================================================

export async function runGlobalSearch(rawQuery, { scope = 'all', category = '', date = '' } = {}) {
  const q = String(rawQuery || '').trim().toLowerCase();
  const [inward, worksheets, outward, files] = await Promise.all([
    dbService.getAll(STORES.INWARD),
    dbService.getAll(STORES.WORKSHEETS),
    dbService.getAll(STORES.OUTWARD),
    dbService.getAll(STORES.FILES)
  ]);

  const results = [];

  const checkMatch = (fields, recCategory, recDate) => {
    if (category && recCategory !== category) return false;
    if (date && (!recDate || !recDate.startsWith(date))) return false;
    if (!q) return true;
    return fields.some((f) => String(f || '').toLowerCase().includes(q));
  };

  if (scope === 'all' || scope === 'inward' || scope === 'master') {
    for (const r of inward) {
      const cfVals = Object.values(r.customFields || {}).flat();
      if (checkMatch([r.inwardNumber, r.trackingCode, r.subject, r.senderName, r.fileNumber, r.inwardDate, r.category, r.branch, r.senderOutwardNumber, ...cfVals], r.category, r.inwardDate)) {
        results.push({
          id: r.id,
          kind: 'inward',
          number: r.inwardNumber,
          date: r.inwardDate,
          subject: r.subject,
          party: r.senderName,
          fileNumber: r.fileNumber || '',
          category: r.category,
          status: r.status,
          record: { ...r, _kind: 'inward' }
        });
      }
    }
  }

  if (scope === 'all' || scope === 'worksheets' || scope === 'master') {
    for (const r of worksheets) {
      if (checkMatch([r.worksheetNumber, r.inwardNumber, r.subject, r.senderName, r.branch, r.fileNumber, r.worksheetDate, r.category], r.category, r.worksheetDate)) {
        results.push({
          id: r.id,
          kind: 'worksheets',
          number: r.worksheetNumber,
          date: r.worksheetDate,
          subject: r.subject,
          party: `${r.branch}${r.senderName ? ` · ${r.senderName}` : ''}`,
          fileNumber: r.fileNumber || '',
          category: r.category,
          status: r.status,
          record: { ...r, _kind: 'worksheets' }
        });
      }
    }
  }

  if (scope === 'all' || scope === 'outward' || scope === 'master') {
    for (const r of outward) {
      const cfValsOut = Object.values(r.customFields || {}).flat();
      if (checkMatch([r.outwardNumber, r.relatedInwardNumber, r.subject, r.recipientName, r.fileNumber, r.outwardDate, r.category, r.dispatchMethod, ...cfValsOut], r.category || 'general', r.outwardDate)) {
        results.push({
          id: r.id,
          kind: 'outward',
          number: r.outwardNumber,
          date: r.outwardDate,
          subject: r.subject,
          party: r.recipientName,
          fileNumber: r.fileNumber || '',
          category: r.category || 'general',
          status: r.status,
          record: { ...r, _kind: 'outward' }
        });
      }
    }
  }

  if (scope === 'all' || scope === 'files') {
    for (const f of files) {
      if (checkMatch([f.fileNumber, f.subject, f.branch, f.responsibleOfficer, f.openingDate, f.category], f.category, f.openingDate)) {
        results.push({
          id: f.id,
          kind: 'files',
          number: f.fileNumber,
          date: f.openingDate,
          subject: f.subject,
          party: `${f.branch} · ${f.responsibleOfficer}`,
          fileNumber: f.fileNumber,
          category: f.category,
          status: f.status,
          record: { ...f, _kind: 'files' }
        });
      }
    }
  }

  results.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  return results;
}
