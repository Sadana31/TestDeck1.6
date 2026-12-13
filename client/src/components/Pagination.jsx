import { t } from '../i18n/index.js';

export const PAGE_SIZES = [10, 25, 50, 100];

// Rows-per-page selector and previous/next buttons. page starts at 1.
export default function Pagination({ page, pageSize, total, onPage, onPageSize }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total ? (page - 1) * pageSize + 1 : 0, to = Math.min(total, page * pageSize);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-3 py-2 text-sm text-slate-600">
      <label className="flex items-center gap-2">{t('page.rows')}
        <select className="input !w-20 !py-1" value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))}>{PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}</select>
      </label>
      <div className="flex items-center gap-2">
        <span>{t('page.range', { from, to, total })}</span>
        <button className="btn !px-2.5" disabled={page <= 1} onClick={() => onPage(1)} title={t('page.first')} aria-label={t('page.first')}>«</button>
        <button className="btn !px-2.5" disabled={page <= 1} onClick={() => onPage(page - 1)} title={t('page.prev')} aria-label={t('page.prev')}>‹</button>
        <span className="tabular-nums">{page} / {pages}</span>
        <button className="btn !px-2.5" disabled={page >= pages} onClick={() => onPage(page + 1)} title={t('page.next')} aria-label={t('page.next')}>›</button>
        <button className="btn !px-2.5" disabled={page >= pages} onClick={() => onPage(pages)} title={t('page.last')} aria-label={t('page.last')}>»</button>
      </div>
    </div>
  );
}

// For lists that are already in memory (users, suites, cycle results).
import { useEffect, useState } from 'react';
export function usePaged(items, initial = 25) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initial);
  useEffect(() => { if ((page - 1) * pageSize >= items.length && page > 1) setPage(1); }, [items.length, page, pageSize]);
  return { rows: items.slice((page - 1) * pageSize, page * pageSize),
    bar: <Pagination page={page} pageSize={pageSize} total={items.length} onPage={setPage} onPageSize={(n) => { setPageSize(n); setPage(1); }} /> };
}
