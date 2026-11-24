import { useState, useMemo, useEffect } from 'react';

const CATEGORY_COLORS = {
  CEREMONIAL: { label: 'Ceremonial Parade', bg: '#fee2e2', text: '#991b1b', dot: '#ef4444' },
  PROTOCOL: { label: 'University Protocol', bg: '#e0e7ff', text: '#3730a3', dot: '#4f46e5' },
  SSCD: { label: 'Social Service (SSCD)', bg: '#dcfce7', text: '#166534', dot: '#22c55e' },
  TRAINING_SPORTS: { label: 'Training & Sports', bg: '#fef3c7', text: '#92400e', dot: '#f59e0b' },
  CAMP_PREP: { label: 'Camp Preparatory', bg: '#f3e8ff', text: '#6b21a8', dot: '#a855f7' },
  camp: { label: 'Battalion Camp', bg: '#ecfdf5', text: '#065f46', dot: '#10b981' },
};

export const PRE_FIXED_MILESTONES = [
  {
    key: 'REPUBLIC_DAY',
    month: 0, // Jan (0-indexed)
    day: 26,
    name: 'Republic Day Parade',
    category: 'CEREMONIAL',
    icon: '🇮🇳',
    desc: 'Ceremonial parade & national flag salute at university ground.',
  },
  {
    key: 'NCC_DAY',
    month: 3, // Apr
    day: 16,
    name: 'NCC Day Annual Celebration',
    category: 'TRAINING_SPORTS',
    icon: '🎖️',
    desc: 'Annual sports, DST squad competitions, quiz & alumni reception.',
  },
  {
    key: 'CONVOCATION_GUARD',
    month: 3, // Apr
    day: 10,
    name: 'Convocation Guard of Honour',
    category: 'PROTOCOL',
    icon: '⚔️',
    desc: 'VVIP protocol, Quarter Guard salute for Chancellor / Governor.',
  },
  {
    key: 'FIRING_RANGE_DAY',
    month: 4, // May
    day: 18,
    name: '.22 Deluxe Rifle Range Firing',
    category: 'TRAINING_SPORTS',
    icon: '🎯',
    desc: 'Target grouping and application firing practice for Best Marksman trophy.',
  },
  {
    key: 'YOGA_DAY',
    month: 5, // Jun
    day: 21,
    name: 'International Yoga Day',
    category: 'SSCD',
    icon: '🧘',
    desc: 'Mass yoga protocol demonstration & wellness drive.',
  },
  {
    key: 'KARGIL_VIJAY',
    month: 6, // Jul
    day: 26,
    name: 'Kargil Vijay Diwas',
    category: 'CEREMONIAL',
    icon: '🇮🇳',
    desc: 'Wreath laying & homage to armed forces heroes.',
  },
  {
    key: 'INDEPENDENCE_DAY',
    month: 7, // Aug
    day: 15,
    name: 'Independence Day Parade',
    category: 'CEREMONIAL',
    icon: '🇮🇳',
    desc: 'Ceremonial March Past & Guard of Honour for Hon’ble VC.',
  },
  {
    key: 'BLOOD_DONATION',
    month: 8, // Sep
    day: 12,
    name: 'Voluntary Blood Donation Camp',
    category: 'SSCD',
    icon: '🩸',
    desc: 'Voluntary blood donor mobilization with Silchar Medical College hospital.',
  },
  {
    key: 'SWACHH_BHARAT',
    month: 9, // Oct
    day: 2,
    name: 'Swachh Bharat & Gandhi Jayanti',
    category: 'SSCD',
    icon: '🌱',
    desc: 'Campus lake cleanliness drive & Puneet Sagar Abhiyan.',
  },
  {
    key: 'CONSTITUTION_DAY',
    month: 10, // Nov
    day: 26,
    name: 'Constitution Day (Samvidhan Diwas)',
    category: 'CEREMONIAL',
    icon: '📜',
    desc: 'Preamble reading & legal awareness workshop.',
  },
];

const SUGGESTED_BY_CATEGORY = {
  CEREMONIAL: PRE_FIXED_MILESTONES.filter((m) => m.category === 'CEREMONIAL'),
  PROTOCOL: PRE_FIXED_MILESTONES.filter((m) => m.category === 'PROTOCOL'),
  SSCD: PRE_FIXED_MILESTONES.filter((m) => m.category === 'SSCD'),
  TRAINING_SPORTS: PRE_FIXED_MILESTONES.filter((m) => m.category === 'TRAINING_SPORTS'),
};

export default function SharedEventCalendar({ items = [], onSelectEvent = () => {}, onPlanEvent = null }) {
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [filterCategory, setFilterCategory] = useState('ALL');

  // Vertical card dropdown state for suggested events
  const [showSuggestedDropdown, setShowSuggestedDropdown] = useState(false);

  // Jumped date highlight state
  const [highlightedDate, setHighlightedDate] = useState(null);

  // Quick Action Modal for empty date or unscheduled milestone
  const [quickDateModal, setQuickDateModal] = useState(null); // { dateStr, milestone }

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest('.category-dropdown-container')) {
        setShowSuggestedDropdown(false);
      }
    };
    if (showSuggestedDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showSuggestedDropdown]);

  // Filter items for current month & year
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const d = new Date(item.date);
      const matchMonth = d.getMonth() === selectedMonth && d.getFullYear() === selectedYear;
      if (!matchMonth) return false;
      if (filterCategory === 'ALL') return true;
      return (item.category || item.itemType) === filterCategory;
    });
  }, [items, selectedMonth, selectedYear, filterCategory]);

  // Calendar days generation with pre-fixed milestone detection
  const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(selectedYear, selectedMonth, 1).getDay(); // 0 = Sun

  const dayGrid = useMemo(() => {
    const grid = [];
    // Padding for days before the 1st
    for (let i = 0; i < firstDayOfWeek; i++) {
      grid.push(null);
    }
    // Days 1..N
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      
      // Real scheduled events for this day
      const dayItems = filteredItems.filter((item) => {
        const itemDateStr = new Date(item.date).toISOString().slice(0, 10);
        return itemDateStr === dateStr;
      });

      // Match pre-fixed annual institutional milestone
      const milestone = PRE_FIXED_MILESTONES.find(
        (m) => m.month === selectedMonth && m.day === day
      );

      // Determine if milestone matches filter
      const milestoneMatchesFilter =
        !milestone || filterCategory === 'ALL' || milestone.category === filterCategory;

      grid.push({
        day,
        dateStr,
        items: dayItems,
        milestone: milestoneMatchesFilter ? milestone : null,
      });
    }
    return grid;
  }, [selectedYear, selectedMonth, daysInMonth, firstDayOfWeek, filteredItems, filterCategory]);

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

  // Jump to specific milestone date in the calendar
  const handleJumpToEventDate = (sug) => {
    setShowSuggestedDropdown(false);

    if (sug.month !== undefined && sug.month !== null) {
      setSelectedMonth(sug.month);
    }

    const targetDateStr = `${selectedYear}-${String(sug.month + 1).padStart(2, '0')}-${String(sug.day).padStart(2, '0')}`;
    setHighlightedDate(targetDateStr);

    // Auto-clear highlight ring after 4 seconds
    setTimeout(() => {
      setHighlightedDate((curr) => (curr === targetDateStr ? null : curr));
    }, 4000);
  };

  const handleDayClick = (cell) => {
    if (!cell) return;
    if (cell.items && cell.items.length > 0) {
      onSelectEvent(cell.items[0]);
    } else {
      // Empty date or unscheduled milestone
      setQuickDateModal({
        dateStr: cell.dateStr,
        day: cell.day,
        milestone: cell.milestone || null,
      });
    }
  };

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

        {/* Category Filter Pills & Vertical Suggested Dropdown Container */}
        <div className="category-dropdown-container" style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Filter:</span>
          {['ALL', 'CEREMONIAL', 'PROTOCOL', 'SSCD', 'TRAINING_SPORTS'].map((cat) => {
            const hasSuggestions = cat !== 'ALL' && (SUGGESTED_BY_CATEGORY[cat] || []).length > 0;
            const isSelected = filterCategory === cat;

            return (
              <div key={cat} style={{ position: 'relative' }}>
                <button
                  type="button"
                  className={`category-pill${isSelected ? ' active' : ''}`}
                  style={{
                    fontSize: '0.72rem',
                    padding: '4px 10px',
                    borderRadius: 4,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                  onClick={() => {
                    if (cat === 'ALL') {
                      setFilterCategory('ALL');
                      setShowSuggestedDropdown(false);
                    } else if (filterCategory === cat) {
                      setShowSuggestedDropdown((prev) => !prev);
                    } else {
                      setFilterCategory(cat);
                      setShowSuggestedDropdown(true);
                    }
                  }}
                >
                  <span>{cat === 'ALL' ? 'All Activities' : (CATEGORY_COLORS[cat]?.label || cat)}</span>
                  {hasSuggestions && (
                    <span style={{ fontSize: '0.62rem', opacity: isSelected ? 1 : 0.65 }}>
                      {isSelected && showSuggestedDropdown ? '▲' : '▼'}
                    </span>
                  )}
                </button>

                {/* Vertical Card Dropdown for Suggested Events in this Category */}
                {isSelected && showSuggestedDropdown && hasSuggestions && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 6px)',
                      left: 0,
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
                      <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#1e293b' }}>
                        💡 Suggested {CATEGORY_COLORS[cat]?.label} Events
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowSuggestedDropdown(false);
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
                      {SUGGESTED_BY_CATEGORY[cat].map((sug) => {
                        const dateLabel = `${sug.day} ${monthNames[sug.month]?.slice(0, 3)}`;
                        return (
                          <div
                            key={sug.key}
                            onClick={() => handleJumpToEventDate(sug)}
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
                              e.currentTarget.style.background = '#f0fdf4';
                              e.currentTarget.style.borderColor = '#bbf7d0';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.background = 'transparent';
                              e.currentTarget.style.borderColor = 'transparent';
                            }}
                            title={`Click to jump to ${dateLabel} in calendar`}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span style={{ fontSize: '1.15rem' }}>{sug.icon}</span>
                              <div>
                                <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#1e293b' }}>
                                  {sug.name}
                                </div>
                                <div style={{ fontSize: '0.68rem', color: '#64748b' }}>
                                  📅 {dateLabel} • Fixed Milestone
                                </div>
                              </div>
                            </div>
                            <span style={{ fontSize: '0.72rem', color: '#2563eb', fontWeight: 600 }}>
                              Jump ➔
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    <div style={{ padding: '6px 10px', background: '#f8fafc', borderTop: '1px solid #f1f5f9', fontSize: '0.68rem', color: '#64748b', textAlign: 'center' }}>
                      Select an event to jump directly to its date in the calendar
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
          const isToday =
            new Date().getDate() === cell.day &&
            new Date().getMonth() === selectedMonth &&
            new Date().getFullYear() === selectedYear;

          const isHighlighted = highlightedDate === cell.dateStr;

          return (
            <div
              key={cell.dateStr}
              style={{
                minHeight: 80,
                background: isHighlighted ? '#eff6ff' : isToday ? '#eff6ff' : '#ffffff',
                border: isHighlighted
                  ? '2px solid #2563eb'
                  : isToday
                  ? '2px solid #2563eb'
                  : hasEvents
                  ? '1.5px solid #cbd5e1'
                  : '1px solid #f1f5f9',
                boxShadow: isHighlighted ? '0 0 0 3px rgba(37, 99, 235, 0.25)' : 'none',
                borderRadius: 6,
                padding: '6px 8px',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
              onClick={() => handleDayClick(cell)}
              title={
                hasEvents
                  ? `Click to view ${cell.items[0].title}`
                  : cell.milestone
                  ? `Annual Milestone: ${cell.milestone.name} (Unscheduled). Click to schedule!`
                  : `Empty date: ${cell.dateStr}. Click to schedule activity.`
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
                  <span style={{ fontSize: '0.62rem', fontWeight: 700, background: '#2563eb', color: '#fff', padding: '1px 5px', borderRadius: 3 }}>
                    📍 JUMPED
                  </span>
                ) : isToday ? (
                  <span style={{ fontSize: '0.62rem', fontWeight: 700, background: '#2563eb', color: '#fff', padding: '1px 4px', borderRadius: 3 }}>
                    TODAY
                  </span>
                ) : null}
              </div>

              {/* Active Scheduled Events (Vibrant Category Color) */}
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

              {/* Pre-Fixed Annual Milestone (Grey Badge if not yet scheduled) */}
              {!hasEvents && cell.milestone && (
                <div
                  title={`Fixed Annual Milestone: ${cell.milestone.name} (Unscheduled)`}
                  style={{
                    background: '#f1f5f9',
                    color: '#64748b',
                    border: '1px dashed #cbd5e1',
                    fontSize: '0.66rem',
                    fontWeight: 600,
                    padding: '2px 5px',
                    borderRadius: 3,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 3,
                  }}
                >
                  <span style={{ fontSize: '0.7rem' }}>⚪</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {cell.milestone.name}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Month Summary Bar */}
      <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', color: '#64748b', flexWrap: 'wrap', gap: 8 }}>
        <div>
          Showing <strong>{filteredItems.length}</strong> scheduled activities in {monthNames[selectedMonth]} {selectedYear}.
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef4444' }} /> Ceremonial
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#4f46e5' }} /> Protocol Guard
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#22c55e' }} /> Social Service
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#f59e0b' }} /> Sports &amp; Range
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#94a3b8' }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#cbd5e1', border: '1px dashed #94a3b8' }} /> ⚪ Unscheduled Milestone
          </span>
        </div>
      </div>

      {/* Quick Action Modal for Empty Date or Unscheduled Milestone */}
      {quickDateModal && (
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
                📅 Schedule Event / Activity
              </h3>
              <button
                type="button"
                onClick={() => setQuickDateModal(null)}
                style={{ background: 'none', border: 'none', fontSize: '1.1rem', cursor: 'pointer', color: '#94a3b8' }}
              >
                ✕
              </button>
            </div>

            <p style={{ margin: '0 0 10px 0', fontSize: '0.85rem', color: '#475569' }}>
              Selected Date: <strong style={{ color: '#0f172a' }}>{quickDateModal.dateStr}</strong>
            </p>

            {quickDateModal.milestone ? (
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 6, padding: '10px 12px', marginBottom: 16 }}>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                  Institutional Milestone Detected:
                </div>
                <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#1e293b', marginTop: 3 }}>
                  {quickDateModal.milestone.icon || '🎖️'} {quickDateModal.milestone.name}
                </div>
                <p style={{ margin: '4px 0 0 0', fontSize: '0.78rem', color: '#64748b' }}>
                  {quickDateModal.milestone.desc || 'Annual fixed university NCC calendar milestone.'}
                </p>
                <div style={{ marginTop: 6, fontSize: '0.72rem', color: '#dc2626', fontWeight: 600 }}>
                  ⚪ Currently Unscheduled for this session
                </div>
              </div>
            ) : (
              <p style={{ margin: '0 0 16px 0', fontSize: '0.82rem', color: '#64748b' }}>
                No activity scheduled for this day yet. You can launch AI Event Planner to prepare the agenda, parade drill, and duty squad for this date.
              </p>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '6px 14px', fontSize: '0.82rem' }}
                onClick={() => setQuickDateModal(null)}
              >
                Close
              </button>
              {onPlanEvent && (
                <button
                  type="button"
                  className="btn-primary"
                  style={{ padding: '6px 14px', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: 6 }}
                  onClick={() => {
                    const params = {
                      date: quickDateModal.dateStr,
                      eventKey: quickDateModal.milestone?.key || null,
                      title: quickDateModal.milestone?.name || null,
                      category: quickDateModal.milestone?.category || null,
                    };
                    setQuickDateModal(null);
                    onPlanEvent(params);
                  }}
                >
                  ⚡ Plan with AI Studio ➔
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
