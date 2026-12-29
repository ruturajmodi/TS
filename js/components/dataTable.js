/**
 * Reusable DataTable Component
 * Supports: Live Search, Multi-Dropdown Filters, Column Sorting,
 * Pagination, Responsive Mobile Card View, and Row Action Callbacks.
 */
import { debounce, escapeHtml } from '../utils/dom.js';
import { iconSvg } from './icons.js';
import { emptyStateHtml } from './stateViews.js';
import { t } from '../core/i18n.js';

export function mountDataTable(container, {
  columns = [],
  rows = [],
  filters = [],
  searchFields = [],
  searchPlaceholder = t('common.search'),
  pageSize = 8,
  defaultSort = null,
  emptyIcon = 'inbox',
  emptyTitle = t('common.emptyTitle'),
  emptyDesc = t('common.emptyDesc'),
  onRowAction = null
}) {
  const localState = {
    query: '',
    filterValues: {},
    sortKey: defaultSort?.key || null,
    sortDir: defaultSort?.dir || 'desc',
    page: 1
  };

  filters.forEach((f) => {
    localState.filterValues[f.key] = '';
  });

  function getFilteredAndSorted() {
    const q = localState.query.trim().toLowerCase();
    let list = rows.filter((row) => {
      for (const f of filters) {
        const selected = localState.filterValues[f.key];
        if (selected && String(row[f.key] ?? '') !== selected) {
          return false;
        }
      }
      if (!q) return true;
      const targets = searchFields.length ? searchFields : columns.map((c) => c.key);
      return targets.some((key) => String(row[key] ?? '').toLowerCase().includes(q));
    });

    if (localState.sortKey) {
      const key = localState.sortKey;
      const dir = localState.sortDir === 'asc' ? 1 : -1;
      list = [...list].sort((a, b) => {
        const va = String(a[key] ?? '');
        const vb = String(b[key] ?? '');
        return va.localeCompare(vb, undefined, { numeric: true, sensitivity: 'base' }) * dir;
      });
    }
    return list;
  }

  function render() {
    const filtered = getFilteredAndSorted();
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    if (localState.page > totalPages) localState.page = totalPages;

    const start = (localState.page - 1) * pageSize;
    const pageRows = filtered.slice(start, start + pageSize);

    const filterHtml = filters.map((f) => {
      const opts = [
        `<option value="">${escapeHtml(f.allLabel || t('common.allStatuses'))}</option>`,
        ...f.options.map((o) => {
          const sel = localState.filterValues[f.key] === String(o.value) ? 'selected' : '';
          return `<option value="${escapeHtml(o.value)}" ${sel}>${escapeHtml(o.label)}</option>`;
        })
      ].join('');
      return `<select class="select dt-filter" data-filter-key="${escapeHtml(f.key)}" aria-label="${escapeHtml(f.label)}">${opts}</select>`;
    }).join('');

    const headHtml = columns.map((col) => {
      const sortable = col.sortable ? 'sortable' : '';
      const indicator = localState.sortKey === col.key
        ? (localState.sortDir === 'asc' ? ' ▲' : ' ▼')
        : '';
      return `<th class="${sortable}" data-sort-key="${col.sortable ? escapeHtml(col.key) : ''}">${escapeHtml(col.label)}${indicator}</th>`;
    }).join('');

    const bodyHtml = pageRows.length
      ? pageRows.map((row) => {
          const cells = columns.map((col) => {
            const content = typeof col.render === 'function'
              ? col.render(row)
              : escapeHtml(row[col.key] ?? '—');
            const cls = col.isAction ? 'cell-actions' : (col.className || '');
            return `<td class="${cls}" data-label="${escapeHtml(col.label)}">${content}</td>`;
          }).join('');
          return `<tr data-row-id="${escapeHtml(row.id || '')}">${cells}</tr>`;
        }).join('')
      : '';

    const showingFrom = total === 0 ? 0 : start + 1;
    const showingTo = Math.min(total, start + pageSize);

    container.innerHTML = `
      <div class="table-toolbar">
        <div class="search-box">
          <span class="search-box-icon">${iconSvg('search', 16)}</span>
          <input type="search" class="input dt-search" value="${escapeHtml(localState.query)}" placeholder="${escapeHtml(searchPlaceholder)}" aria-label="${escapeHtml(searchPlaceholder)}" />
        </div>
        ${filters.length ? `<div class="filter-group">${filterHtml}</div>` : ''}
      </div>
      ${pageRows.length ? `
        <div class="table-wrap">
          <table class="data-table responsive-cards">
            <thead><tr>${headHtml}</tr></thead>
            <tbody>${bodyHtml}</tbody>
          </table>
        </div>
        <div class="pagination-bar">
          <span class="tabular">${escapeHtml(t('common.showing'))} <strong>${showingFrom}–${showingTo}</strong> ${escapeHtml(t('common.of'))} <strong>${total}</strong> ${escapeHtml(t('common.records'))}</span>
          <div class="pagination-controls">
            <button type="button" class="btn btn-secondary btn-sm dt-prev" ${localState.page <= 1 ? 'disabled' : ''}>${escapeHtml(t('common.prev'))}</button>
            <span class="tabular" style="padding: 0 0.45rem;">${localState.page} / ${totalPages}</span>
            <button type="button" class="btn btn-secondary btn-sm dt-next" ${localState.page >= totalPages ? 'disabled' : ''}>${escapeHtml(t('common.next'))}</button>
          </div>
        </div>
      ` : emptyStateHtml({ icon: emptyIcon, title: emptyTitle, description: emptyDesc })}
    `;

    // Bind Search
    const searchInput = container.querySelector('.dt-search');
    if (searchInput) {
      searchInput.addEventListener('input', debounce((e) => {
        localState.query = e.target.value;
        localState.page = 1;
        render();
        const nextInput = container.querySelector('.dt-search');
        if (nextInput) {
          nextInput.focus();
          nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
        }
      }, 180));
    }

    // Bind Filters
    container.querySelectorAll('.dt-filter').forEach((sel) => {
      sel.addEventListener('change', (e) => {
        localState.filterValues[e.target.dataset.filterKey] = e.target.value;
        localState.page = 1;
        render();
      });
    });

    // Bind Sorting
    container.querySelectorAll('th.sortable').forEach((th) => {
      th.addEventListener('click', () => {
        const key = th.dataset.sortKey;
        if (!key) return;
        if (localState.sortKey === key) {
          localState.sortDir = localState.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          localState.sortKey = key;
          localState.sortDir = 'asc';
        }
        render();
      });
    });

    // Bind Pagination
    const prevBtn = container.querySelector('.dt-prev');
    const nextBtn = container.querySelector('.dt-next');
    if (prevBtn) prevBtn.addEventListener('click', () => { localState.page -= 1; render(); });
    if (nextBtn) nextBtn.addEventListener('click', () => { localState.page += 1; render(); });

    // Bind Row Actions
    if (typeof onRowAction === 'function') {
      container.querySelectorAll('[data-action]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const action = btn.dataset.action;
          const rowId = btn.dataset.id || btn.closest('tr')?.dataset.rowId;
          const row = rows.find((r) => String(r.id) === String(rowId));
          if (row) onRowAction(action, row);
        });
      });
    }
  }

  render();
  return { refresh: render };
}
