import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Customer, CustomerSegment, Party, Supplier } from '../types/paytamil';

interface PartyEditModalProps {
  party: Party | null;
  allPartiesOfType: Party[];
  onClose: () => void;
  onSaveCustomer: (updated: Customer) => string | null;
  onSaveSupplier: (updated: Supplier) => string | null;
}

function normalizePhone(val: string): string {
  return val.replace(/\D/g, '').slice(-10);
}

export function PartyEditModal({
  party,
  allPartiesOfType,
  onClose,
  onSaveCustomer,
  onSaveSupplier,
}: PartyEditModalProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [customerSegment, setCustomerSegment] = useState<CustomerSegment>('Retail');
  const [supplyCategory, setSupplyCategory] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!party) return;
    setName(party.name);
    setPhone(party.phone);
    setEmail(party.email);
    setAddress(party.address);
    setGstin(party.gstin);
    setNotes(party.notes ?? '');
    if (party.type === 'customer') {
      setCustomerSegment(party.customerSegment ?? 'Retail');
    } else {
      setSupplyCategory(party.supplyCategory ?? '');
      setPaymentTerms(party.paymentTerms ?? '');
    }
    setErr('');
  }, [party]);

  if (!party) return null;

  const label = party.type === 'customer' ? 'Customer' : 'Supplier';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    const trimmedEmail = email.trim();
    const trimmedGstin = gstin.trim().toUpperCase();
    const trimmedAddress = address.trim();

    if (trimmedName.length < 2) {
      setErr(`${label} name must be at least 2 characters.`);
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

    const others = allPartiesOfType.filter((p) => p.id !== party.id);
    if (others.some((p) => p.name.trim().toLowerCase() === trimmedName.toLowerCase())) {
      setErr(`Another ${party.type} with this name already exists.`);
      return;
    }
    const normPhone = normalizePhone(trimmedPhone);
    if (
      normPhone.length >= 7 &&
      others.some((p) => normalizePhone(p.phone) === normPhone)
    ) {
      setErr(`Another ${party.type} already uses this phone number.`);
      return;
    }
    if (
      trimmedGstin &&
      others.some((p) => p.gstin.trim().toUpperCase() === trimmedGstin)
    ) {
      setErr(`Another ${party.type} already uses this GSTIN.`);
      return;
    }

    let saveErr: string | null = null;
    if (party.type === 'customer') {
      saveErr = onSaveCustomer({
        ...party,
        name: trimmedName,
        phone: trimmedPhone,
        email: trimmedEmail,
        address: trimmedAddress,
        gstin: trimmedGstin,
        customerSegment,
        notes: notes.trim(),
      });
    } else {
      saveErr = onSaveSupplier({
        ...party,
        name: trimmedName,
        phone: trimmedPhone,
        email: trimmedEmail,
        address: trimmedAddress,
        gstin: trimmedGstin,
        supplyCategory: supplyCategory.trim(),
        paymentTerms: paymentTerms.trim(),
        notes: notes.trim(),
      });
    }

    if (saveErr) {
      setErr(saveErr);
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#172033]/45"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-md bg-white rounded-[8px] border border-[#E2E8F0] shadow-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
          <div>
            <h3 className="text-[15px] font-semibold text-[#172033]">
              Edit {label} Details
            </h3>
            <div className="text-[11px] font-num text-[#64748B]">ID: {party.id}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#64748B] hover:text-[#172033]"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          <div>
            <label className="block text-[11px] font-medium text-[#64748B] mb-1">
              {label} Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setErr('');
              }}
              className="w-full h-9 px-3 text-[12px] border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Phone
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setErr('');
                }}
                placeholder="+91 ..."
                className="w-full h-9 px-3 text-[12px] font-num border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setErr('');
                }}
                placeholder="name@company.in"
                className="w-full h-9 px-3 text-[12px] border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#64748B] mb-1">
              Address
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street, city, district"
              className="w-full h-9 px-3 text-[12px] border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          {party.type === 'customer' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                  Customer Type
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {(['Retail', 'Wholesale', 'Corporate'] as const).map((seg) => (
                    <button
                      key={seg}
                      type="button"
                      onClick={() => setCustomerSegment(seg)}
                      className={`h-9 px-1 text-[11px] font-medium rounded-[6px] border transition-colors ${
                        customerSegment === seg
                          ? 'bg-[#172554] text-white border-[#172554]'
                          : 'bg-white text-[#64748B] border-[#E2E8F0]'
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
                  className="w-full h-9 px-3 text-[12px] font-num border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                  Supply Category
                </label>
                <input
                  type="text"
                  value={supplyCategory}
                  onChange={(e) => setSupplyCategory(e.target.value)}
                  placeholder="e.g. Grains"
                  className="w-full h-9 px-2.5 text-[12px] border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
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
                  className="w-full h-9 px-2.5 text-[12px] border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                  GSTIN
                </label>
                <input
                  type="text"
                  value={gstin}
                  onChange={(e) => {
                    setGstin(e.target.value);
                    setErr('');
                  }}
                  placeholder="Optional"
                  className="w-full h-9 px-2.5 text-[12px] font-num border border-[#E2E8F0] rounded-[6px] focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-[#64748B] mb-1">
              Notes (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional business note"
              className="w-full h-9 px-3 text-[12px] border border-[#E2E8F0] rounded-[6px]"
            />
          </div>

          {err && <p className="text-[11px] text-[#DC2626]">{err}</p>}

          <div className="pt-2 border-t border-[#E2E8F0] flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 text-[12px] font-medium text-[#64748B] bg-white border border-[#E2E8F0] rounded-[6px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[6px]"
            >
              Save {label}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
