/**
 * Automatic Unique Register Numbering Service
 */
import { dbService, STORES } from './db.js';

export const DEFAULT_NUMBERING = {
  inward: { prefix: 'INW', includeYear: true, includeMonth: false, nextSeq: 111 },
  worksheet: { prefix: 'WKS', includeYear: true, includeMonth: false, nextSeq: 42 },
  outward: { prefix: 'OUT', includeYear: true, includeMonth: false, nextSeq: 65 }
};

const STORE_BY_TYPE = {
  inward: { store: STORES.INWARD, index: 'inwardNumber', field: 'inwardNumber' },
  worksheet: { store: STORES.WORKSHEETS, index: 'worksheetNumber', field: 'worksheetNumber' },
  outward: { store: STORES.OUTWARD, index: 'outwardNumber', field: 'outwardNumber' }
};

export function buildNumberString(cfg, seq, dateStr = '') {
  const d = dateStr ? new Date(`${dateStr.slice(0, 10)}T00:00:00`) : new Date();
  const year = Number.isNaN(d.getTime()) ? new Date().getFullYear() : d.getFullYear();
  const month = String((Number.isNaN(d.getTime()) ? new Date().getMonth() : d.getMonth()) + 1).padStart(2, '0');
  const parts = [String(cfg.prefix || 'REG').trim().toUpperCase() || 'REG'];
  if (cfg.includeYear) parts.push(String(year));
  if (cfg.includeMonth) parts.push(month);
  parts.push(String(Math.max(1, Number(seq) || 1)).padStart(4, '0'));
  return parts.join('/');
}

export async function getNumberingConfig() {
  const existing = await dbService.findOneByIndex(STORES.SETTINGS, 'key', 'numbering');
  const merged = {
    inward: { ...DEFAULT_NUMBERING.inward, ...(existing?.value?.inward || {}) },
    worksheet: { ...DEFAULT_NUMBERING.worksheet, ...(existing?.value?.worksheet || {}) },
    outward: { ...DEFAULT_NUMBERING.outward, ...(existing?.value?.outward || {}) }
  };
  return { id: existing?.id || 'set_numbering', config: merged };
}

export async function saveNumberingConfig(nextPartial) {
  const { id, config } = await getNumberingConfig();
  const merged = {
    inward: { ...config.inward, ...(nextPartial.inward || {}) },
    worksheet: { ...config.worksheet, ...(nextPartial.worksheet || {}) },
    outward: { ...config.outward, ...(nextPartial.outward || {}) }
  };
  await dbService.put(STORES.SETTINGS, { id, key: 'numbering', value: merged });
  return merged;
}

export async function getMaxExistingSequence(type) {
  const meta = STORE_BY_TYPE[type];
  if (!meta) return 0;
  const rows = await dbService.getAll(meta.store);
  let max = 0;
  for (const r of rows) {
    const match = String(r[meta.field] || '').match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > max) max = n;
    }
  }
  return max;
}

export async function previewNextNumber(type, dateStr = '') {
  const meta = STORE_BY_TYPE[type];
  if (!meta) throw new Error(`Unsupported register numbering type: ${type}`);
  const { config } = await getNumberingConfig();
  const cfg = config[type];
  let seq = Number(cfg.nextSeq) || 1;
  let candidate = buildNumberString(cfg, seq, dateStr);
  let guard = 0;
  while (await dbService.findOneByIndex(meta.store, meta.index, candidate) && guard < 1000) {
    seq += 1;
    candidate = buildNumberString(cfg, seq, dateStr);
    guard += 1;
  }
  return candidate;
}

let _allocationChain = Promise.resolve();

export async function allocateNextNumber(type, dateStr = '') {
  const run = async () => {
    const meta = STORE_BY_TYPE[type];
    if (!meta) throw new Error(`Unsupported register numbering type: ${type}`);
    const { id, config } = await getNumberingConfig();
    const cfg = { ...config[type] };
    let seq = Math.max(1, Number(cfg.nextSeq) || 1);
    let candidate = buildNumberString(cfg, seq, dateStr);
    let guard = 0;
    while (await dbService.findOneByIndex(meta.store, meta.index, candidate) && guard < 2000) {
      seq += 1;
      candidate = buildNumberString(cfg, seq, dateStr);
      guard += 1;
    }
    cfg.nextSeq = seq + 1;
    await dbService.put(STORES.SETTINGS, { id, key: 'numbering', value: { ...config, [type]: cfg } });
    return candidate;
  };
  const resultPromise = _allocationChain.then(run, run);
  _allocationChain = resultPromise.catch(() => {});
  return resultPromise;
}

export function generateTrackingCode(inwardNumber = '') {
  const digits = String(inwardNumber).replace(/[^A-Z0-9]/gi, '').slice(-8) || Date.now().toString(36).toUpperCase();
  const rnd = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `TS-${digits}-${rnd}`;
}
