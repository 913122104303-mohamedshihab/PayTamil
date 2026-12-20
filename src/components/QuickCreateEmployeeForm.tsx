import { useEffect, useState } from 'react';
import { Employee } from '../types/paytamil';

interface QuickCreateEmployeeFormProps {
  initialName?: string;
  existingEmployees: Employee[];
  onCancel: () => void;
  onSubmit: (payload: {
    name: string;
    phone: string;
    designation: string;
    basicSalary: number;
    allowances: number;
  }) => Employee;
}

export function QuickCreateEmployeeForm({
  initialName = '',
  existingEmployees,
  onCancel,
  onSubmit,
}: QuickCreateEmployeeFormProps) {
  const [name, setName] = useState(initialName);
  const [designation, setDesignation] = useState('');
  const [phone, setPhone] = useState('');
  const [basicSalary, setBasicSalary] = useState('15000');
  const [err, setErr] = useState('');

  useEffect(() => {
    setName(initialName);
    setDesignation('');
    setPhone('');
    setBasicSalary('15000');
    setErr('');
  }, [initialName]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const trimmed = name.trim();
    const sal = Number(basicSalary) || 0;
    if (trimmed.length < 2) {
      setErr('Enter employee name (min 2 characters).');
      return;
    }
    if (
      existingEmployees.some(
        (emp) => emp.name.trim().toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      setErr('An employee with this name already exists.');
      return;
    }
    if (sal <= 0) {
      setErr('Enter a valid basic salary.');
      return;
    }

    onSubmit({
      name: trimmed,
      phone: phone.trim(),
      designation: designation.trim() || 'Staff Associate',
      basicSalary: sal,
      allowances: 0,
    });
  };

  return (
    <form
      onSubmit={handleFormSubmit}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onCancel();
        }
      }}
      className="p-4 space-y-3.5 overflow-y-auto flex-1"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-medium text-[#64748B] mb-1">
            Employee Name *
          </label>
          <input
            type="text"
            autoFocus
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setErr('');
            }}
            placeholder="Enter full name"
            className="w-full h-9 px-3 text-[12px] bg-white border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[#64748B] mb-1">
            Designation (Optional)
          </label>
          <input
            type="text"
            value={designation}
            onChange={(e) => setDesignation(e.target.value)}
            placeholder="Staff Associate"
            className="w-full h-9 px-3 text-[12px] bg-white border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-medium text-[#64748B] mb-1">
            Phone (Optional)
          </label>
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 ..."
            className="w-full h-9 px-3 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[#64748B] mb-1">
            Basic Salary (₹) *
          </label>
          <input
            type="number"
            min="1"
            step="any"
            value={basicSalary}
            onChange={(e) => {
              setBasicSalary(e.target.value);
              setErr('');
            }}
            className="w-full h-9 px-3 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
          />
        </div>
      </div>

      {err && <p className="text-[12px] text-[#DC2626]">{err}</p>}

      <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="h-9 px-4 text-[12px] font-semibold text-[#172033] bg-[#F1F5F9] border border-[#CBD5E1] rounded-[6px] hover:bg-[#E2E8F0] transition-colors"
        >
          Back
        </button>
        <button
          type="submit"
          className="h-9 px-4 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[6px]"
        >
          Save &amp; Select
        </button>
      </div>
    </form>
  );
}
