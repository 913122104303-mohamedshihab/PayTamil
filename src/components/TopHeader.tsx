import { useEffect, useRef, useState } from 'react';
import { Bell, ChevronRight, Menu, Search, Settings, X } from 'lucide-react';
import {
  AppNotification,
  AppState,
  NavModule,
} from '../types/paytamil';
import { formatINR, formatRelativeTime } from '../utils/accounting';

const MODULE_TITLES: Record<NavModule, string> = {
  dashboard: 'Dashboard',
  employees: 'Employees',
  attendance: 'Attendance',
  payroll: 'Payroll',
  income: 'Income',
  expenditure: 'Expenditure',
  advances: 'Advances & Loans',
  reports: 'Reports',
  settings: 'Settings',
};

const AVATAR_URL = '/src/assets/images/owner_profile_avatar_1797309033385.jpg';

interface TopHeaderProps {
  activeModule: NavModule;
  state: AppState;
  onNavigate: (mod: NavModule) => void;
  onOpenMobileNav: () => void;
  onSelectSearchResult: (mod: NavModule, itemId?: string) => void;
  onMarkNotificationsRead: () => void;
  onResetSampleData: () => void;
}

export function TopHeader({
  activeModule,
  state,
  onNavigate,
  onOpenMobileNav,
  onSelectSearchResult,
  onMarkNotificationsRead,
  onResetSampleData,
}: TopHeaderProps) {
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [avatarErr, setAvatarErr] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) setSearchOpen(false);
      if (notifRef.current && !notifRef.current.contains(target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(target)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const q = query.trim().toLowerCase();
  const searchResults = q
    ? [
        ...state.incomes
          .filter(
            (t) =>
              t.id.toLowerCase().includes(q) ||
              t.customerName.toLowerCase().includes(q) ||
              t.description.toLowerCase().includes(q)
          )
          .slice(0, 3)
          .map((t) => ({
            id: t.id,
            module: 'income' as NavModule,
            title: `${t.id} · ${t.customerName}`,
            sub: t.description || t.categoryName,
            amount: `+${formatINR(t.amount)}`,
            tone: 'text-[#16A34A]',
          })),
        ...state.expenses
          .filter(
            (t) =>
              t.id.toLowerCase().includes(q) ||
              t.supplierName.toLowerCase().includes(q) ||
              t.description.toLowerCase().includes(q)
          )
          .slice(0, 3)
          .map((t) => ({
            id: t.id,
            module: 'expenditure' as NavModule,
            title: `${t.id} · ${t.supplierName}`,
            sub: t.description || t.categoryName,
            amount: `-${formatINR(t.amount)}`,
            tone: 'text-[#DC2626]',
          })),
        ...state.employees
          .filter(
            (e) =>
              e.id.toLowerCase().includes(q) ||
              e.name.toLowerCase().includes(q) ||
              e.designation.toLowerCase().includes(q)
          )
          .slice(0, 3)
          .map((e) => ({
            id: e.id,
            module: 'employees' as NavModule,
            title: `${e.id} · ${e.name}`,
            sub: `${e.designation} · ${e.department}`,
            amount: formatINR(e.basicSalary + e.allowances),
            tone: 'text-[#172033]',
          })),
      ]
    : [];

  const unreadCount = state.notifications.filter((n) => !n.read).length;
  const pageTitle = MODULE_TITLES[activeModule];

  return (
    <header className="no-print h-[60px] bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0] px-4 md:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 shrink-0">
      {/* Left: Mobile Menu + Page Title & Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          className="lg:hidden w-9 h-9 rounded-[7px] border border-[#E2E8F0] flex items-center justify-center text-[#172033] hover:bg-[#F8FAFC] transition-colors"
          aria-label="Open navigation"
        >
          <Menu className="w-4 h-4" />
        </button>

        <nav aria-label="Breadcrumb" className="min-w-0 flex items-center gap-1.5 text-[12px] text-[#64748B]">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="hover:text-[#172033] whitespace-nowrap transition-colors"
          >
            PayTamil
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
          <span className="text-[#172033] font-medium truncate">{pageTitle}</span>
        </nav>
      </div>

      {/* Right: Global Search, Notifications, Profile */}
      <div className="flex items-center gap-2.5 shrink-0">
        {/* Global Search */}
        <div ref={searchRef} className="relative hidden sm:block w-56 md:w-72">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setSearchOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setSearchOpen(false);
            }}
            placeholder="Search invoices, bills, staff..."
            aria-label="Global search"
            className="w-full h-9 pl-8 pr-7 text-[12px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-[7px] text-[#172033] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/10 transition-all"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSearchOpen(false);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#172033]"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {searchOpen && q && (
            <div className="absolute right-0 mt-1.5 w-[340px] bg-white border border-[#E2E8F0] rounded-[8px] shadow-lg overflow-hidden z-50">
              {searchResults.length === 0 ? (
                <div className="px-4 py-5 text-center text-[12px] text-[#64748B]">
                  No records matching &ldquo;{query.trim()}&rdquo;.
                </div>
              ) : (
                <ul className="divide-y divide-[#F1F5F9] max-h-72 overflow-y-auto">
                  {searchResults.map((res) => (
                    <li key={`${res.module}-${res.id}`}>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          setQuery('');
                          onSelectSearchResult(res.module, res.id);
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-[#F8FAFC] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-[12px] font-medium text-[#172033] truncate">
                            {res.title}
                          </div>
                          <div className="text-[11px] text-[#64748B] truncate">{res.sub}</div>
                        </div>
                        <span className={`text-[12px] font-num font-medium shrink-0 ${res.tone}`}>
                          {res.amount}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Notifications */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((o) => !o);
              setProfileOpen(false);
            }}
            aria-label="Notifications"
            className="relative w-9 h-9 rounded-[6px] border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] flex items-center justify-center text-[#64748B] hover:text-[#172033]"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#2563EB] text-white text-[10px] font-semibold flex items-center justify-center font-num">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-1.5 w-80 bg-white border border-[#E2E8F0] rounded-[8px] shadow-lg overflow-hidden z-50">
              <div className="px-3.5 py-2.5 border-b border-[#E2E8F0] flex items-center justify-between">
                <span className="text-[12px] font-semibold text-[#172033]">Notifications</span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkNotificationsRead}
                    className="text-[11px] font-medium text-[#2563EB] hover:underline"
                  >
                    Mark all read
                  </button>
                )}
              </div>
              <ul className="divide-y divide-[#F1F5F9] max-h-72 overflow-y-auto">
                {state.notifications.map((n: AppNotification) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onNavigate(n.module);
                      }}
                      className={`w-full px-3.5 py-2.5 text-left hover:bg-[#F8FAFC] ${
                        !n.read ? 'bg-[#2563EB]/[0.03]' : ''
                      }`}
                    >
                      <div className="text-[12px] font-medium text-[#172033]">{n.title}</div>
                      <div className="text-[11px] text-[#64748B] mt-0.5 flex items-center justify-between gap-2">
                        <span className="truncate">{n.detail}</span>
                        <span className="shrink-0">{formatRelativeTime(n.timestamp)}</span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Business / Owner Profile */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((o) => !o);
              setNotifOpen(false);
            }}
            className="flex items-center gap-2 h-9 pl-1 pr-2 rounded-[6px] hover:bg-[#F8FAFC] transition-colors"
          >
            {avatarErr ? (
              <div className="w-7 h-7 rounded-[6px] bg-[#172554] text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
                {state.settings.ownerName.slice(0, 2).toUpperCase()}
              </div>
            ) : (
              <img
                src={AVATAR_URL}
                alt={state.settings.ownerName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarErr(true)}
                className="w-7 h-7 rounded-[6px] object-cover border border-[#E2E8F0] shrink-0"
              />
            )}
            <div className="hidden md:block text-left">
              <div className="text-[12px] font-semibold text-[#172033] leading-tight whitespace-nowrap">
                {state.settings.ownerName}
              </div>
              <div className="text-[11px] text-[#64748B] leading-tight whitespace-nowrap">
                {state.settings.businessName}
              </div>
            </div>
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-1.5 w-56 bg-white border border-[#E2E8F0] rounded-[8px] shadow-lg py-1.5 z-50">
              <div className="px-3.5 py-2 border-b border-[#F1F5F9]">
                <div className="text-[12px] font-semibold text-[#172033]">
                  {state.settings.businessName}
                </div>
                <div className="text-[11px] text-[#64748B] truncate">
                  {state.settings.ownerEmail}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onNavigate('settings');
                }}
                className="w-full px-3.5 py-2 text-left text-[12px] text-[#172033] hover:bg-[#F8FAFC] flex items-center gap-2"
              >
                <Settings className="w-3.5 h-3.5 text-[#64748B]" />
                <span>Business Settings</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
