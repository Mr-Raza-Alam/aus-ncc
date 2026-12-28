import React, { useMemo } from 'react';
import './Pagination.css';

/**
 * Reusable LeetCode-style Pagination Bar
 * Displays: "Showing X–Y of N" and [‹ Prev] [1] [2] … [Next ›]
 */
export default function Pagination({
  currentPage = 1,
  totalItems = 0,
  pageSize = 10,
  onPageChange = () => {},
  itemLabel = 'records',
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);

  const pageTokens = useMemo(() => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const tokens = [1];
    if (safePage > 3) tokens.push('ellipsis-left');
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let p = start; p <= end; p += 1) {
      tokens.push(p);
    }
    if (safePage < totalPages - 2) tokens.push('ellipsis-right');
    tokens.push(totalPages);
    return tokens;
  }, [safePage, totalPages]);

  if (totalItems === 0) return null;

  const startIdx = (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);

  return (
    <div className="aus-pagination-bar" role="navigation" aria-label="Pagination">
      <span className="aus-pagination-info">
        Showing <strong>{startIdx}–{endIdx}</strong> of <strong>{totalItems}</strong> {itemLabel}
      </span>

      {totalPages > 1 && (
        <div className="aus-pagination-controls">
          <button
            type="button"
            className="aus-page-btn aus-page-nav"
            disabled={safePage === 1}
            onClick={() => onPageChange(safePage - 1)}
            aria-label="Previous page"
          >
            ‹ Prev
          </button>

          {pageTokens.map((tok) =>
            typeof tok === 'string' ? (
              <span key={tok} className="aus-page-ellipsis" aria-hidden="true">
                …
              </span>
            ) : (
              <button
                key={tok}
                type="button"
                className={`aus-page-btn${tok === safePage ? ' active' : ''}`}
                aria-current={tok === safePage ? 'page' : undefined}
                onClick={() => onPageChange(tok)}
              >
                {tok}
              </button>
            )
          )}

          <button
            type="button"
            className="aus-page-btn aus-page-nav"
            disabled={safePage === totalPages}
            onClick={() => onPageChange(safePage + 1)}
            aria-label="Next page"
          >
            Next ›
          </button>
        </div>
      )}
    </div>
  );
}
