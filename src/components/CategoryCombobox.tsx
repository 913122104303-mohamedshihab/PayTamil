import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { Category, CategoryGroup } from '../types/paytamil';
import { HighlightMatch } from './TextAutocomplete';

interface CategoryComboboxProps {
  module: 'income' | 'expense';
  categories: Category[];
  selectedId: string;
  onSelect: (category: Category) => void;
  onCreateCategory: (name: string, group: CategoryGroup) => Category | null;
  error?: string;
}

export function CategoryCombobox({
  module,
  categories,
  selectedId,
  onSelect,
  onCreateCategory,
  error,
}: CategoryComboboxProps) {
  const groups: [CategoryGroup, CategoryGroup] = useMemo(
    () =>
      module === 'income'
        ? ['Product Income', 'Service Income']
        : ['Supplier Purchase', 'Operating Expense'],
    [module]
  );

  const activeCategories = useMemo(
    () => categories.filter((c) => c.module === module && c.isActive),
    [categories, module]
  );
  const selected = categories.find((c) => c.id === selectedId && c.module === module);

  const [open, setOpen] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [newGroup, setNewGroup] = useState<CategoryGroup>(groups[0]);
  const [createError, setCreateError] = useState('');

  const containerRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    setNewGroup(groups[0]);
  }, [groups]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setIsTyping(false);
        setQuery('');
        setCreateError('');
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const searchTerm = isTyping ? query.trim() : '';

  const groupedMatches = useMemo(() => {
    const lower = searchTerm.toLowerCase();
    const filtered = !searchTerm
      ? activeCategories
      : activeCategories.filter(
          (c) =>
            c.name.toLowerCase().includes(lower) || c.group.toLowerCase().includes(lower)
        );
    return groups.map((grp) => ({
      group: grp,
      items: filtered.filter((c) => c.group === grp),
    }));
  }, [activeCategories, groups, searchTerm]);

  const flatMatches = useMemo(
    () => groupedMatches.flatMap((g) => g.items),
    [groupedMatches]
  );

  const exactExists = categories.some(
    (c) => c.module === module && c.name.toLowerCase() === searchTerm.toLowerCase()
  );
  const showCreate = searchTerm.length > 0 && !exactExists;

  const handleSelectCat = (cat: Category) => {
    onSelect(cat);
    setIsTyping(false);
    setQuery('');
    setCreateError('');
    setOpen(false);
  };

  const handleCreate = () => {
    if (searchTerm.length < 2) {
      setCreateError('Enter at least 2 characters.');
      return;
    }
    if (exactExists) {
      setCreateError('A category with this name already exists.');
      return;
    }
    const targetGroup = groups.includes(newGroup) ? newGroup : groups[0];
    const created = onCreateCategory(searchTerm, targetGroup);
    if (created) {
      handleSelectCat(created);
    } else {
      setCreateError('A category with this name already exists.');
    }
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
            setCreateError('');
            setNewGroup(groups[0]);
            setActiveIdx(0);
            e.currentTarget.select();
          }}
          onChange={(e) => {
            setIsTyping(true);
            setQuery(e.target.value);
            setOpen(true);
            setActiveIdx(0);
            setCreateError('');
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
              if (flatMatches.length > 0) {
                setActiveIdx((prev) => (prev + 1) % flatMatches.length);
              }
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              if (flatMatches.length > 0) {
                setActiveIdx((prev) => (prev <= 0 ? flatMatches.length - 1 : prev - 1));
              }
            } else if (e.key === 'Enter') {
              if (
                flatMatches.length > 0 &&
                activeIdx >= 0 &&
                activeIdx < flatMatches.length
              ) {
                e.preventDefault();
                handleSelectCat(flatMatches[activeIdx]);
              } else if (showCreate) {
                e.preventDefault();
                handleCreate();
              }
            } else if (e.key === 'Escape') {
              setOpen(false);
              setIsTyping(false);
              setQuery('');
              setCreateError('');
            }
          }}
          placeholder="Type to search or create category..."
          className={`w-full h-9 pl-3 ${
            selected && !isTyping ? 'pr-32' : 'pr-3'
          } text-[12px] font-medium bg-white border rounded-[6px] text-[#172033] placeholder:text-[#94A3B8] placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15 ${
            error
              ? 'border-[#DC2626] focus:border-[#DC2626]'
              : 'border-[#E2E8F0] focus:border-[#2563EB]'
          }`}
        />

        {selected && !isTyping && (
          <span className="absolute right-2.5 text-[11px] text-[#64748B] pointer-events-none truncate max-w-[125px]">
            {selected.group}
          </span>
        )}
      </div>

      {error && <p className="text-[11px] text-[#DC2626] mt-1">{error}</p>}

      {open && (
        <div
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 mt-1 bg-white border border-[#E2E8F0] rounded-[8px] shadow-lg z-50 overflow-hidden"
        >
          <div className="max-h-60 overflow-y-auto">
            {groupedMatches.map(({ group, items }) => {
              if (items.length === 0) return null;
              return (
                <div key={group}>
                  <div className="px-3 py-1.5 bg-[#F8FAFC] border-y border-[#F1F5F9] first:border-t-0 text-[10.5px] font-semibold text-[#64748B]">
                    {group} ({items.length})
                  </div>
                  <div className="divide-y divide-[#F1F5F9]">
                    {items.map((cat) => {
                      const flatIndex = flatMatches.findIndex((m) => m.id === cat.id);
                      const isSelected = cat.id === selectedId;
                      const isHighlighted = flatIndex === activeIdx;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectCat(cat);
                          }}
                          onMouseEnter={() => setActiveIdx(flatIndex)}
                          className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-[12px] transition-colors ${
                            isHighlighted
                              ? 'bg-[#2563EB]/[0.08]'
                              : isSelected
                              ? 'bg-[#2563EB]/[0.04]'
                              : 'hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Check
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isSelected ? 'text-[#2563EB]' : 'opacity-0'
                              }`}
                            />
                            <span className="font-medium text-[#172033] truncate">
                              <HighlightMatch text={cat.name} query={searchTerm} />
                            </span>
                          </span>
                          <span className="text-[11px] text-[#64748B] shrink-0">
                            {cat.group}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {flatMatches.length === 0 && !showCreate && (
              <div className="px-3 py-4 text-center text-[12px] text-[#64748B]">
                No active categories. Type a name to create one.
              </div>
            )}
          </div>

          {showCreate && (
            <div className="p-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <label
                  htmlFor={`${listId}-group`}
                  className="text-[#64748B] font-medium shrink-0"
                >
                  Classification *
                </label>
                <select
                  id={`${listId}-group`}
                  value={newGroup}
                  onChange={(e) => setNewGroup(e.target.value as CategoryGroup)}
                  className="h-8 px-2.5 text-[12px] bg-white border border-[#E2E8F0] rounded-[6px] text-[#172033] focus:outline-none focus:border-[#2563EB]"
                >
                  {groups.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              {createError && <p className="text-[11px] text-[#DC2626]">{createError}</p>}
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleCreate();
                }}
                className="w-full h-8 px-3 rounded-[6px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  Create &ldquo;{searchTerm}&rdquo; under {newGroup}
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
