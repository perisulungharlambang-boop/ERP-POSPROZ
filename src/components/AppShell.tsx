import { useState, type ReactNode } from 'react';
import {
  Menu,
  X,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import {
  getAllowedNavItems,
  ROLE_LABELS,
  type ModuleId,
  type NavItem,
} from '@/src/features/auth/permissions';
import type { Profile, Branch } from '@/src/types/database';

interface AppShellProps {
  profile: Profile;
  activeBranch: Branch | null;
  activeModule: ModuleId;
  onSelectModule: (id: ModuleId) => void;
  onRefreshRefs: () => void;
  isRefreshingRefs: boolean;
  onSignOut: () => void;
  children: ReactNode;
}

const GROUP_ORDER: NavItem['group'][] = [
  'Operasional',
  'Penjualan & Piutang',
  'Pembelian & Retur',
  'Pengawasan',
];

export function AppShell({
  profile,
  activeBranch,
  activeModule,
  onSelectModule,
  onRefreshRefs,
  isRefreshingRefs,
  onSignOut,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const allowedItems = getAllowedNavItems(profile.role);
  const activeItem = allowedItems.find((item) => item.id === activeModule);

  function renderNavList(closeOnSelect: boolean) {
    return (
      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-6">
        {GROUP_ORDER.map((groupName) => {
          const items = allowedItems.filter((item) => item.group === groupName);
          if (items.length === 0) return null;
          return (
            <div key={groupName}>
              <div className="px-3 mb-2 text-[11px] font-medium text-slate-400 tracking-wide">
                {groupName}
              </div>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const isActive = item.id === activeModule;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectModule(item.id);
                        if (closeOnSelect) setMobileOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-lg text-sm whitespace-nowrap truncate transition-colors ${
                        isActive
                          ? 'bg-teal-50 text-teal-900 font-semibold'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="h-16 px-6 flex items-center border-b border-slate-200 shrink-0">
          <span className="text-lg font-semibold tracking-tight text-slate-900 whitespace-nowrap">
            PosProz Distributor
          </span>
        </div>

        {renderNavList(false)}

        <div className="p-4 border-t border-slate-200 shrink-0">
          <div className="text-sm font-medium text-slate-900 truncate">
            {profile.full_name}
          </div>
          <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
            <span>{ROLE_LABELS[profile.role]}</span>
            {activeBranch && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{activeBranch.code}</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="mt-3 w-full h-9 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col border-r border-slate-200">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
              <span className="text-base font-semibold text-slate-900 whitespace-nowrap">
                PosProz Distributor
              </span>
              <button
                type="button"
                aria-label="Tutup menu"
                onClick={() => setMobileOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNavList(true)}
            <div className="p-4 border-t border-slate-200">
              <div className="text-sm font-medium text-slate-900 truncate">
                {profile.full_name}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {ROLE_LABELS[profile.role]}
                {activeBranch ? ` · ${activeBranch.code}` : ''}
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="mt-3 w-full h-9 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-2"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Buka menu"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline">PosProz</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-medium text-slate-900 truncate">
                {activeItem?.label ?? 'Modul'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onRefreshRefs}
              disabled={isRefreshingRefs}
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshingRefs ? 'animate-spin' : ''}`}
              />
              <span>Muat Ulang</span>
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>
      </div>
    </div>
  );
}
