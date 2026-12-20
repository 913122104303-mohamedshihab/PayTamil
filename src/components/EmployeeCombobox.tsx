import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { Employee, EmployeeLoan } from '../types/paytamil';
import { formatINR, getEmployeeOutstandingLoan } from '../utils/accounting';
import { HighlightMatch } from './TextAutocomplete';

interface EmployeeComboboxProps {
  employees: Employee[];
  loans: EmployeeLoan[];
  selectedId: string;
  onSelect: (emp: Employee) => void;
  onRequestCreate: (prefillName: string) => void;
  error?: string;
}

export function EmployeeCombobox({
  employees,
  loans,
  selectedId,
  onSelect,
  onRequestCreate,
  error,
}: EmployeeComboboxProps) {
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

  const activeList = useMemo(
    () => employees.filter((e) => e.status === 'Active'),
    [employees]
  );
  const selected = employees.find((e) => e.id === selectedId);
  const searchTerm = isTyping ? query.trim() : '';

  const matches = useMemo(() => {
    if (!searchTerm) return activeList;
    const q = searchTerm.toLowerCase();
    return activeList.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.id.toLowerCase().includes(q) ||
        e.designation.toLowerCase().includes(q) ||
        e.phone.toLowerCase().includes(q)
    );
  }, [activeList, searchTerm]);

  const exactExists = employees.some(
    (e) => e.name.toLowerCase() === searchTerm.toLowerCase()
  );

  const handleSelectEmp = (emp: Employee) => {
    onSelect(emp);
    setIsTyping(false);
    setQuery('');
    setOpen(false);
  };

  const triggerCreateStep = (prefill = '') => {
    setOpen(false);
    setIsTyping(false);
    setQuery('');
    onRequestCreate(prefill);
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
                handleSelectEmp(matches[activeIdx]);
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
          placeholder="Type employee name, ID, or role..."
          className={`w-full h-9 pl-3 ${
            selected && !isTyping ? 'pr-24' : 'pr-3'
          } text-[12px] font-medium bg-white border rounded-[6px] text-[#172033] placeholder:text-[#94A3B8] placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15 ${
            error
              ? 'border-[#DC2626] focus:border-[#DC2626]'
              : 'border-[#E2E8F0] focus:border-[#2563EB]'
          }`}
        />

        {selected && !isTyping && (
          <span className="absolute right-2.5 text-[11px] font-num text-[#64748B] pointer-events-none">
            {selected.id}
          </span>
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
                No active employee matching &ldquo;{searchTerm}&rdquo;.
              </div>
            ) : (
              matches.map((emp, idx) => {
                const isSelected = emp.id === selectedId;
                const isHighlighted = idx === activeIdx;
                const loanBal = getEmployeeOutstandingLoan(emp.id, loans);
                return (
                  <button
                    key={emp.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectEmp(emp);
                    }}
                    onMouseEnter={() => setActiveIdx(idx)}
                    className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors ${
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
                          <HighlightMatch text={emp.name} query={searchTerm} />{' '}
                          <span className="font-num text-[11px] text-[#64748B]">
                            (<HighlightMatch text={emp.id} query={searchTerm} />)
                          </span>
                        </div>
                        <div className="text-[11px] text-[#64748B] truncate">
                          <HighlightMatch text={emp.designation} query={searchTerm} /> ·{' '}
                          {formatINR(emp.basicSalary + emp.allowances)}/mo
                        </div>
                      </div>
                    </div>
                    {loanBal > 0 && (
                      <span className="text-[11px] font-num font-medium text-[#D97706] shrink-0">
                        Loan: {formatINR(loanBal)}
                      </span>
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
                {searchTerm ? `Create "${searchTerm}"` : 'Create new employee'}
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
