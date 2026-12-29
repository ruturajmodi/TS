/**
 * Reusable Drag-and-Drop Column Picker (HTML5 Drag + Mobile Up/Down Fallback)
 * Persists selected column visibility & order per dataset in localStorage.
 */
import { escapeHtml } from '../utils/dom.js';
import { iconSvg } from './icons.js';
import { openModal } from './modal.js';
import { t } from '../core/i18n.js';

const STORAGE_PREFIX = 'tapalsetu_cols_v4_';

export function loadSavedColumnState(datasetKey, allCols) {
  const allKeys = allCols.map((c) => c.key);
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_PREFIX + datasetKey) || 'null');
    if (raw && Array.isArray(raw.order) && Array.isArray(raw.visible)) {
      const validOrder = raw.order.filter((k) => allKeys.includes(k));
      for (const k of allKeys) if (!validOrder.includes(k)) validOrder.push(k);
      const validVisible = raw.visible.filter((k) => allKeys.includes(k));
      return { order: validOrder, visible: validVisible.length ? validVisible : [...allKeys] };
    }
  } catch { /* ignore */ }
  return { order: [...allKeys], visible: [...allKeys] };
}

export function saveColumnState(datasetKey, stateObj) {
  try {
    localStorage.setItem(STORAGE_PREFIX + datasetKey, JSON.stringify(stateObj));
  } catch { /* ignore */ }
}

export function resetColumnState(datasetKey, allCols) {
  const allKeys = allCols.map((c) => c.key);
  try { localStorage.removeItem(STORAGE_PREFIX + datasetKey); } catch { /* ignore */ }
  return { order: [...allKeys], visible: [...allKeys] };
}

export function getOrderedVisibleColumns(datasetKey, allCols) {
  const st = loadSavedColumnState(datasetKey, allCols);
  const visSet = new Set(st.visible);
  const colMap = new Map(allCols.map((c) => [c.key, c]));
  return st.order.filter((k) => visSet.has(k)).map((k) => colMap.get(k)).filter(Boolean);
}

export function openColumnPickerModal({ datasetKey, allCols, title = '', onChange }) {
  let colState = loadSavedColumnState(datasetKey, allCols);
  const colMap = new Map(allCols.map((c) => [c.key, c]));
  let dragSrcKey = null;

  function renderListHtml() {
    const visSet = new Set(colState.visible);
    return colState.order.map((key, idx) => {
      const col = colMap.get(key);
      if (!col) return '';
      const isChecked = visSet.has(key);
      return `
        <div class="col-picker-item" draggable="true" data-cp-key="${escapeHtml(key)}">
          <span class="drag-handle" title="Drag to reorder">⋮⋮</span>
          <label class="checkbox-row" style="flex:1; min-height:28px;">
            <input type="checkbox" class="cp-check" value="${escapeHtml(key)}" ${isChecked ? 'checked' : ''} />
            <span style="font-size:0.86rem; font-weight:600;">${escapeHtml(col.label)}</span>
          </label>
          <div style="display:flex; gap:0.2rem;">
            <button type="button" class="btn btn-ghost btn-sm" data-cp-move="up" data-cp-key="${escapeHtml(key)}" ${idx === 0 ? 'disabled' : ''}>${iconSvg('arrow-up', 13)}</button>
            <button type="button" class="btn btn-ghost btn-sm" data-cp-move="down" data-cp-key="${escapeHtml(key)}" ${idx === colState.order.length - 1 ? 'disabled' : ''}>${iconSvg('arrow-down', 13)}</button>
          </div>
        </div>
      `;
    }).join('');
  }

  openModal({
    title: title || t('ana.chooseColumns'),
    size: 'md',
    body: `
      <p class="text-secondary" style="font-size:0.83rem; margin-bottom:0.85rem;">${escapeHtml(t('prt.dragHint'))}</p>
      <div id="cp-list-host" style="display:grid; gap:0.4rem;"></div>
    `,
    footer: `
      <button type="button" class="btn btn-secondary" id="btn-cp-reset" style="margin-right:auto;">${escapeHtml(t('common.reset'))}</button>
      <button type="button" class="btn btn-secondary" data-close-cp>${escapeHtml(t('common.cancel'))}</button>
      <button type="button" class="btn btn-primary" id="btn-cp-save">${iconSvg('check', 15)} ${escapeHtml(t('common.save'))}</button>
    `,
    onMount: (dialog, close) => {
      const host = dialog.querySelector('#cp-list-host');

      function refreshList() {
        host.innerHTML = renderListHtml();
        host.querySelectorAll('.cp-check').forEach((cb) => {
          cb.addEventListener('change', () => {
            if (cb.checked) {
              if (!colState.visible.includes(cb.value)) colState.visible.push(cb.value);
            } else if (colState.visible.length > 1) {
              colState.visible = colState.visible.filter((k) => k !== cb.value);
            } else {
              cb.checked = true;
            }
          });
        });

        host.querySelectorAll('[data-cp-move]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const k = btn.dataset.cpKey;
            const i = colState.order.indexOf(k);
            const swap = btn.dataset.cpMove === 'up' ? i - 1 : i + 1;
            if (i < 0 || swap < 0 || swap >= colState.order.length) return;
            const tmp = colState.order[i];
            colState.order[i] = colState.order[swap];
            colState.order[swap] = tmp;
            refreshList();
          });
        });

        host.querySelectorAll('.col-picker-item').forEach((item) => {
          item.addEventListener('dragstart', (e) => {
            dragSrcKey = item.dataset.cpKey;
            item.classList.add('dragging');
            e.dataTransfer.effectAllowed = 'move';
          });
          item.addEventListener('dragend', () => {
            item.classList.remove('dragging');
            dragSrcKey = null;
          });
          item.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
          });
          item.addEventListener('drop', (e) => {
            e.preventDefault();
            const targetKey = item.dataset.cpKey;
            if (!dragSrcKey || dragSrcKey === targetKey) return;
            const fromIdx = colState.order.indexOf(dragSrcKey);
            const toIdx = colState.order.indexOf(targetKey);
            if (fromIdx === -1 || toIdx === -1) return;
            colState.order.splice(fromIdx, 1);
            colState.order.splice(toIdx, 0, dragSrcKey);
            refreshList();
          });
        });
      }

      dialog.querySelector('[data-close-cp]').addEventListener('click', close);
      dialog.querySelector('#btn-cp-reset').addEventListener('click', () => {
        colState = resetColumnState(datasetKey, allCols);
        refreshList();
      });
      dialog.querySelector('#btn-cp-save').addEventListener('click', () => {
        saveColumnState(datasetKey, colState);
        close();
        if (typeof onChange === 'function') onChange(colState);
      });

      refreshList();
    }
  });
}
