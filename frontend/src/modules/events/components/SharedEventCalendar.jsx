import { useState, useMemo, useEffect } from 'react';
import { eventsApi } from '../services/eventsApi';
import { formatDateIST, getTodayISTIso } from '../../../shared/utils/dateTime';

export const EVENT_CATEGORIES = [
  { key: 'CEREMONIAL', label: 'National Days', bg: '#fee2e2', text: '#991b1b', dot: '#ef4444' },
  { key: 'PROTOCOL', label: 'GOH & Duty', bg: '#e0e7ff', text: '#3730a3', dot: '#4f46e5' },
  { key: 'SSCD', label: 'SSCD', bg: '#dcfce7', text: '#166534', dot: '#22c55e' },
  { key: 'TRAINING_SPORTS', label: 'Unit & Training', bg: '#fef3c7', text: '#92400e', dot: '#f59e0b' },
];

const CATEGORY_COLORS = {
  ...Object.fromEntries(EVENT_CATEGORIES.map((c) => [c.key, c])),
  CAMP_PREP: { label: 'Camp Prep', bg: '#f3e8ff', text: '#6b21a8', dot: '#a855f7' },
  camp: { label: 'Battalion Camp', bg: '#ecfdf5', text: '#065f46', dot: '#10b981' },
};

function matchesCatalogYear(entry, selectedYear) {
  return entry.repeatYearly || Number(entry.year) === Number(selectedYear);
}

export default function SharedEventCalendar({
  items = [],
  catalogItems = null,
  onSelectEvent = () => {},
  onPlanEvent = null,
}) {
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [openDropdownCategory, setOpenDropdownCategory] = useState(null);
  const [fetchedCatalog, setFetchedCatalog] = useState([]);

  // Jumped date highlight state
  const [highlightedDate, setHighlightedDate] = useState(null);

  // Modal for a listed catalog event (Schedule Coming Soon)
  const [quickDateModal, setQuickDateModal] = useState(null);

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  // Auto-load DB event catalog when caller does not pass catalogItems (e.g., Cadet calendar views)
  useEffect(() => {
    if (catalogItems !== null) return undefined;
    let cancelled = false;
    eventsApi
      .getEventCatalog()
      .then((res) => {
        if (!cancelled && Array.isArray(res?.data)) {
          setFetchedCatalog(res.data);
        }
      })
      .catch(() => {
        // Keep calendar usable with published items even if catalog fetch fails
      });
    return () => {
      cancelled = true;
    };
  }, [catalogItems]);

  const activeCatalog = useMemo(
    () => (catalogItems !== null ? catalogItems : fetchedCatalog),
    [catalogItems, fetchedCatalog]
  );

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest('.category-dropdown-container')) {
        setOpenDropdownCategory(null);
      }
    };
    if (openDropdownCategory) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [openDropdownCategory]);

  // All published/scheduled events for current month & year
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const d = new Date(item.date);
      return d.getMonth() === selectedMonth && d.getFullYear() === selectedYear;
    });
  }, [items, selectedMonth, selectedYear]);

  // Catalog entries belonging to the active filter dropdown
  const dropdownItemsByCategory = useMemo(() => {
    const map = {};
    EVENT_CATEGORIES.forEach((c) => {
      map[c.key] = activeCatalog.filter(
        (entry) => entry.category === c.key && matchesCatalogYear(entry, selectedYear)
      );
    });
    return map;
  }, [activeCatalog, selectedYear]);

  // Calendar days generation with DB Event Settings overlay
  const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(selectedYear, selectedMonth, 1).getDay(); // 0 = Sun

  const dayGrid = useMemo(() => {
    const grid = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
      grid.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

      const dayItems = filteredItems.filter((item) => {
        const itemDateStr = new Date(item.date).toISOString().slice(0, 10);
        return itemDateStr === dateStr;
      });

      const publishedTitles = new Set(dayItems.map((it) => String(it.title || '').trim().toLowerCase()));

      const plannedCatalog = activeCatalog.filter((entry) => {
        if (!matchesCatalogYear(entry, selectedYear)) return false;
        if (Number(entry.month) !== selectedMonth + 1 || Number(entry.day) !== day) return false;
        // Hide planned stub if already published on the same date with the same title
        return !publishedTitles.has(String(entry.title || '').trim().toLowerCase());
      });

      grid.push({
        day,
        dateStr,
        items: dayItems,
        plannedCatalog,
      });
    }
    return grid;
  }, [selectedYear, selectedMonth, daysInMonth, firstDayOfWeek, filteredItems, activeCatalog]);

  const handlePrevMonth = () => {
    if (selectedMonth === 0) {
      setSelectedMonth(11);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 11) {
      setSelectedMonth(0);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const handleJumpToCatalogEvent = (entry) => {
    setOpenDropdownCategory(null);
    const targetMonth = Number(entry.month) - 1;
    setSelectedMonth(targetMonth);
    const targetDateStr = `${selectedYear}-${String(entry.month).padStart(2, '0')}-${String(entry.day).padStart(2, '0')}`;
    setHighlightedDate(targetDateStr);
    setTimeout(() => {
      setHighlightedDate((curr) => (curr === targetDateStr ? null : curr));
    }, 4000);
  };

  const handleDayClick = (cell) => {
    if (!cell) return;
    if (cell.items && cell.items.length > 0) {
      onSelectEvent(cell.items[0]);
      return;
    }
    if (cell.plannedCatalog && cell.plannedCatalog.length > 0) {
      setQuickDateModal({
        dateStr: cell.dateStr,
        day: cell.day,
        entry: cell.plannedCatalog[0],
      });
    }
  };

  const todayIso = getTodayISTIso();
  const monthCatalogCount = dayGrid.reduce(
    (sum, cell) => sum + (cell ? cell.plannedCatalog.length : 0),
    0
  );

  return (
    <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '20px 24px', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
      {/* Calendar Header Controls */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            className="btn-icon"
            style={{ padding: '6px 12px', fontSize: '0.85rem' }}
            onClick={handlePrevMonth}
          >
            ◀ Prev
          </button>
          <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: 'var(--navy, #1a237e)' }}>
            📅 {monthNames[selectedMonth]} {selectedYear}
          </h2>
          <button
            type="button"
            className="btn-icon"
            style={{ padding: '6px 12px', fontSize: '0.85rem' }}
            onClick={handleNextMonth}
          >
            Next ▶
          </button>
        </div>

        {/* Category Jump Dropdowns (keeps all categories visible on the calendar) */}
        <div className="category-dropdown-container" style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Jump to:</span>
          {EVENT_CATEGORIES.map((category) => {
            const cat = category.key;
            const catItems = dropdownItemsByCategory[cat] || [];
            const isOpen = openDropdownCategory === cat;

            return (
              <div key={cat} style={{ position: 'relative' }}>
                <button
                  type="button"
                  className={`category-pill${isOpen ? ' active' : ''}`}
                  style={{
                    fontSize: '0.72rem',
                    padding: '4px 10px',
                    borderRadius: 4,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                  }}
                  onClick={() => setOpenDropdownCategory((prev) => (prev === cat ? null : cat))}
                >
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: category.dot, flexShrink: 0 }} />
                  <span>{category.label}</span>
                  <span style={{ fontSize: '0.62rem', opacity: isOpen ? 1 : 0.65 }}>
                    {isOpen ? '▲' : '▼'}
                  </span>
                </button>

                {isOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 6px)',
                      right: 0,
                      background: '#ffffff',
                      borderRadius: 8,
                      boxShadow: '0 12px 28px -4px rgba(15, 23, 42, 0.16), 0 4px 12px -2px rgba(15, 23, 42, 0.08)',
                      border: '1px solid #cbd5e1',
                      width: 295,
                      zIndex: 60,
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        padding: '9px 12px',
                        background: '#f8fafc',
                        borderBottom: '1px solid #e2e8f0',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#1e293b', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: category.dot }} />
                        {category.label} ({catItems.length})
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenDropdownCategory(null);
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          fontSize: '0.85rem',
                          color: '#94a3b8',
                          cursor: 'pointer',
                          padding: 2,
                        }}
                      >
                        ✕
                      </button>
                    </div>

                    <div style={{ padding: '6px', display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 260, overflowY: 'auto' }}>
                      {catItems.length === 0 ? (
                        <div style={{ padding: '12px 10px', fontSize: '0.78rem', color: '#64748b', textAlign: 'center' }}>
                          No events listed for {selectedYear}.
                        </div>
                      ) : (
                        catItems.map((entry) => {
                          const dateLabel = `${String(entry.day).padStart(2, '0')}-${String(entry.month).padStart(2, '0')}-${selectedYear}`;
                          return (
                            <div
                              key={entry._id || entry.key}
                              onClick={() => handleJumpToCatalogEvent(entry)}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '8px 10px',
                                borderRadius: 6,
                                cursor: 'pointer',
                                transition: 'background 0.15s ease, border-color 0.15s ease',
                                border: '1px solid transparent',
                              }}
                              onMouseEnter={(e) => {
                                e.currentTarget.style.background = category.bg;
                                e.currentTarget.style.borderColor = category.dot;
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.background = 'transparent';
                                e.currentTarget.style.borderColor = 'transparent';
                              }}
                              title={`Jump to ${dateLabel}`}
                            >
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {entry.title}
                                </div>
                                <div style={{ fontSize: '0.68rem', color: '#64748b' }}>
                                  {dateLabel} • {entry.repeatYearly ? 'Yearly' : 'One-time'}
                                </div>
                              </div>
                              <span style={{ fontSize: '0.72rem', color: category.text, fontWeight: 600, flexShrink: 0, marginLeft: 8 }}>
                                Jump →
                              </span>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Weekday Names Header */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6, marginBottom: 8, textAlign: 'center' }}>
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => (
          <div key={d} style={{ fontSize: '0.78rem', fontWeight: 700, color: i === 0 ? '#b91c1c' : '#475569' }}>
            {d}
          </div>
        ))}
      </div>

      {/* Month Days Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6 }}>
        {dayGrid.map((cell, idx) => {
          if (!cell) {
            return <div key={`empty-${idx}`} style={{ minHeight: 75, background: '#f8fafc', borderRadius: 6, opacity: 0.5 }} />;
          }

          const hasEvents = cell.items.length > 0;
          const hasPlanned = cell.plannedCatalog.length > 0;
          const isToday = cell.dateStr === todayIso;
          const isHighlighted = highlightedDate === cell.dateStr;
          const isClickable = hasEvents || hasPlanned;

          return (
            <div
              key={cell.dateStr}
              style={{
                minHeight: 80,
                background: isHighlighted || isToday ? '#eff6ff' : '#ffffff',
                border: isHighlighted || isToday
                  ? '2px solid #2563eb'
                  : hasEvents || hasPlanned
                  ? '1.5px solid #cbd5e1'
                  : '1px solid #f1f5f9',
                boxShadow: isHighlighted ? '0 0 0 3px rgba(37, 99, 235, 0.25)' : 'none',
                borderRadius: 6,
                padding: '6px 8px',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                cursor: isClickable ? 'pointer' : 'default',
                transition: 'all 0.15s ease',
              }}
              onClick={isClickable ? () => handleDayClick(cell) : undefined}
              title={
                hasEvents
                  ? cell.items[0].title
                  : hasPlanned
                  ? `${cell.plannedCatalog[0].title} (${onPlanEvent ? 'Click to plan' : 'Schedule Coming Soon'})`
                  : undefined
              }
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span
                  style={{
                    fontSize: '0.78rem',
                    fontWeight: isHighlighted || isToday ? 800 : 600,
                    color: isHighlighted || isToday ? '#1d4ed8' : '#334155',
                  }}
                >
                  {cell.day}
                </span>
                {isHighlighted ? (
                  <span style={{ fontSize: '0.6rem', fontWeight: 700, background: '#2563eb', color: '#fff', padding: '1px 5px', borderRadius: 3 }}>
                    JUMPED
                  </span>
                ) : isToday ? (
                  <span style={{ fontSize: '0.6rem', fontWeight: 700, background: '#2563eb', color: '#fff', padding: '1px 4px', borderRadius: 3 }}>
                    TODAY
                  </span>
                ) : null}
              </div>

              {/* Published / Active Scheduled Events */}
              {cell.items.map((item) => {
                const badge = CATEGORY_COLORS[item.category || item.itemType] || CATEGORY_COLORS.CEREMONIAL;
                return (
                  <div
                    key={item.id}
                    title={`${item.title} (${item.venue || 'AUS Campus'})`}
                    style={{
                      background: badge.bg,
                      color: badge.text,
                      fontSize: '0.68rem',
                      fontWeight: 600,
                      padding: '2px 5px',
                      borderRadius: 3,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      borderLeft: `3px solid ${badge.dot}`,
                    }}
                  >
                    {item.title}
                  </div>
                );
              })}

              {/* Listed Events from Event Settings (shown directly in category color) */}
              {cell.plannedCatalog.map((entry) => {
                const badge = CATEGORY_COLORS[entry.category] || CATEGORY_COLORS.CEREMONIAL;
                return (
                  <div
                    key={entry._id || entry.key}
                    title={`${entry.title} — Schedule Coming Soon`}
                    style={{
                      background: badge.bg,
                      color: badge.text,
                      border: `1px dashed ${badge.dot}`,
                      fontSize: '0.66rem',
                      fontWeight: 600,
                      padding: '2px 5px',
                      borderRadius: 3,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {entry.title}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Month Summary Bar */}
      <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', color: '#64748b', flexWrap: 'wrap', gap: 8 }}>
        <div>
          Showing <strong>{filteredItems.length}</strong> published
          {monthCatalogCount > 0 ? <> • <strong>{monthCatalogCount}</strong> marked</> : null}{' '}
          in {monthNames[selectedMonth]} {selectedYear}.
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          {EVENT_CATEGORIES.map((c) => (
            <span key={c.key} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: c.dot }} /> {c.label}
            </span>
          ))}
          <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#64748b' }}>
            <span style={{ width: 10, height: 8, borderRadius: 2, background: '#f1f5f9', border: '1px dashed #64748b' }} /> Dashed = Schedule Coming Soon
          </span>
        </div>
      </div>

      {/* Modal for Marked Catalog Event */}
      {quickDateModal?.entry && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(15, 23, 42, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: 16,
          }}
          onClick={() => setQuickDateModal(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: 10,
              padding: 24,
              maxWidth: 420,
              width: '100%',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
              border: '1px solid #e2e8f0',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#1e293b' }}>
                {quickDateModal.entry.title}
              </h3>
              <button
                type="button"
                onClick={() => setQuickDateModal(null)}
                style={{ background: 'none', border: 'none', fontSize: '1.1rem', cursor: 'pointer', color: '#94a3b8' }}
              >
                ✕
              </button>
            </div>

            <p style={{ margin: '0 0 12px 0', fontSize: '0.85rem', color: '#475569' }}>
              Date: <strong style={{ color: '#0f172a' }}>{formatDateIST(quickDateModal.dateStr)}</strong>
            </p>

            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 6, padding: '12px 14px', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: CATEGORY_COLORS[quickDateModal.entry.category]?.text || '#334155', background: CATEGORY_COLORS[quickDateModal.entry.category]?.bg || '#e2e8f0', padding: '2px 8px', borderRadius: 999 }}>
                  {CATEGORY_COLORS[quickDateModal.entry.category]?.label || quickDateModal.entry.category}
                </span>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#1d4ed8', background: '#dbeafe', padding: '2px 8px', borderRadius: 999 }}>
                  Schedule Coming Soon
                </span>
              </div>
              {quickDateModal.entry.description ? (
                <p style={{ margin: 0, fontSize: '0.82rem', color: '#475569', lineHeight: 1.45 }}>
                  {quickDateModal.entry.description}
                </p>
              ) : (
                <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748b' }}>
                  {onPlanEvent
                    ? 'Launch Sarthi AI to prepare the agenda, dress code, and duty squad for this event.'
                    : 'Event details and reporting time will be shared here soon.'}
                </p>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '7px 14px', fontSize: '0.84rem' }}
                onClick={() => setQuickDateModal(null)}
              >
                Close
              </button>
              {onPlanEvent && (
                <button
                  type="button"
                  className="btn-primary"
                  style={{ padding: '8px 18px', fontSize: '0.84rem', fontWeight: 600 }}
                  onClick={() => {
                    const params = {
                      date: quickDateModal.dateStr,
                      eventKey: quickDateModal.entry?.key || null,
                      title: quickDateModal.entry?.title || null,
                      category: quickDateModal.entry?.category || null,
                    };
                    setQuickDateModal(null);
                    onPlanEvent(params);
                  }}
                >
                  Plan &amp; Publish via Sarthi AI
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
