import { useState, useEffect, useMemo, useRef } from 'react';
import './SearchableSelect.css';

const OTHER_SENTINEL = '__OTHER__';

function normalizeOption(opt) {
  if (typeof opt === 'string') {
    return { value: opt, label: opt, keywords: [] };
  }
  return {
    value: opt.value,
    label: opt.label || opt.value,
    keywords: Array.isArray(opt.keywords) ? opt.keywords : [],
  };
}

export default function SearchableSelect({
  id,
  name,
  label,
  value = '',
  onChange,
  options = [],
  placeholder = 'Type to search…',
  otherLabel = 'Other (type manually)',
  otherPlaceholder = 'Type here…',
  required = false,
  disabled = false,
  allowOther = true,
  groupClassName = 'form-group',
  labelClassName = 'form-label',
  inputClassName = 'form-control',
}) {
  const normalizedOptions = useMemo(() => options.map(normalizeOption), [options]);

  const knownMatch = useMemo(() => {
    const trimmed = String(value || '').trim().toLowerCase();
    if (!trimmed) return null;
    return normalizedOptions.find((o) => o.value.toLowerCase() === trimmed) || null;
  }, [normalizedOptions, value]);

  const [isOpen, setIsOpen] = useState(false);
  const [hasTyped, setHasTyped] = useState(false);
  const [query, setQuery] = useState(() => (knownMatch ? knownMatch.label : value ? 'Other' : ''));
  const [isOtherMode, setIsOtherMode] = useState(() => Boolean(allowOther && value && !knownMatch));
  const [highlightIdx, setHighlightIdx] = useState(0);

  const wrapRef = useRef(null);
  const otherInputRef = useRef(null);

  // Keep local display state synced when parent resets or loads user profile asynchronously
  useEffect(() => {
    const trimmed = String(value || '').trim();
    if (!trimmed) {
      if (!isOtherMode) {
        setQuery('');
      }
      return;
    }
    if (knownMatch) {
      setIsOtherMode(false);
      setQuery(knownMatch.label);
    } else if (allowOther) {
      setIsOtherMode(true);
      setQuery('Other');
    } else {
      setQuery(trimmed);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, knownMatch, allowOther]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setIsOpen(false);
        setHasTyped(false);
        restoreDisplay();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  });

  const restoreDisplay = () => {
    if (isOtherMode) {
      setQuery('Other');
    } else if (knownMatch) {
      setQuery(knownMatch.label);
    } else {
      setQuery('');
    }
  };

  const filteredOptions = useMemo(() => {
    const q = hasTyped ? query.trim().toLowerCase() : '';
    if (!q) return normalizedOptions;

    const prefix = [];
    const contains = [];
    const keyword = [];

    for (const opt of normalizedOptions) {
      const lbl = opt.label.toLowerCase();
      if (lbl.startsWith(q)) {
        prefix.push(opt);
      } else if (lbl.includes(q)) {
        contains.push(opt);
      } else if (opt.keywords.some((k) => k.toLowerCase().includes(q))) {
        keyword.push(opt);
      }
    }
    return [...prefix, ...contains, ...keyword];
  }, [normalizedOptions, query, hasTyped]);

  const menuItems = useMemo(() => {
    if (!allowOther) return filteredOptions;
    return [
      ...filteredOptions,
      { value: OTHER_SENTINEL, label: otherLabel, isOther: true },
    ];
  }, [filteredOptions, allowOther, otherLabel]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [menuItems.length, isOpen]);

  const commitOption = (opt) => {
    if (opt.value === OTHER_SENTINEL) {
      setIsOtherMode(true);
      setQuery('Other');
      setIsOpen(false);
      setHasTyped(false);
      if (knownMatch || !value) {
        onChange('');
      }
      setTimeout(() => otherInputRef.current?.focus(), 0);
      return;
    }

    setIsOtherMode(false);
    setQuery(opt.label);
    setIsOpen(false);
    setHasTyped(false);
    onChange(opt.value);
  };

  const handleInputFocus = () => {
    if (disabled) return;
    setIsOpen(true);
    setHasTyped(false);
  };

  const handleInputChange = (e) => {
    const next = e.target.value;
    setQuery(next);
    setHasTyped(true);
    setIsOpen(true);

    if (!next.trim()) {
      setIsOtherMode(false);
      onChange('');
    }
  };

  const handleInputBlur = () => {
    // Allow option mousedown to run first (option items preventDefault on mousedown)
    if (!isOpen && !hasTyped) return;

    const trimmed = query.trim().toLowerCase();
    if (hasTyped) {
      if (!trimmed) {
        setIsOtherMode(false);
        onChange('');
      } else {
        const exact = normalizedOptions.find((o) => o.label.toLowerCase() === trimmed || o.value.toLowerCase() === trimmed);
        if (exact) {
          setIsOtherMode(false);
          setQuery(exact.label);
          onChange(exact.value);
        } else {
          restoreDisplay();
        }
      }
      setHasTyped(false);
    }
    setIsOpen(false);
  };

  const handleKeyDown = (e) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setIsOpen(true);
        setHasTyped(false);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((prev) => (menuItems.length ? (prev + 1) % menuItems.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((prev) => (menuItems.length ? (prev - 1 + menuItems.length) % menuItems.length : 0));
    } else if (e.key === 'Enter') {
      if (menuItems[highlightIdx]) {
        e.preventDefault();
        commitOption(menuItems[highlightIdx]);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setHasTyped(false);
      restoreDisplay();
    }
  };

  const fieldId = id || `ss-field-${name}`;
  const listId = `${fieldId}-listbox`;

  return (
    <div className={`${groupClassName} ss-group`} ref={wrapRef}>
      {label && (
        <label htmlFor={fieldId} className={labelClassName}>
          {label}
          {required && <span className="required">*</span>}
        </label>
      )}

      <div className="ss-control-wrap">
        <input
          id={fieldId}
          name={name}
          type="text"
          value={query}
          onChange={handleInputChange}
          onFocus={handleInputFocus}
          onBlur={handleInputBlur}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`${inputClassName} ss-input`.trim()}
          disabled={disabled}
          required={required && !isOtherMode}
          autoComplete="off"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listId}
          aria-autocomplete="list"
        />

        <button
          type="button"
          className="ss-chevron"
          tabIndex={-1}
          disabled={disabled}
          aria-label={isOpen ? 'Close options' : 'Open options'}
          onMouseDown={(e) => {
            e.preventDefault();
            if (disabled) return;
            setIsOpen((prev) => !prev);
            setHasTyped(false);
          }}
        >
          {isOpen ? '▴' : '▾'}
        </button>

        {isOpen && (
          <ul id={listId} role="listbox" className="ss-dropdown">
            {filteredOptions.length === 0 && !allowOther && (
              <li className="ss-empty">No matching option found</li>
            )}
            {filteredOptions.length === 0 && allowOther && (
              <li className="ss-empty">No match — select Other below to type</li>
            )}
            {menuItems.map((opt, idx) => {
              const isSelected = opt.isOther ? isOtherMode : knownMatch?.value === opt.value;
              const isActive = idx === highlightIdx;
              return (
                <li
                  key={opt.value}
                  role="option"
                  aria-selected={isSelected}
                  className={`ss-option${isActive ? ' active' : ''}${isSelected ? ' selected' : ''}${opt.isOther ? ' other' : ''}`}
                  onMouseEnter={() => setHighlightIdx(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    commitOption(opt);
                  }}
                >
                  {opt.label}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {isOtherMode && (
        <input
          ref={otherInputRef}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={otherPlaceholder}
          className={`${inputClassName} ss-other-input`.trim()}
          disabled={disabled}
          required={required}
        />
      )}
    </div>
  );
}
