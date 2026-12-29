/**
 * Centralized IndexedDB Service
 * Features:
 * - Strict account/mode database isolation (Demo DB vs per-account Cloud DB)
 * - Versioned migration runner
 * - Automatic IDs & ISO timestamps
 * - Schema validation & clean error handling
 * - Complete CRUD, index query, count & diagnostic self-test
 */
import { DB_VERSION, MIGRATIONS, STORE_DEFINITIONS, STORES, validateRecord } from './schema.js';
import { generateId, sanitizeNamespace } from '../utils/crypto.js';

class DatabaseService {
  constructor() {
    this.db = null;
    this.dbName = null;
    this.namespace = null;
  }

  getDatabaseName(namespace) {
    const clean = sanitizeNamespace(namespace);
    if (clean === 'demo') return 'TapalSetu_Demo_DB';
    return `TapalSetu_Account_${clean}_DB`;
  }

  async open(namespace = 'demo') {
    const targetName = this.getDatabaseName(namespace);
    if (this.db && this.dbName === targetName) {
      return this.db;
    }

    if (this.db) {
      this.close();
    }

    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB is not supported in this browser environment.'));
        return;
      }

      let settled = false;
      const done = (fn, arg) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        fn(arg);
      };

      const timeoutId = setTimeout(() => {
        done(reject, new Error(`Opening database "${targetName}" timed out. Close other TapalSetu tabs and reload.`));
      }, 8000);

      const request = indexedDB.open(targetName, DB_VERSION);

      request.onblocked = () => {
        done(reject, new Error(`Database "${targetName}" upgrade is blocked by another open TapalSetu tab. Close other tabs and reload.`));
      };

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        const oldVersion = event.oldVersion || 0;
        for (let v = oldVersion + 1; v <= DB_VERSION; v++) {
          if (typeof MIGRATIONS[v] === 'function') {
            MIGRATIONS[v](db, event.target.transaction);
          }
        }
      };

      request.onsuccess = (event) => {
        this.db = event.target.result;
        this.dbName = targetName;
        this.namespace = sanitizeNamespace(namespace);
        this.db.onversionchange = () => {
          this.close();
        };
        done(resolve, this.db);
      };

      request.onerror = (event) => {
        done(reject, new Error(`Failed to open database "${targetName}": ${event.target.error?.message || 'Unknown error'}`));
      };
    });
  }

  close() {
    if (this.db) {
      this.db.close();
      this.db = null;
      this.dbName = null;
      this.namespace = null;
    }
  }

  ensureOpen() {
    if (!this.db) {
      throw new Error('Database is not initialized. Call dbService.open(namespace) first.');
    }
    return this.db;
  }

  getInfo() {
    return {
      dbName: this.dbName || '—',
      namespace: this.namespace || '—',
      version: DB_VERSION,
      stores: Object.values(STORES)
    };
  }

  _runTx(storeName, mode, executor) {
    const db = this.ensureOpen();
    return new Promise((resolve, reject) => {
      let tx;
      try {
        tx = db.transaction(storeName, mode);
      } catch (err) {
        reject(new Error(`Transaction error on "${storeName}": ${err.message}`));
        return;
      }

      const store = tx.objectStore(storeName);
      let req;
      try {
        req = executor(store, tx);
      } catch (err) {
        reject(err);
        return;
      }

      if (req && typeof req === 'object' && 'onsuccess' in req) {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(new Error(req.error?.message || `Request failed on "${storeName}"`));
      } else {
        tx.oncomplete = () => resolve(req);
        tx.onerror = () => reject(new Error(tx.error?.message || `Transaction failed on "${storeName}"`));
      }
    });
  }

  async create(storeName, payload) {
    validateRecord(storeName, payload);
    const def = STORE_DEFINITIONS[storeName];
    const now = new Date().toISOString();
    const record = {
      ...payload,
      id: payload.id || generateId(def.prefix),
      createdAt: payload.createdAt || now,
      updatedAt: now
    };
    await this._runTx(storeName, 'readwrite', (store) => store.add(record));
    return record;
  }

  async put(storeName, payload) {
    validateRecord(storeName, payload);
    const def = STORE_DEFINITIONS[storeName];
    const now = new Date().toISOString();
    const existing = payload.id ? await this.get(storeName, payload.id) : null;
    const record = {
      ...(existing || {}),
      ...payload,
      id: payload.id || generateId(def.prefix),
      createdAt: existing?.createdAt || payload.createdAt || now,
      updatedAt: now
    };
    await this._runTx(storeName, 'readwrite', (store) => store.put(record));
    return record;
  }

  async update(storeName, id, patch) {
    const existing = await this.get(storeName, id);
    if (!existing) {
      throw new Error(`Record "${id}" not found in "${storeName}".`);
    }
    const updated = {
      ...existing,
      ...patch,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString()
    };
    validateRecord(storeName, updated);
    await this._runTx(storeName, 'readwrite', (store) => store.put(updated));
    return updated;
  }

  async get(storeName, id) {
    if (!id) return null;
    const res = await this._runTx(storeName, 'readonly', (store) => store.get(id));
    return res || null;
  }

  async getAll(storeName) {
    const list = await this._runTx(storeName, 'readonly', (store) => store.getAll());
    return Array.isArray(list) ? list : [];
  }

  async queryByIndex(storeName, indexName, value) {
    return this._runTx(storeName, 'readonly', (store) => {
      const idx = store.index(indexName);
      return idx.getAll(value);
    });
  }

  async findOneByIndex(storeName, indexName, value) {
    return this._runTx(storeName, 'readonly', (store) => {
      const idx = store.index(indexName);
      return idx.get(value);
    });
  }

  async remove(storeName, id) {
    await this._runTx(storeName, 'readwrite', (store) => store.delete(id));
    return true;
  }

  async count(storeName) {
    return this._runTx(storeName, 'readonly', (store) => store.count());
  }

  async clearStore(storeName) {
    await this._runTx(storeName, 'readwrite', (store) => store.clear());
    return true;
  }

  async clearAllStores() {
    for (const storeName of Object.values(STORES)) {
      await this.clearStore(storeName);
    }
  }

  async bulkPut(storeName, records = []) {
    const db = this.ensureOpen();
    const def = STORE_DEFINITIONS[storeName];
    const now = new Date().toISOString();
    for (const r of records) {
      validateRecord(storeName, r);
    }
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      for (const r of records) {
        store.put({
          ...r,
          id: r.id || generateId(def.prefix),
          createdAt: r.createdAt || now,
          updatedAt: r.updatedAt || now
        });
      }
      tx.oncomplete = () => resolve(records.length);
      tx.onerror = () => reject(new Error(tx.error?.message || `Bulk write failed on "${storeName}"`));
    });
  }

  /**
   * Live CRUD & Schema Self-Test (used in Settings -> Diagnostics)
   */
  async runSelfTest() {
    const results = [];
    const testKey = `_selftest_${Date.now()}`;
    const created = await this.create(STORES.SETTINGS, {
      key: testKey,
      value: { probe: true, step: 'create' }
    });
    results.push({ step: 'CREATE', ok: Boolean(created.id && created.createdAt) });

    const fetched = await this.get(STORES.SETTINGS, created.id);
    results.push({ step: 'READ', ok: fetched?.key === testKey });

    const updated = await this.update(STORES.SETTINGS, created.id, {
      value: { probe: true, step: 'update' }
    });
    results.push({ step: 'UPDATE', ok: updated?.value?.step === 'update' && Boolean(updated.updatedAt) });

    await this.remove(STORES.SETTINGS, created.id);
    const afterDelete = await this.get(STORES.SETTINGS, created.id);
    results.push({ step: 'DELETE', ok: afterDelete === null });

    const storeCounts = {};
    for (const s of Object.values(STORES)) {
      storeCounts[s] = await this.count(s);
    }

    return {
      passed: results.every((r) => r.ok),
      checks: results,
      storeCounts,
      dbInfo: this.getInfo()
    };
  }
}

export const dbService = new DatabaseService();
export { STORES };
