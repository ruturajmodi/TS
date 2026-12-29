/**
 * TapalSetu Centralized Database Schema & Validation Definitions
 * Covers all 13 logical data stores with consistent IDs and relational keys.
 */

export const DB_VERSION = 2;

export const STORES = {
  USERS: 'users',
  INWARD: 'inward',
  OUTWARD: 'outward',
  WORKSHEETS: 'worksheets',
  FILES: 'files',
  TASKS: 'tasks',
  CATEGORIES: 'categories',
  CUSTOM_FIELDS: 'customFields',
  SETTINGS: 'settings',
  ACTIVITY_LOGS: 'activityLogs',
  REGISTER_PERMISSIONS: 'registerPermissions',
  ATTACHMENTS: 'attachments',
  FORWARDING_HISTORY: 'forwardingHistory',
  SYNC_QUEUE: 'syncQueue'
};

export const STORE_DEFINITIONS = {
  [STORES.USERS]: {
    prefix: 'usr',
    required: ['username', 'name', 'role'],
    indexes: [
      { name: 'username', keyPath: 'username', unique: true },
      { name: 'email', keyPath: 'email', unique: false },
      { name: 'role', keyPath: 'role', unique: false },
      { name: 'status', keyPath: 'status', unique: false }
    ]
  },
  [STORES.INWARD]: {
    prefix: 'inw',
    required: ['inwardNumber', 'inwardDate', 'senderName', 'subject'],
    indexes: [
      { name: 'inwardNumber', keyPath: 'inwardNumber', unique: true },
      { name: 'inwardDate', keyPath: 'inwardDate', unique: false },
      { name: 'category', keyPath: 'category', unique: false },
      { name: 'priority', keyPath: 'priority', unique: false },
      { name: 'status', keyPath: 'status', unique: false },
      { name: 'fileId', keyPath: 'fileId', unique: false },
      { name: 'assignedTo', keyPath: 'assignedTo', unique: false }
    ]
  },
  [STORES.OUTWARD]: {
    prefix: 'out',
    required: ['outwardNumber', 'outwardDate', 'recipientName', 'subject'],
    indexes: [
      { name: 'outwardNumber', keyPath: 'outwardNumber', unique: true },
      { name: 'outwardDate', keyPath: 'outwardDate', unique: false },
      { name: 'relatedInwardId', keyPath: 'relatedInwardId', unique: false },
      { name: 'fileId', keyPath: 'fileId', unique: false },
      { name: 'status', keyPath: 'status', unique: false }
    ]
  },
  [STORES.WORKSHEETS]: {
    prefix: 'wks',
    required: ['worksheetNumber', 'worksheetDate', 'branch', 'subject'],
    indexes: [
      { name: 'worksheetNumber', keyPath: 'worksheetNumber', unique: true },
      { name: 'worksheetDate', keyPath: 'worksheetDate', unique: false },
      { name: 'inwardId', keyPath: 'inwardId', unique: false },
      { name: 'fileId', keyPath: 'fileId', unique: false },
      { name: 'status', keyPath: 'status', unique: false }
    ]
  },
  [STORES.FILES]: {
    prefix: 'fil',
    required: ['fileNumber', 'subject', 'branch'],
    indexes: [
      { name: 'fileNumber', keyPath: 'fileNumber', unique: true },
      { name: 'category', keyPath: 'category', unique: false },
      { name: 'status', keyPath: 'status', unique: false },
      { name: 'branch', keyPath: 'branch', unique: false }
    ]
  },
  [STORES.TASKS]: {
    prefix: 'tsk',
    required: ['title', 'status'],
    indexes: [
      { name: 'dueDate', keyPath: 'dueDate', unique: false },
      { name: 'status', keyPath: 'status', unique: false },
      { name: 'priority', keyPath: 'priority', unique: false },
      { name: 'assignedUserId', keyPath: 'assignedUserId', unique: false }
    ]
  },
  [STORES.CATEGORIES]: {
    prefix: 'cat',
    required: ['code', 'nameEn'],
    indexes: [
      { name: 'code', keyPath: 'code', unique: true },
      { name: 'scope', keyPath: 'scope', unique: false }
    ]
  },
  [STORES.CUSTOM_FIELDS]: {
    prefix: 'cfd',
    required: ['name', 'fieldType', 'appliesTo'],
    indexes: [
      { name: 'appliesTo', keyPath: 'appliesTo', unique: false },
      { name: 'order', keyPath: 'order', unique: false }
    ]
  },
  [STORES.SETTINGS]: {
    prefix: 'set',
    required: ['key'],
    indexes: [
      { name: 'key', keyPath: 'key', unique: true }
    ]
  },
  [STORES.ACTIVITY_LOGS]: {
    prefix: 'act',
    required: ['action', 'entityType'],
    indexes: [
      { name: 'entityType', keyPath: 'entityType', unique: false },
      { name: 'entityId', keyPath: 'entityId', unique: false },
      { name: 'actorId', keyPath: 'actorId', unique: false },
      { name: 'createdAt', keyPath: 'createdAt', unique: false }
    ]
  },
  [STORES.REGISTER_PERMISSIONS]: {
    prefix: 'prm',
    required: ['userId', 'registers'],
    indexes: [
      { name: 'userId', keyPath: 'userId', unique: true }
    ]
  },
  [STORES.ATTACHMENTS]: {
    prefix: 'att',
    required: ['entityType', 'entityId', 'fileName'],
    indexes: [
      { name: 'entityId', keyPath: 'entityId', unique: false },
      { name: 'entityType', keyPath: 'entityType', unique: false }
    ]
  },
  [STORES.FORWARDING_HISTORY]: {
    prefix: 'fwd',
    required: ['inwardId', 'action', 'toStage'],
    indexes: [
      { name: 'inwardId', keyPath: 'inwardId', unique: false },
      { name: 'createdAt', keyPath: 'createdAt', unique: false }
    ]
  },
  [STORES.SYNC_QUEUE]: {
    prefix: 'syn',
    required: ['storeName', 'recordId', 'operation'],
    indexes: [
      { name: 'status', keyPath: 'status', unique: false },
      { name: 'storeName', keyPath: 'storeName', unique: false },
      { name: 'createdAt', keyPath: 'createdAt', unique: false }
    ]
  }
};

export function validateRecord(storeName, record) {
  const def = STORE_DEFINITIONS[storeName];
  if (!def) {
    throw new Error(`Unknown database store: "${storeName}"`);
  }
  if (!record || typeof record !== 'object') {
    throw new Error(`Invalid record payload for store "${storeName}"`);
  }
  for (const field of def.required) {
    const val = record[field];
    if (val === undefined || val === null || (typeof val === 'string' && val.trim() === '')) {
      throw new Error(`Validation failed on "${storeName}": required field "${field}" is missing.`);
    }
  }
  return true;
}

/**
 * Versioned migration definitions.
 * Future phases can increment DB_VERSION and append migration steps cleanly.
 */
export const MIGRATIONS = {
  1: (db) => {
    for (const [storeName, def] of Object.entries(STORE_DEFINITIONS)) {
      if (!db.objectStoreNames.contains(storeName)) {
        const store = db.createObjectStore(storeName, { keyPath: 'id' });
        for (const idx of def.indexes) {
          store.createIndex(idx.name, idx.keyPath, { unique: Boolean(idx.unique) });
        }
      }
    }
  },
  2: (db) => {
    if (!db.objectStoreNames.contains(STORES.SYNC_QUEUE)) {
      const store = db.createObjectStore(STORES.SYNC_QUEUE, { keyPath: 'id' });
      for (const idx of STORE_DEFINITIONS[STORES.SYNC_QUEUE].indexes) {
        store.createIndex(idx.name, idx.keyPath, { unique: Boolean(idx.unique) });
      }
    }
  }
};
