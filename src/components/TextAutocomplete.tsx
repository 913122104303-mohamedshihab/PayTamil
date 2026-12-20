import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Plus } from 'lucide-react';

export function HighlightMatch({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const lower = text.toLowerCase();
  const idx = lower.indexOf(q.toLowerCase());
  if (idx === -1) return <>{text}</>;
  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + q.length);
  const after = text.slice(idx + q.length);
  return (
    <>
      {before}
      <mark className="bg-[#2563EB]/15 text-[#172033] font-semibold rounded-[2px] px-0.5">
        {match}
      </mark>
      {after}
    </>
  );
}

interface TextAutocompleteProps {
  value: string;
  options: string[];
  onChange: (val: string) => void;
  placeholder?: string;
  requiredError?: string;
  emptyLabel?: string;
  className?: string;
  allowCreate?: boolean;
}

export function TextAutocomplete({
  value,
  options,
  onChange,
  placeholder = 'Type to search or add...',
  requiredError,
  emptyLabel = 'No matching items',
  className = '',
  allowCreate = true,
}: TextAutocompleteProps) {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setActiveIdx(-1);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const uniqueOptions = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    options.forEach((opt) => {
      const trimmed = opt.trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(trimmed);
      }
    });
    return out.sort((a, b) => a.localeCompare(b));
  }, [options]);

  const trimmed = value.trim();
  const matches = useMemo(() => {
    if (!trimmed) return uniqueOptions;
    const q = trimmed.toLowerCase();
    return uniqueOptions.filter((opt) => opt.toLowerCase().includes(q));
  }, [uniqueOptions, trimmed]);

  const exactExists = uniqueOptions.some(
    (opt) => opt.toLowerCase() === trimmed.toLowerCase()
  );
  const showCreate = allowCreate && trimmed.length >= 2 && !exactExists;
  const totalItems = matches.length + (showCreate ? 1 : 0);

  const commitValue = (val: string) => {
    onChange(val.trim());
    setOpen(false);
    setActiveIdx(-1);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <input
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        value={value}
        onFocus={() => {
          setOpen(true);
          setActiveIdx(matches.length > 0 ? 0 : -1);
        }}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActiveIdx(0);
        }}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            setOpen(true);
            setActiveIdx(0);
            return;
          }
          if (!open) return;

          if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (totalItems > 0) {
              setActiveIdx((prev) => (prev + 1) % totalItems);
            }
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (totalItems > 0) {
              setActiveIdx((prev) => (prev <= 0 ? totalItems - 1 : prev - 1));
            }
          } else if (e.key === 'Enter' && open) {
            if (activeIdx >= 0 && activeIdx < matches.length) {
              e.preventDefault();
              commitValue(matches[activeIdx]);
            } else if (showCreate && activeIdx === matches.length) {
              e.preventDefault();
              commitValue(trimmed);
            } else if (matches.length === 1 && trimmed) {
              e.preventDefault();
              commitValue(matches[0]);
            } else if (showCreate) {
              e.preventDefault();
              commitValue(trimmed);
            }
          } else if (e.key === 'Escape') {
            setOpen(false);
            setActiveIdx(-1);
          }
        }}
        placeholder={placeholder}
        className={`w-full h-9 px-3 text-[12px] bg-white border rounded-[6px] text-[#172033] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15 ${
          requiredError
            ? 'border-[#DC2626] focus:border-[#DC2626]'
            : 'border-[#E2E8F0] focus:border-[#2563EB]'
        }`}
      />
      {requiredError && <p className="text-[11px] text-[#DC2626] mt-1">{requiredError}</p>}

      {open && (matches.length > 0 || showCreate || !trimmed) && (
        <div
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 mt-1 bg-white border border-[#E2E8F0] rounded-[8px] shadow-lg z-50 overflow-hidden"
        >
          <div className="max-h-44 overflow-y-auto divide-y divide-[#F1F5F9]">
            {matches.length === 0 && !showCreate ? (
              <div className="px-3 py-2.5 text-[12px] text-[#64748B]">{emptyLabel}</div>
            ) : (
              matches.map((opt, idx) => (
                <button
                  key={opt}
                  type="button"
                  role="option"
                  aria-selected={opt.toLowerCase() === trimmed.toLowerCase()}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    commitValue(opt);
                  }}
                  onMouseEnter={() => setActiveIdx(idx)}
                  className={`w-full px-3 py-2 text-left text-[12px] text-[#172033] transition-colors ${
                    activeIdx === idx ? 'bg-[#2563EB]/[0.08]' : 'hover:bg-[#F8FAFC]'
                  }`}
                >
                  <HighlightMatch text={opt} query={trimmed} />
                </button>
              ))
            )}
          </div>

          {showCreate && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                commitValue(trimmed);
              }}
              onMouseEnter={() => setActiveIdx(matches.length)}
              className={`w-full px-3 py-2 text-left text-[12px] font-medium text-[#2563EB] border-t border-[#E2E8F0] flex items-center gap-1.5 transition-colors ${
                activeIdx === matches.length ? 'bg-[#2563EB]/10' : 'bg-[#F8FAFC] hover:bg-[#2563EB]/[0.06]'
              }`}
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Create &ldquo;{trimmed}&rdquo;</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
