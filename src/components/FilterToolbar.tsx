import type { ReactNode } from 'react';
import { Calendar, ChevronDown, Search, X } from 'lucide-react';

export const FILTER_AUTOCOMPLETE_CLASS =
  '[&_input]:h-8 [&_input]:pr-7 [&_input]:bg-white [&_input]:border-[#E2E8F0] [&_input]:rounded-[6px] [&_input]:text-[12px] [&_input]:hover:border-[#CBD5E1] [&_input]:focus:border-[#2563EB] [&_input]:focus:ring-[#2563EB]/10';

interface FilterToolbarProps {
  children: ReactNode;
  className?: string;
  ariaLabel?: string;
}

export function FilterToolbar({
  children,
  className = '',
  ariaLabel = 'Filters',
}: FilterToolbarProps) {
  return (
    <div
      role="region"
      aria-label={ariaLabel}
      className={`bg-[#F8FAFC]/80 border border-[#E2E8F0] rounded-[8px] px-3 py-2 flex flex-wrap items-center gap-2 ${className}`}
    >
      {children}
    </div>
  );
}

export interface FilterSelectOption<T extends string = string> {
  value: T;
  label: string;
}

interface FilterSelectProps<T extends string = string> {
  value: T;
  options: readonly FilterSelectOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  isActive?: boolean;
  className?: string;
}

export function FilterSelect<T extends string = string>({
  value,
  options,
  onChange,
  ariaLabel,
  isActive = false,
  className = '',
}: FilterSelectProps<T>) {
  return (
    <div className={`relative inline-flex items-center shrink-0 ${className}`}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        aria-label={ariaLabel}
        className={`h-8 appearance-none rounded-[6px] border pl-2.5 pr-7 text-[12px] font-medium transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#2563EB]/10 ${
          isActive
            ? 'bg-[#EFF6FF]/60 border-[#2563EB]/45 text-[#172554]'
            : 'bg-white border-[#E2E8F0] text-[#172033] hover:border-[#CBD5E1] focus:border-[#2563EB]'
        }`}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <ChevronDown className="w-3.5 h-3.5 text-[#64748B] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
    </div>
  );
}

interface FilterSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel: string;
  className?: string;
}

export function FilterSearch({
  value,
  onChange,
  placeholder,
  ariaLabel,
  className = 'w-full sm:w-56',
}: FilterSearchProps) {
  return (
    <div className={`relative shrink-0 ${className}`}>
      <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="w-full h-8 pl-8 pr-7 text-[12px] bg-white border border-[#E2E8F0] rounded-[6px] text-[#172033] placeholder:text-[#94A3B8] hover:border-[#CBD5E1] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/10"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#172033]"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

interface FilterDateRangeProps {
  startDate: string;
  endDate: string;
  onStartChange: (value: string) => void;
  onEndChange: (value: string) => void;
}

export function FilterDateRange({
  startDate,
  endDate,
  onStartChange,
  onEndChange,
}: FilterDateRangeProps) {
  return (
    <div className="inline-flex items-center gap-1.5 bg-white border border-[#E2E8F0] hover:border-[#CBD5E1] focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/10 rounded-[6px] px-2 h-8 shrink-0">
      <Calendar className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
      <input
        type="date"
        value={startDate}
        onChange={(e) => onStartChange(e.target.value)}
        aria-label="From date"
        className="text-[11.5px] font-num bg-transparent text-[#172033] focus:outline-none w-[108px]"
      />
      <span className="text-[#94A3B8] text-[11px]">to</span>
      <input
        type="date"
        value={endDate}
        onChange={(e) => onEndChange(e.target.value)}
        aria-label="To date"
        className="text-[11.5px] font-num bg-transparent text-[#172033] focus:outline-none w-[108px]"
      />
    </div>
  );
}

interface FilterMetaProps {
  label: string;
  onReset?: () => void;
}

export function FilterMeta({ label, onReset }: FilterMetaProps) {
  return (
    <div className="ml-auto flex items-center gap-2.5 text-[11.5px] font-num text-[#64748B] whitespace-nowrap shrink-0 pl-1">
      <span>{label}</span>
      {onReset && (
        <button
          type="button"
          onClick={onReset}
          className="text-[#2563EB] font-sans font-medium hover:underline whitespace-nowrap"
        >
          Reset
        </button>
      )}
    </div>
  );
}
