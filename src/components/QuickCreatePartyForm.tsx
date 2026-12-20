import { useEffect, useState } from 'react';
import {
  CustomerCreatePayload,
  CustomerSegment,
  Party,
  SupplierCreatePayload,
} from '../types/paytamil';

interface QuickCreatePartyFormProps {
  type: 'customer' | 'supplier';
  initialName?: string;
  existingParties: Party[];
  contextLabel?: string;
  onCancel: () => void;
  onSubmit: (
    payload: CustomerCreatePayload | SupplierCreatePayload
  ) => Party | null;
}

function normalizePhone(val: string): string {
  return val.replace(/\D/g, '').slice(-10);
}

export function QuickCreatePartyForm({
  type,
  initialName = '',
  existingParties,
  contextLabel,
  onCancel,
  onSubmit,
}: QuickCreatePartyFormProps) {
  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [segment, setSegment] = useState<CustomerSegment>('Retail');
  const [supplyCategory, setSupplyCategory] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    setName(initialName);
    setPhone('');
    setEmail('');
    setAddress('');
    setGstin('');
    setSegment('Retail');
    setSupplyCategory('');
    setPaymentTerms('');
    setErr('');
  }, [initialName, type]);

  const label = type === 'customer' ? 'Customer' : 'Supplier';

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    const trimmedEmail = email.trim();
    const trimmedAddress = address.trim();
    const trimmedGstin = gstin.trim().toUpperCase();

    if (trimmedName.length < 2) {
      setErr(`Enter a valid ${type} name (min 2 characters).`);
      return;
    }
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErr('Enter a valid email address.');
      return;
    }
    if (trimmedGstin && !/^[0-9A-Z]{15}$/.test(trimmedGstin)) {
      setErr('GSTIN must be 15 alphanumeric characters.');
      return;
    }

    const sameType = existingParties.filter((p) => p.type === type);
    if (
      sameType.some(
        (p) => p.name.trim().toLowerCase() === trimmedName.toLowerCase()
      )
    ) {
      setErr(`A ${type} with this name already exists.`);
      return;
    }
    const normPhone = normalizePhone(trimmedPhone);
    if (
      normPhone.length >= 7 &&
      sameType.some((p) => normalizePhone(p.phone) === normPhone)
    ) {
      setErr(`Another ${type} already uses this phone number.`);
      return;
    }
    if (
      trimmedGstin &&
      sameType.some((p) => p.gstin.trim().toUpperCase() === trimmedGstin)
    ) {
      setErr(`Another ${type} already uses this GSTIN.`);
      return;
    }

    const payload: CustomerCreatePayload | SupplierCreatePayload =
      type === 'customer'
        ? {
            name: trimmedName,
            phone: trimmedPhone,
            email: trimmedEmail,
            address: trimmedAddress,
            gstin: trimmedGstin,
            customerSegment: segment,
          }
        : {
            name: trimmedName,
            phone: trimmedPhone,
            email: trimmedEmail,
            address: trimmedAddress,
            gstin: trimmedGstin,
            supplyCategory: supplyCategory.trim(),
            paymentTerms: paymentTerms.trim(),
          };

    const created = onSubmit(payload);
    if (!created) {
      setErr(`A ${type} with matching details already exists.`);
    }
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
      <div>
        <label className="block text-[11px] font-medium text-[#64748B] mb-1">
          {label} Name *
        </label>
        <input
          type="text"
          autoFocus
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setErr('');
          }}
          placeholder={`Enter ${type} name`}
          className="w-full h-9 px-3 text-[12px] bg-white border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-medium text-[#64748B] mb-1">
            Phone (Optional)
          </label>
          <input
            type="text"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              setErr('');
            }}
            placeholder="+91 ..."
            className="w-full h-9 px-3 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[#64748B] mb-1">
            Email (Optional)
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setErr('');
            }}
            placeholder="name@company.in"
            className="w-full h-9 px-3 text-[12px] bg-white border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
          />
        </div>
      </div>

      <div>
        <label className="block text-[11px] font-medium text-[#64748B] mb-1">
          Address (Optional)
        </label>
        <input
          type="text"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="Street, city"
          className="w-full h-9 px-3 text-[12px] bg-white border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
        />
      </div>

      {type === 'customer' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-[#64748B] mb-1">
              Customer Type
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(['Retail', 'Wholesale', 'Corporate'] as const).map((seg) => (
                <button
                  key={seg}
                  type="button"
                  onClick={() => setSegment(seg)}
                  className={`h-9 px-2 text-[11px] font-medium rounded-[6px] border transition-colors whitespace-nowrap ${
                    segment === seg
                      ? 'bg-[#172554] text-white border-[#172554]'
                      : 'bg-white text-[#64748B] border-[#E2E8F0] hover:text-[#172033]'
                  }`}
                >
                  {seg}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#64748B] mb-1">
              GSTIN (Optional)
            </label>
            <input
              type="text"
              value={gstin}
              onChange={(e) => {
                setGstin(e.target.value);
                setErr('');
              }}
              placeholder="33..."
              className="w-full h-9 px-3 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-[#64748B] mb-1">
              Supply Category
            </label>
            <input
              type="text"
              value={supplyCategory}
              onChange={(e) => setSupplyCategory(e.target.value)}
              placeholder="e.g. Grains"
              className="w-full h-9 px-3 text-[12px] bg-white border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#64748B] mb-1">
              Payment Terms
            </label>
            <input
              type="text"
              value={paymentTerms}
              onChange={(e) => setPaymentTerms(e.target.value)}
              placeholder="Net 7 Days"
              className="w-full h-9 px-3 text-[12px] bg-white border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#64748B] mb-1">
              GSTIN (Optional)
            </label>
            <input
              type="text"
              value={gstin}
              onChange={(e) => {
                setGstin(e.target.value);
                setErr('');
              }}
              placeholder="33..."
              className="w-full h-9 px-3 text-[12px] font-num bg-white border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
            />
          </div>
        </div>
      )}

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
