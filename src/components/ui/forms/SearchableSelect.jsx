import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export function SearchableSelect({
  id,
  options = [],
  value = '',
  onChange,
  placeholder = 'Select an option',
  searchPlaceholder = 'Search...',
  disabled = false,
  ariaLabel,
  className = '',
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef(null);
  const searchInputRef = useRef(null);

  const selectedOption = useMemo(
    () => options.find((opt) => String(opt.value) === String(value)) || null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      const text = `${opt.label || ''} ${opt.value || ''} ${opt.sublabel || ''}`.toLowerCase();
      return text.includes(q);
    });
  }, [options, query]);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    }
    function handleEscape(e) {
      if (e.key === 'Escape') setIsOpen(false);
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
      window.addEventListener('keydown', handleEscape);
      window.setTimeout(() => searchInputRef.current?.focus(), 0);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  return (
    <div
      ref={containerRef}
      className={`searchable-select ${disabled ? 'searchable-select--disabled' : ''} ${className}`}
      style={{ position: 'relative', width: '100%' }}
    >
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        onClick={() => {
          if (disabled) return;
          setQuery('');
          setIsOpen((prev) => !prev);
        }}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          padding: '0.55rem 0.75rem',
          borderRadius: '8px',
          border: '1px solid var(--border-color, #e2e8f0)',
          background: 'var(--surface-primary, #ffffff)',
          color: selectedOption ? 'var(--text-primary, #0f172a)' : 'var(--text-muted, #64748b)',
          fontSize: '0.875rem',
          cursor: disabled ? 'not-allowed' : 'pointer',
          textAlign: 'left',
          minHeight: '38px',
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          size={15}
          style={{
            flexShrink: 0,
            transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 150ms ease',
            color: 'var(--text-muted, #64748b)',
          }}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            zIndex: 60,
            background: 'var(--surface-primary, #ffffff)',
            border: '1px solid var(--border-color, #e2e8f0)',
            borderRadius: '10px',
            boxShadow: '0 10px 25px rgba(15, 23, 42, 0.14)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 10px',
              borderBottom: '1px solid var(--border-color, #e2e8f0)',
              background: 'var(--surface-secondary, #f8fafc)',
            }}
          >
            <Search size={14} style={{ color: 'var(--text-muted, #64748b)', flexShrink: 0 }} />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              style={{
                width: '100%',
                border: 'none',
                outline: 'none',
                background: 'transparent',
                color: 'var(--text-primary, #0f172a)',
                fontSize: '0.84rem',
              }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                style={{
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  padding: 0,
                  display: 'flex',
                  color: 'var(--text-muted, #64748b)',
                }}
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div style={{ maxHeight: '220px', overflowY: 'auto', padding: '4px' }}>
            {filteredOptions.length === 0 ? (
              <div
                style={{
                  padding: '10px 12px',
                  fontSize: '0.82rem',
                  color: 'var(--text-muted, #64748b)',
                  textAlign: 'center',
                }}
              >
                No matching options
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = String(opt.value) === String(value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={opt.disabled}
                    onClick={() => {
                      if (opt.disabled) return;
                      onChange?.(opt.value, opt);
                      setIsOpen(false);
                    }}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      padding: '8px 10px',
                      borderRadius: '6px',
                      border: 'none',
                      background: isSelected ? 'rgba(249, 99, 33, 0.1)' : 'transparent',
                      color: opt.disabled
                        ? 'var(--text-muted, #94a3b8)'
                        : isSelected
                          ? '#f96321'
                          : 'var(--text-primary, #0f172a)',
                      fontWeight: isSelected ? 600 : 400,
                      fontSize: '0.85rem',
                      cursor: opt.disabled ? 'not-allowed' : 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {opt.label}
                      </span>
                      {opt.sublabel && (
                        <span style={{ fontSize: '0.74rem', color: 'var(--text-muted, #64748b)' }}>
                          {opt.sublabel}
                        </span>
                      )}
                    </div>
                    {isSelected && <Check size={14} style={{ flexShrink: 0, color: '#f96321' }} />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default SearchableSelect;
