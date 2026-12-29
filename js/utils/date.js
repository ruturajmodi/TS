/**
 * Date formatting, parsing & range utilities for TapalSetu
 */

export function toISODate(input = new Date()) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDate(input, lang = 'en') {
  if (!input) return '—';
  const d = typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input)
    ? new Date(`${input}T00:00:00`)
    : new Date(input);
  if (Number.isNaN(d.getTime())) return String(input);

  try {
    return new Intl.DateTimeFormat(lang === 'gu' ? 'gu-IN' : 'en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }).format(d);
  } catch {
    const day = String(d.getDate()).padStart(2, '0');
    const mon = String(d.getMonth() + 1).padStart(2, '0');
    return `${day}/${mon}/${d.getFullYear()}`;
  }
}

export function formatDateTime(input, lang = 'en') {
  if (!input) return '—';
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return String(input);
  try {
    return new Intl.DateTimeFormat(lang === 'gu' ? 'gu-IN' : 'en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(d);
  } catch {
    return d.toLocaleString();
  }
}

export function daysAgoISO(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return toISODate(d);
}

export function isDateInRange(dateStr, fromISO, toISO) {
  if (!fromISO && !toISO) return true;
  if (!dateStr) return false;
  const iso = dateStr.slice(0, 10);
  if (fromISO && iso < fromISO) return false;
  if (toISO && iso > toISO) return false;
  return true;
}

export function getPresetRange(preset) {
  const today = toISODate(new Date());
  switch (preset) {
    case 'today':
      return { from: today, to: today };
    case '7d':
      return { from: daysAgoISO(6), to: today };
    case '30d':
      return { from: daysAgoISO(29), to: today };
    case 'all':
    default:
      return { from: '', to: '' };
  }
}
