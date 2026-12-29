/**
 * Cryptographic & Record ID utilities using Web Crypto API
 */

export function generateId(prefix = 'rec') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  const rnd = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}${rnd}`;
}

export async function sha256(text) {
  const data = new TextEncoder().encode(String(text));
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Deterministic fallback if opened on insecure non-localhost HTTP
  let h = 2166136261;
  for (let i = 0; i < data.length; i++) {
    h ^= data[i];
    h = Math.imul(h, 16777619);
  }
  return `fb_${(h >>> 0).toString(16).padStart(8, '0')}`;
}

export async function hashPassword(password, salt) {
  return sha256(`tapalsetu::${salt}::${password}`);
}

export function sanitizeNamespace(raw = 'default') {
  return String(raw).toLowerCase().replace(/[^a-z0-9_-]/g, '_').slice(0, 48) || 'default';
}
