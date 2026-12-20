import { useEffect, useMemo, useState } from 'react';
import { Check, PauseCircle, Pencil, Plus, X } from 'lucide-react';
import { Category, CategoryGroup } from '../types/paytamil';

interface CategoryManagerModalProps {
  open: boolean;
  module: 'income' | 'expense';
  categories: Category[];
  onClose: () => void;
  onAddCategory: (name: string, group: CategoryGroup) => Category | null;
  onRenameCategory: (id: string, name: string, group: CategoryGroup) => string | null;
  onToggleCategory: (id: string) => void;
}

export function CategoryManagerModal({
  open,
  module,
  categories,
  onClose,
  onAddCategory,
  onRenameCategory,
  onToggleCategory,
}: CategoryManagerModalProps) {
  const groups: [CategoryGroup, CategoryGroup] = useMemo(
    () =>
      module === 'income'
        ? ['Product Income', 'Service Income']
        : ['Supplier Purchase', 'Operating Expense'],
    [module]
  );

  const [newName, setNewName] = useState('');
  const [newGroup, setNewGroup] = useState<CategoryGroup>(groups[0]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editGroup, setEditGroup] = useState<CategoryGroup>(groups[0]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setNewName('');
      setNewGroup(groups[0]);
      setEditingId(null);
      setEditName('');
      setEditGroup(groups[0]);
      setError('');
    }
  }, [open, groups]);

  if (!open) return null;

  const list = categories.filter((c) => c.module === module);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (trimmed.length < 2) {
      setError('Enter a category name (at least 2 characters).');
      return;
    }
    const exists = list.some((c) => c.name.toLowerCase() === trimmed.toLowerCase());
    if (exists) {
      setError('A category with this name already exists.');
      return;
    }
    const targetGroup = groups.includes(newGroup) ? newGroup : groups[0];
    const created = onAddCategory(trimmed, targetGroup);
    if (!created) {
      setError('A category with this name already exists.');
      return;
    }
    setError('');
    setNewName('');
  };

  const handleSaveEdit = (id: string) => {
    const trimmed = editName.trim();
    if (trimmed.length < 2) {
      setError('Category name must be at least 2 characters.');
      return;
    }
    const targetGroup = groups.includes(editGroup) ? editGroup : groups[0];
    const err = onRenameCategory(id, trimmed, targetGroup);
    if (err) {
      setError(err);
      return;
    }
    setError('');
    setEditingId(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#172033]/40"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-lg bg-white rounded-[8px] border border-[#E2E8F0] shadow-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
          <div>
            <h2 className="text-[16px] font-semibold text-[#172033]">
              Manage {module === 'income' ? 'Income' : 'Expense'} Categories
            </h2>
            <p className="text-[11px] text-[#64748B]">
              Editing a category updates future grouping while keeping past transactions intact.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#64748B] hover:text-[#172033]"
            aria-label="Close category manager"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleAdd} className="p-4 bg-[#F8FAFC] border-b border-[#E2E8F0] space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                setError('');
              }}
              placeholder="New category name..."
              className="flex-1 min-w-[160px] h-9 px-3 text-[12px] bg-white border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
            />
            <select
              value={newGroup}
              onChange={(e) => setNewGroup(e.target.value as CategoryGroup)}
              aria-label="New category classification"
              className="h-9 px-2.5 text-[12px] bg-white border border-[#E2E8F0] rounded-[6px] text-[#172033] focus:outline-none focus:border-[#2563EB] shrink-0"
            >
              {groups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="h-9 px-3 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[6px] inline-flex items-center justify-center gap-1 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
          {error && <p className="text-[11px] text-[#DC2626]">{error}</p>}
        </form>

        <div className="max-h-80 overflow-y-auto divide-y divide-[#F1F5F9]">
          {groups.map((grp) => {
            const grpCats = list.filter((c) => c.group === grp);
            return (
              <div key={grp}>
                <div className="px-4 py-2 bg-[#F8FAFC] text-[11px] font-semibold text-[#64748B] border-b border-[#F1F5F9]">
                  {grp} ({grpCats.length})
                </div>
                {grpCats.length === 0 ? (
                  <div className="px-4 py-3 text-[12px] text-[#94A3B8]">
                    No categories in {grp}.
                  </div>
                ) : (
                  grpCats.map((cat) => {
                    const isEditing = editingId === cat.id;
                    return (
                      <div
                        key={cat.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-3 text-[12px] border-b border-[#F1F5F9] last:border-b-0"
                      >
                        {isEditing ? (
                          <div className="flex-1 flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              className="flex-1 min-w-[120px] h-8 px-2.5 text-[12px] border border-[#2563EB] rounded-[6px] focus:outline-none"
                            />
                            <select
                              value={editGroup}
                              onChange={(e) => setEditGroup(e.target.value as CategoryGroup)}
                              aria-label="Edit category classification"
                              className="h-8 px-2 text-[11px] bg-white border border-[#E2E8F0] rounded-[6px] text-[#172033] focus:outline-none focus:border-[#2563EB]"
                            >
                              {groups.map((g) => (
                                <option key={g} value={g}>
                                  {g}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(cat.id)}
                              className="h-8 px-2.5 text-[11px] font-medium bg-[#16A34A] text-white rounded-[6px] inline-flex items-center gap-1"
                            >
                              <Check className="w-3 h-3" />
                              <span>Save</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setError('');
                              }}
                              className="h-8 px-2 text-[11px] text-[#64748B] bg-white border border-[#E2E8F0] rounded-[6px]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="min-w-0 flex items-center gap-2">
                              <span
                                className={`font-medium truncate ${
                                  cat.isActive ? 'text-[#172033]' : 'text-[#94A3B8] line-through'
                                }`}
                              >
                                {cat.name}
                              </span>
                              {!cat.isActive && (
                                <span className="text-[11px] text-[#94A3B8]">· Inactive</span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(cat.id);
                                  setEditName(cat.name);
                                  setEditGroup(
                                    groups.includes(cat.group) ? cat.group : groups[0]
                                  );
                                  setError('');
                                }}
                                className="p-1.5 text-[#64748B] hover:text-[#2563EB] rounded-[6px] hover:bg-[#F8FAFC]"
                                title="Edit category"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onToggleCategory(cat.id)}
                                className={`px-2.5 py-1 text-[11px] font-medium rounded-[6px] border transition-colors ${
                                  cat.isActive
                                    ? 'border-[#E2E8F0] text-[#64748B] hover:text-[#D97706]'
                                    : 'border-[#16A34A]/30 text-[#16A34A] hover:bg-green-50'
                                }`}
                              >
                                {cat.isActive ? (
                                  <span className="inline-flex items-center gap-1">
                                    <PauseCircle className="w-3 h-3" />
                                    Deactivate
                                  </span>
                                ) : (
                                  'Activate'
                                )}
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            );
          })}
        </div>

        <div className="px-4 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 text-[12px] font-medium text-[#172033] bg-white border border-[#E2E8F0] rounded-[6px] hover:bg-slate-50"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
