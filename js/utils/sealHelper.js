/**
 * Official Round PNG Office Seal Loader & Offline Cache
 * Loads assets/seals/seal-gu.png (Gujarati) or assets/seals/seal-en.png (English)
 * and converts to an in-memory Data URI so iframe.srcdoc & print popups always render
 * the crisp PNG seal offline without relative-path breakage.
 */
import { getLang } from '../core/i18n.js';

const _sealCache = { gu: null, en: null };

function buildFallbackSealDataUri(officeName = 'OFFICIAL OFFICE') {
  const clean = String(officeName || 'OFFICE').replace(/[<>&"]/g, '').slice(0, 32).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><circle cx="100" cy="100" r="92" fill="#fff" stroke="#1B365D" stroke-width="4"/><circle cx="100" cy="100" r="82" fill="none" stroke="#1B365D" stroke-width="1.5"/><circle cx="100" cy="100" r="42" fill="none" stroke="#1B365D" stroke-width="1.5"/><text x="100" y="96" text-anchor="middle" font-size="11" font-weight="700" fill="#1B365D">OFFICIAL SEAL</text><text x="100" y="114" text-anchor="middle" font-size="9" font-weight="600" fill="#1B365D">${clean.slice(0, 14)}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

async function fetchBlobAsDataUrl(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('FileReader failed'));
    reader.readAsDataURL(blob);
  });
}

export async function getOfficialSealDataUri(lang = getLang(), officeName = '') {
  const key = lang === 'gu' ? 'gu' : 'en';
  if (_sealCache[key]) return _sealCache[key];

  const path = key === 'gu' ? './assets/seals/seal-gu.png' : './assets/seals/seal-en.png';
  try {
    const dataUri = await fetchBlobAsDataUrl(path);
    if (dataUri && dataUri.startsWith('data:image/')) {
      _sealCache[key] = dataUri;
      return dataUri;
    }
  } catch (err) {
    console.warn(`[SealHelper] Could not load ${path}, using fallback:`, err.message);
  }
  return buildFallbackSealDataUri(officeName);
}

export function getSealPath(lang = getLang()) {
  return lang === 'gu' ? './assets/seals/seal-gu.png' : './assets/seals/seal-en.png';
}
