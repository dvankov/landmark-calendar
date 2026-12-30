import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Bell,
  CalendarRange,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  Download,
  GanttChart,
  Loader2,
  LogOut,
  Megaphone,
  MoreHorizontal,
  Table2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { ViewMode } from '../types/campaign';

interface SidebarProps {
  activeView: ViewMode;
  onChangeView: (view: ViewMode) => void;
  selectedYear: number | 'all';
  onChangeYear: (year: number | 'all') => void;
  unreadAlertsCount: number;
  criticalAlertsCount: number;
  totalCampaignsInYear: number;
  totalAllCampaigns: number;
  yearCampaignsCount: number;
  copyingFromYear: boolean;
  clearingCampaigns: boolean;
  exportingBackup: boolean;
  onOpenCopyFromYear: () => void;
  onOpenClearYear: () => void;
  onExportBackupJson: () => void;
  totalTasksInYear: number;
  totalUsersCount: number;
  canManageUsers: boolean;
  user: User;
  staffDisplayName?: string;
  staffSubtitle?: string;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeView,
  onChangeView,
  selectedYear,
  onChangeYear,
  unreadAlertsCount,
  criticalAlertsCount,
  totalCampaignsInYear,
  totalAllCampaigns,
  yearCampaignsCount,
  copyingFromYear,
  clearingCampaigns,
  exportingBackup,
  onOpenCopyFromYear,
  onOpenClearYear,
  onExportBackupJson,
  totalTasksInYear,
  totalUsersCount,
  canManageUsers,
  user,
  staffDisplayName,
  staffSubtitle,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [adMenuOpen, setAdMenuOpen] = useState(true);
  const [periodMenuOpen, setPeriodMenuOpen] = useState(false);

  useEffect(() => {
    if (!periodMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest('[data-period-menu="true"]')) {
        setPeriodMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPeriodMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [periodMenuOpen]);

  const adSubItems: { id: ViewMode; label: string; icon: typeof CalendarRange; count?: number }[] = [
    { id: 'table', label: 'Рекламни кампании', icon: Table2, count: totalCampaignsInYear },
    { id: 'annual-calendar', label: 'Годишен календар', icon: CalendarRange },
    { id: 'year', label: 'Годишен бюджет', icon: GanttChart },
  ];

  const isAdSectionActive = adSubItems.some((item) => item.id === activeView);

  const navItems: { id: ViewMode; label: string; icon: typeof CalendarRange; count?: number }[] = [
    { id: 'tasks', label: 'Календар със задачи', icon: ClipboardList, count: totalTasksInYear },
    { id: 'notifications', label: 'Известия и правила', icon: Bell, count: unreadAlertsCount },
  ];

  const handleNav = (view: ViewMode) => {
    onChangeView(view);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#132238] text-white select-none">
      {/* Brand header */}
      <div className="px-5 pt-5 pb-4 border-b border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/assets/landmark-logo.png"
            alt="Landmark Creek Hotel & Wellness"
            className="w-9 h-9 rounded-full object-cover shrink-0 ring-1 ring-white/20"
          />
          <div className="min-w-0">
            <span className="font-display text-lg font-semibold tracking-tight text-white block leading-tight truncate">
              Landmark Creek
            </span>
            <span className="text-xs text-[#DFCFAF]/80 mt-0.5 block">
              Работен календар
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Затвори менюто"
          className="lg:hidden p-1.5 text-white/70 hover:text-white rounded-md cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Year selector */}
      <div className="px-5 py-3 border-b border-white/10">
        {(() => {
          const fallbackYear = Math.min(2035, Math.max(2025, new Date().getFullYear()));
          const activeYear = typeof selectedYear === 'number' ? selectedYear : fallbackYear;
          return (
            <>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <p className="text-[12px] font-medium text-white/55">Период на планиране</p>
                <div data-period-menu="true" className="relative">
                  <button
                    type="button"
                    onClick={() => setPeriodMenuOpen((prev) => !prev)}
                    aria-haspopup="menu"
                    aria-expanded={periodMenuOpen}
                    aria-label="Още опции за периода"
                    title="Още опции"
                    className={`p-1 -mr-1 rounded-md transition-colors cursor-pointer ${
                      periodMenuOpen
                        ? 'bg-white/15 text-white'
                        : 'text-white/55 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>

                  {periodMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-full mt-1.5 z-40 w-48 bg-[#0D1829] border border-white/15 rounded-xl shadow-2xl py-1.5"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        disabled={copyingFromYear || totalAllCampaigns === 0}
                        onClick={() => {
                          setPeriodMenuOpen(false);
                          onCloseMobile();
                          onOpenCopyFromYear();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#DFCFAF] hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed text-left"
                      >
                        {copyingFromYear ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>Копирай от</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={clearingCampaigns || yearCampaignsCount === 0}
                        onClick={() => {
                          setPeriodMenuOpen(false);
                          onCloseMobile();
                          onOpenClearYear();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#F6B3B6] hover:bg-[#B4343B]/25 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed text-left"
                      >
                        {clearingCampaigns ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>Изпразни {activeYear}</span>
                      </button>

                      <div className="my-1 border-t border-white/10" role="separator" />

                      <button
                        type="button"
                        role="menuitem"
                        disabled={exportingBackup}
                        onClick={() => {
                          setPeriodMenuOpen(false);
                          onCloseMobile();
                          onExportBackupJson();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-white/85 hover:bg-white/10 hover:text-white transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed text-left"
                      >
                        {exportingBackup ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        ) : (
                          <Download className="w-3.5 h-3.5 shrink-0 text-[#DFCFAF]" />
                        )}
                        <span>{exportingBackup ? 'Експортиране...' : 'Пълен бекъп (JSON)'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-0.5 p-1 bg-[#0D1829] rounded-lg">
                <button
                  type="button"
                  onClick={() => onChangeYear(Math.max(2025, activeYear - 1))}
                  disabled={activeYear <= 2025}
                  aria-label="Предишна година"
                  title="Предишна година"
                  className="p-1 text-white/65 hover:text-white hover:bg-white/10 rounded-md transition-colors cursor-pointer shrink-0 disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <div className="flex-1 grid grid-cols-3 gap-0.5 items-center">
                  {activeYear > 2025 ? (
                    <button
                      type="button"
                      onClick={() => onChangeYear(activeYear - 1)}
                      className="py-1 px-0.5 text-center font-mono tabular-nums text-[11.5px] font-medium text-white/55 hover:text-white hover:bg-white/5 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {activeYear - 1}
                    </button>
                  ) : (
                    <span aria-hidden="true" />
                  )}
                  <span className="py-1 px-0.5 text-center font-mono tabular-nums text-[12px] font-semibold bg-[#B8924A] text-[#0D1829] rounded-md select-none whitespace-nowrap">
                    {activeYear}
                  </span>
                  {activeYear < 2035 ? (
                    <button
                      type="button"
                      onClick={() => onChangeYear(activeYear + 1)}
                      className="py-1 px-0.5 text-center font-mono tabular-nums text-[11.5px] font-medium text-white/55 hover:text-white hover:bg-white/5 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {activeYear + 1}
                    </button>
                  ) : (
                    <span aria-hidden="true" />
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onChangeYear(Math.min(2035, activeYear + 1))}
                  disabled={activeYear >= 2035}
                  aria-label="Следваща година"
                  title="Следваща година"
                  className="p-1 text-white/65 hover:text-white hover:bg-white/10 rounded-md transition-colors cursor-pointer shrink-0 disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          );
        })()}
      </div>

      {/* Primary navigation */}
      <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto" aria-label="Основна навигация">
        {/* Collapsible Category: Реклама */}
        <div>
          <button
            type="button"
            onClick={() => setAdMenuOpen((prev) => !prev)}
            aria-expanded={adMenuOpen}
            aria-controls="sidebar-ad-subcategories"
            className={`w-full flex items-center justify-between gap-2.5 px-3 py-1.5 rounded-lg text-[13.5px] transition-colors cursor-pointer whitespace-nowrap ${
              isAdSectionActive && !adMenuOpen
                ? 'bg-white/10 text-white font-medium'
                : isAdSectionActive
                  ? 'text-white font-medium hover:bg-white/5'
                  : 'text-white/70 hover:text-white hover:bg-white/5'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Megaphone
                className={`w-4 h-4 shrink-0 ${
                  isAdSectionActive ? 'text-[#DFCFAF]' : 'text-white/50'
                }`}
              />
              <span className="truncate">Реклама</span>
            </span>

            <ChevronDown
              className={`w-3.5 h-3.5 shrink-0 text-white/50 transition-transform duration-150 ${
                adMenuOpen ? 'rotate-180 text-[#DFCFAF]' : ''
              }`}
            />
          </button>

          {adMenuOpen && (
            <div
              id="sidebar-ad-subcategories"
              className="mt-0.5 pl-4 space-y-0.5"
            >
              {adSubItems.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-white/10 text-white font-medium'
                        : 'text-white/70 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon
                        className={`w-3.5 h-3.5 shrink-0 ${
                          active ? 'text-[#DFCFAF]' : 'text-white/50'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>

                    {typeof item.count === 'number' && item.count > 0 && (
                      <span className="font-mono tabular-nums text-xs text-white/45 shrink-0">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          const isAlerts = item.id === 'notifications';

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-1.5 rounded-lg text-[13.5px] transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-white/10 text-white font-medium'
                  : 'text-white/70 hover:text-white hover:bg-white/5'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-[#DFCFAF]' : 'text-white/50'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>

              {typeof item.count === 'number' && item.count > 0 && (
                <span
                  className={`font-mono tabular-nums text-xs shrink-0 ${
                    isAlerts && criticalAlertsCount > 0
                      ? 'text-[#F6B3B6] font-semibold'
                      : isAlerts
                        ? 'text-[#DFCFAF] font-semibold'
                        : 'text-white/45'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}

        {/* Compact workflow summary */}
        <div className="pt-3.5 mt-3 border-t border-white/10 px-3 space-y-2">
          <p className="text-[12px] font-medium text-white/50">Оперативен фокус</p>
          <div className="flex items-center justify-between text-xs">
            <span className="text-white/70">Активни известия</span>
            <span className="font-mono tabular-nums text-[#DFCFAF] font-medium">
              {unreadAlertsCount}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-white/70">Спешни известия</span>
            <span
              className={`font-mono tabular-nums font-medium ${
                criticalAlertsCount > 0 ? 'text-[#F6B3B6]' : 'text-white/50'
              }`}
            >
              {criticalAlertsCount}
            </span>
          </div>
        </div>
      </nav>

      {/* Users / Team Management Tab right above the profile footer */}
      {canManageUsers && (
        <div className="px-3 py-2 border-t border-white/10">
          <button
            type="button"
            onClick={() => handleNav('users')}
            className={`w-full flex items-center justify-between gap-2.5 px-3 py-1.5 rounded-lg text-[13.5px] transition-colors cursor-pointer whitespace-nowrap ${
              activeView === 'users'
                ? 'bg-white/10 text-white font-medium'
                : 'text-white/70 hover:text-white hover:bg-white/5'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Users
                className={`w-4 h-4 shrink-0 ${
                  activeView === 'users' ? 'text-[#DFCFAF]' : 'text-white/50'
                }`}
              />
              <span className="truncate">Потребители</span>
            </span>
            {totalUsersCount > 0 && (
              <span className="font-mono tabular-nums text-xs text-white/45 shrink-0">
                {totalUsersCount}
              </span>
            )}
          </button>
        </div>
      )}

      {/* Signed-in team member footer */}
      <div className="p-4 border-t border-white/10 bg-[#0D1829]/60">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={staffDisplayName || user.displayName || 'Профил'}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-white/15 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-[#B8924A]/25 text-[#DFCFAF] flex items-center justify-center text-xs font-semibold shrink-0">
                {(staffDisplayName || user.displayName || user.email || 'L')
                  .charAt(0)
                  .toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-medium text-white truncate">
                {staffDisplayName || user.displayName || 'Екип Landmark'}
              </p>
              <p className="text-[12px] text-white/55 truncate">
                {staffSubtitle ||
                  (user.email?.endsWith('@staff.landmarkcreek.local')
                    ? user.email.replace('@staff.landmarkcreek.local', '')
                    : user.email)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            title="Изход от профила"
            aria-label="Изход от профила"
            className="p-2 text-white/60 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-64 xl:w-72 shrink-0 h-screen sticky top-0 border-r border-[#0D1829]">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0D1829]/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full shadow-2xl z-10">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
