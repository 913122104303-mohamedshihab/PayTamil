import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  CalendarCheck,
  HandCoins,
  IndianRupee,
  LayoutDashboard,
  Settings,
  Users,
  WalletCards,
  X,
} from 'lucide-react';
import { BusinessSettings, NavModule } from '../types/paytamil';

interface SidebarProps {
  activeModule: NavModule;
  onNavigate: (mod: NavModule) => void;
  settings: BusinessSettings;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: NavModule; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'employees', label: 'Employees', icon: Users },
  { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
  { id: 'payroll', label: 'Payroll', icon: WalletCards },
  { id: 'income', label: 'Income', icon: ArrowDownLeft },
  { id: 'expenditure', label: 'Expenditure', icon: ArrowUpRight },
  { id: 'advances', label: 'Advances & Loans', icon: HandCoins },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({
  activeModule,
  onNavigate,
  settings,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navContent = (
    <div className="w-[248px] bg-[#172554] text-[#DBEAFE] flex flex-col h-full select-none">
      {/* Brand Title */}
      <div className="h-[60px] px-4 flex items-center justify-between border-b border-white/[0.08] shrink-0">
        <button
          type="button"
          onClick={() => {
            onNavigate('dashboard');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 min-w-0 text-left group"
        >
          <div className="w-8 h-8 rounded-[7px] bg-[#2563EB] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-[1.03]">
            <IndianRupee className="w-4 h-4 text-white stroke-[2.25]" />
          </div>
          <div className="min-w-0">
            <div className="text-[15px] font-semibold tracking-[-0.01em] text-white leading-tight truncate">
              PayTamil
            </div>
            <div className="text-[11px] text-[#DBEAFE]/65 leading-tight truncate">
              {settings.businessName}
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden text-[#DBEAFE]/80 hover:text-white p-1.5 rounded-[6px] hover:bg-white/10"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 9 Main Modules */}
      <nav className="flex-1 px-3 py-4 overflow-y-auto space-y-1" aria-label="Primary navigation">
        {NAV_ITEMS.map((item, idx) => {
          const Icon = item.icon;
          const isActive = activeModule === item.id;
          const hasSectionBreak =
            item.id === 'employees' || item.id === 'income' || item.id === 'reports';
          return (
            <div
              key={item.id}
              className={
                hasSectionBreak && idx > 0
                  ? 'pt-2 mt-2 border-t border-white/[0.07]'
                  : undefined
              }
            >
              <button
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  onCloseMobile();
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-[7px] text-[13.5px] font-medium transition-all duration-150 whitespace-nowrap ${
                  isActive
                    ? 'bg-[#2563EB] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_1px_2px_rgba(15,23,42,0.2)]'
                    : 'text-[#DBEAFE]/85 hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    isActive ? 'text-white' : 'text-[#93C5FD]/75'
                  }`}
                />
                <span className="truncate whitespace-nowrap">{item.label}</span>
              </button>
            </div>
          );
        })}
      </nav>

      {/* Subtle Bottom Context */}
      <div className="px-4 py-3 border-t border-white/[0.08] text-[11px] text-[#DBEAFE]/65 font-num shrink-0 flex items-center justify-between gap-2">
        <span className="truncate">{settings.financialYear}</span>
        <span className="shrink-0 text-[#DBEAFE]/85">
          {settings.currencyCode} ({settings.currencySymbol})
        </span>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="no-print hidden lg:block w-[248px] shrink-0 h-screen sticky top-0 border-r border-white/10">
        {navContent}
      </aside>

      {/* Mobile / Tablet Drawer */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-50 lg:hidden flex bg-[#172033]/50"
          onClick={onCloseMobile}
        >
          <div className="h-full" onClick={(e) => e.stopPropagation()}>
            {navContent}
          </div>
        </div>
      )}
    </>
  );
}
