import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import {
  ExpenseTransaction,
  IncomeTransaction,
  Party,
  PartyAdvance,
} from '../types/paytamil';
import {
  formatINR,
  getPartyAdvanceBalance,
  getPartyOutstandingBalance,
} from '../utils/accounting';
import { HighlightMatch } from './TextAutocomplete';

interface PartyComboboxProps {
  type: 'customer' | 'supplier';
  parties: Party[];
  selectedId: string;
  advances: PartyAdvance[];
  incomes: IncomeTransaction[];
  expenses: ExpenseTransaction[];
  onSelect: (party: Party) => void;
  onRequestCreate: (prefillName: string) => void;
  allowWalkIn?: boolean;
  onClear?: () => void;
  placeholder?: string;
  error?: string;
}

export function PartyCombobox({
  type,
  parties,
  selectedId,
  advances,
  incomes,
  expenses,
  onSelect,
  onRequestCreate,
  allowWalkIn = true,
  onClear,
  placeholder,
  error,
}: PartyComboboxProps) {
  const [open, setOpen] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setIsTyping(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const visibleParties = useMemo(
    () =>
      parties.filter((p) => {
        if (p.type !== type) return false;
        if (type === 'customer') return !p.isWalkIn && p.id !== 'cust-walkin';
        return allowWalkIn || !p.isWalkIn;
      }),
    [parties, type, allowWalkIn]
  );
  const selected = visibleParties.find((p) => p.id === selectedId);

  const searchTerm = isTyping ? query.trim() : '';
  const matches = useMemo(() => {
    if (!searchTerm) return visibleParties;
    const q = searchTerm.toLowerCase();
    return visibleParties.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.gstin.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
    );
  }, [visibleParties, searchTerm]);

  const exactExists = visibleParties.some(
    (p) => p.name.trim().toLowerCase() === searchTerm.toLowerCase()
  );

  const label = type === 'customer' ? 'Customer' : 'Supplier';

  const handleSelectParty = (p: Party) => {
    onSelect(p);
    setIsTyping(false);
    setQuery('');
    setOpen(false);
  };

  const triggerCreateStep = (prefillName = '') => {
    setOpen(false);
    setIsTyping(false);
    setQuery('');
    onRequestCreate(prefillName);
  };

  const displayValue = isTyping ? query : selected?.name ?? '';

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <input
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          value={displayValue}
          onFocus={(e) => {
            setOpen(true);
            setIsTyping(false);
            setQuery('');
            setActiveIdx(0);
            e.currentTarget.select();
          }}
          onChange={(e) => {
            setIsTyping(true);
            setQuery(e.target.value);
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
              if (matches.length > 0) {
                setActiveIdx((prev) => (prev + 1) % matches.length);
              }
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              if (matches.length > 0) {
                setActiveIdx((prev) => (prev <= 0 ? matches.length - 1 : prev - 1));
              }
            } else if (e.key === 'Enter') {
              if (matches.length > 0 && activeIdx >= 0 && activeIdx < matches.length) {
                e.preventDefault();
                handleSelectParty(matches[activeIdx]);
              } else if (searchTerm && !exactExists) {
                e.preventDefault();
                e.stopPropagation();
                triggerCreateStep(searchTerm);
              }
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              setOpen(false);
              setIsTyping(false);
              setQuery('');
            }
          }}
          placeholder={placeholder ?? `Type ${label.toLowerCase()} name, phone, or GSTIN...`}
          className={`w-full h-9 pl-3 ${
            selected && !isTyping
              ? selected.phone && onClear
                ? 'pr-36'
                : selected.phone
                ? 'pr-28'
                : onClear
                ? 'pr-8'
                : 'pr-3'
              : 'pr-3'
          } text-[12px] font-medium bg-white border rounded-[6px] text-[#172033] placeholder:text-[#94A3B8] placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15 ${
            error
              ? 'border-[#DC2626] focus:border-[#DC2626]'
              : 'border-[#E2E8F0] focus:border-[#2563EB]'
          }`}
        />

        {selected && !isTyping && (selected.phone || onClear) && (
          <div className="absolute right-2 flex items-center gap-1.5">
            {selected.phone && (
              <span className="text-[11px] font-num text-[#64748B] pointer-events-none">
                {selected.phone}
              </span>
            )}
            {onClear && (
              <button
                type="button"
                aria-label={`Clear ${label.toLowerCase()}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onClear();
                  setIsTyping(false);
                  setQuery('');
                  setOpen(false);
                }}
                className="p-0.5 text-[#94A3B8] hover:text-[#172033] rounded transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {error && <p className="text-[11px] text-[#DC2626] mt-1">{error}</p>}

      {open && (
        <div
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 mt-1 bg-white border border-[#E2E8F0] rounded-[8px] shadow-lg z-40 overflow-hidden"
        >
          <div className="max-h-52 overflow-y-auto divide-y divide-[#F1F5F9]">
            {matches.length === 0 ? (
              <div className="px-3 py-3 text-[12px] text-[#64748B] text-center">
                No {label.toLowerCase()} matching &ldquo;{searchTerm}&rdquo;.
              </div>
            ) : (
              matches.map((p, idx) => {
                const isSelected = p.id === selectedId;
                const isHighlighted = idx === activeIdx;
                const advBal = p.isWalkIn
                  ? 0
                  : getPartyAdvanceBalance(p.id, type, advances, incomes, expenses);
                const dueBal = p.isWalkIn
                  ? 0
                  : getPartyOutstandingBalance(p.id, type, incomes, expenses);

                return (
                  <button
                    key={p.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectParty(p);
                    }}
                    onMouseEnter={() => setActiveIdx(idx)}
                    className={`w-full px-3 py-2 text-left transition-colors flex items-center justify-between gap-2 ${
                      isHighlighted
                        ? 'bg-[#2563EB]/[0.08]'
                        : isSelected
                        ? 'bg-[#2563EB]/[0.04]'
                        : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Check
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isSelected ? 'text-[#2563EB]' : 'opacity-0'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-[12px] font-medium text-[#172033] truncate">
                          <HighlightMatch text={p.name} query={searchTerm} />
                        </div>
                        {(p.phone || p.address) && (
                          <div className="text-[11px] font-num text-[#64748B] truncate">
                            {p.phone && <HighlightMatch text={p.phone} query={searchTerm} />}
                            {p.phone && p.address ? ' · ' : ''}
                            {p.address && <span className="font-sans">{p.address}</span>}
                          </div>
                        )}
                      </div>
                    </div>

                    {!p.isWalkIn && (advBal > 0 || dueBal > 0) && (
                      <div className="text-right shrink-0 text-[11px] font-num">
                        {advBal > 0 && (
                          <div className="text-[#2563EB] font-medium">
                            Adv: {formatINR(advBal)}
                          </div>
                        )}
                        {dueBal > 0 && (
                          <div className="text-[#D97706]">
                            Due: {formatINR(dueBal)}
                          </div>
                        )}
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {(!searchTerm || !exactExists) && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                triggerCreateStep(searchTerm);
              }}
              className="w-full px-3 py-2 text-left text-[12px] font-medium text-[#2563EB] bg-[#F8FAFC] hover:bg-[#2563EB]/[0.06] border-t border-[#E2E8F0] flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>
                {searchTerm ? `Create "${searchTerm}"` : `Create new ${label.toLowerCase()}`}
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
