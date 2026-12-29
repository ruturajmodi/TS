/**
 * Global Search across Inward, Outward, Worksheets, Master Register & Online Files
 */
import { CATEGORIES, runGlobalSearch } from '../services/correspondenceService.js';
import { getLang, labelCategory, labelStatus, t } from '../core/i18n.js';
import { router } from '../core/router.js';
import { debounce, escapeHtml } from '../utils/dom.js';
import { formatDate } from '../utils/date.js';
import { iconSvg } from '../components/icons.js';
import { openModal } from '../components/modal.js';
import { emptyStateHtml } from '../components/stateViews.js';
import { openCorrespondenceDetailModal } from './dashboard.js';

export function openGlobalSearchModal({ onOpenFile = null } = {}) {
  const lang = getLang();

  const body = `
    <div style="display:flex; flex-direction:column; gap:0.75rem;">
      <div class="search-box" style="max-width:100%;">
        <span class="search-box-icon">${iconSvg('search', 16)}</span>
        <input type="search" id="gs-query" class="input" placeholder="${escapeHtml(t('search.placeholder'))}" autocomplete="off" />
      </div>

      <div class="filter-group">
        <select id="gs-scope" class="select">
          <option value="all">${escapeHtml(t('search.allScopes'))}</option>
          <option value="inward">${escapeHtml(t('nav.inward'))}</option>
          <option value="worksheets">${escapeHtml(t('nav.worksheets'))}</option>
          <option value="outward">${escapeHtml(t('nav.outward'))}</option>
          <option value="master">${escapeHtml(t('nav.master'))}</option>
          <option value="files">${escapeHtml(t('nav.files'))}</option>
        </select>

        <select id="gs-category" class="select">
          <option value="">${escapeHtml(t('common.allCategories'))}</option>
          ${CATEGORIES.map((c) => `<option value="${c}">${escapeHtml(labelCategory(c))}</option>`).join('')}
        </select>

        <input type="date" id="gs-date" class="input" aria-label="${escapeHtml(t('field.date'))}" />
      </div>

      <div id="gs-meta" class="text-muted" style="font-size:0.8rem;"></div>
      <div id="gs-results" style="display:flex; flex-direction:column; gap:0.5rem; max-height:420px; overflow-y:auto;"></div>
    </div>
  `;

  openModal({
    title: t('search.globalTitle'),
    size: 'lg',
    body,
    onMount: (dialog, close) => {
      const qInput = dialog.querySelector('#gs-query');
      const scopeSel = dialog.querySelector('#gs-scope');
      const catSel = dialog.querySelector('#gs-category');
      const dateInput = dialog.querySelector('#gs-date');
      const metaEl = dialog.querySelector('#gs-meta');
      const resEl = dialog.querySelector('#gs-results');

      const execute = async () => {
        const list = await runGlobalSearch(qInput.value, {
          scope: scopeSel.value,
          category: catSel.value,
          date: dateInput.value
        });

        metaEl.textContent = `${list.length} ${t('search.resultsFound')}`;

        if (!list.length) {
          resEl.innerHTML = emptyStateHtml({ icon: 'search' });
          return;
        }

        resEl.innerHTML = list.slice(0, 40).map((item, idx) => `
          <div class="search-result-item">
            <div style="min-width:0; flex:1;">
              <div style="display:flex; flex-wrap:wrap; align-items:center; gap:0.4rem; margin-bottom:0.2rem;">
                <span class="badge badge-brand">${escapeHtml(t(`nav.${item.kind}`, item.kind))}</span>
                <span class="mono" style="font-weight:700; font-size:0.84rem;">${escapeHtml(item.number)}</span>
                <span class="text-muted tabular" style="font-size:0.76rem;">${escapeHtml(formatDate(item.date, lang))}</span>
                ${item.fileNumber ? `<span class="badge badge-neutral mono">${escapeHtml(item.fileNumber)}</span>` : ''}
                <span class="badge badge-info">${escapeHtml(labelStatus(item.status))}</span>
              </div>
              <div style="font-weight:600; font-size:0.88rem;">${escapeHtml(item.subject)}</div>
              <div class="text-muted" style="font-size:0.78rem;">${escapeHtml(item.party)} · ${escapeHtml(labelCategory(item.category))}</div>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" data-open-idx="${idx}">
              ${iconSvg('arrow-right', 14)} ${escapeHtml(t('search.openRecord'))}
            </button>
          </div>
        `).join('');

        resEl.querySelectorAll('[data-open-idx]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const item = list[Number(btn.dataset.openIdx)];
            if (!item) return;
            close();
            if (item.kind === 'files' && typeof onOpenFile === 'function') {
              onOpenFile(item.id);
            } else if (item.kind === 'files') {
              router.navigate('files');
              openCorrespondenceDetailModal(item.record);
            } else {
              openCorrespondenceDetailModal(item.record);
            }
          });
        });
      };

      const debouncedExec = debounce(execute, 160);
      qInput.addEventListener('input', debouncedExec);
      scopeSel.addEventListener('change', execute);
      catSel.addEventListener('change', execute);
      dateInput.addEventListener('change', execute);

      setTimeout(() => qInput.focus(), 60);
      execute();
    }
  });
}
