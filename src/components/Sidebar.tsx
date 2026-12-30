import React from 'react';
import {
  Home,
  BookOpen,
  CheckSquare,
  FolderOpen,
  Fuel,
  Sparkles,
  TrendingUp,
  Wallet,
  Shield,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Lock,
  Unlock,
  Sun,
  Moon,
  X,
  HardDrive,
  Cloud,
  CloudOff,
  Loader2,
} from 'lucide-react';
import type { AppView, ThemeMode } from '../types/workspace';
import type { CloudSyncStatus } from '../lib/cloudSync';
import { BrandLogo } from './BrandLogo';

interface SidebarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  workspaceName: string;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  vaultConfigured: boolean;
  vaultUnlocked: boolean;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenCommandPalette: () => void;
  notesCount: number;
  activeTasksCount: number;
  transactionsCount?: number;
  fuelLogsCount?: number;
  marketsCount?: number;
  filesCount?: number;
  aiConversationsCount?: number;
  cloudEmail?: string | null;
  cloudSyncStatus?: CloudSyncStatus;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelectView,
  workspaceName,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  vaultConfigured,
  vaultUnlocked,
  theme,
  onToggleTheme,
  onOpenCommandPalette,
  notesCount,
  activeTasksCount,
  transactionsCount = 0,
  fuelLogsCount = 0,
  marketsCount = 0,
  filesCount = 0,
  aiConversationsCount = 0,
  cloudEmail = null,
  cloudSyncStatus = 'unconfigured',
}) => {
  const navItems: {
    id: AppView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string | number;
  }[] = [
    { id: 'overview', label: 'Overview', icon: Home },
    { id: 'finance', label: 'Finance', icon: Wallet, badge: transactionsCount || undefined },
    { id: 'fuel', label: 'Fuel & Mileage', icon: Fuel, badge: fuelLogsCount || undefined },
    { id: 'markets', label: 'Markets', icon: TrendingUp, badge: marketsCount || undefined },
    { id: 'files', label: 'Files', icon: FolderOpen, badge: filesCount || undefined },
    { id: 'ai', label: 'AI Assistant', icon: Sparkles, badge: aiConversationsCount || undefined },
    { id: 'notes', label: 'Work & Memory', icon: BookOpen, badge: notesCount },
    { id: 'tasks', label: 'Tasks', icon: CheckSquare, badge: activeTasksCount || undefined },
    {
      id: 'vault',
      label: 'Private Vault',
      icon: Shield,
      badge: vaultConfigured ? (vaultUnlocked ? 'Open' : 'Locked') : 'Setup',
    },
    { id: 'settings', label: 'Customize & Backup', icon: Settings },
  ];

  const renderSidebarContent = (isMobile: boolean) => {
    const isCollapsed = !isMobile && collapsed;

    return (
      <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800 select-none">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 h-16 border-b border-slate-100 dark:border-slate-800/80">
          {!isCollapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandLogo size={34} className="shadow-sm rounded-xl" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {workspaceName}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <HardDrive className="w-3 h-3" />
                  <span>Personal Workspace</span>
                </div>
              </div>
            </div>
          )}
          {isCollapsed && (
            <BrandLogo size={34} className="mx-auto shadow-sm rounded-xl" />
          )}
          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Close navigation menu"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              className={`p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
                isCollapsed ? 'hidden' : ''
              }`}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Expand button when collapsed */}
        {isCollapsed && (
          <div className="px-2 pt-3 flex justify-center">
            <button
              type="button"
              onClick={onToggleCollapse}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Expand sidebar"
              aria-label="Expand sidebar"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Quick Search / Command Palette Trigger */}
        <div className="px-3 pt-3">
          <button
            type="button"
            onClick={() => {
              onOpenCommandPalette();
              if (isMobile) onCloseMobile();
            }}
            className={`w-full flex items-center ${
              isCollapsed ? 'justify-center px-2' : 'justify-between px-3'
            } py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700 hover:text-slate-700 dark:hover:text-slate-200 text-xs transition-colors`}
            title="Command Palette (Ctrl+K)"
          >
            <span className="flex items-center gap-2">
              <Search className="w-3.5 h-3.5 shrink-0" />
              {!isCollapsed && <span>Quick Jump...</span>}
            </span>
            {!isCollapsed && (
              <kbd className="px-1.5 py-0.5 text-[10px] font-medium rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                Ctrl K
              </kbd>
            )}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectView(item.id);
                  if (isMobile) onCloseMobile();
                }}
                title={isCollapsed ? item.label : undefined}
                className={`w-full flex items-center ${
                  isCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                } py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? 'accent-soft-bg accent-text shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!isCollapsed && item.badge !== undefined && (
                  <span
                    className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                      active
                        ? 'bg-white/80 dark:bg-slate-900/60 accent-text'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Status & Theme Toggle */}
        <div className="p-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
          {!isCollapsed && cloudEmail && (
            <button
              type="button"
              onClick={() => {
                onSelectView('settings');
                if (isMobile) onCloseMobile();
              }}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs transition-colors"
            >
              <span className="flex items-center gap-2 min-w-0 text-slate-600 dark:text-slate-300">
                {cloudSyncStatus === 'syncing' ? (
                  <Loader2 className="w-3.5 h-3.5 accent-text animate-spin shrink-0" />
                ) : cloudSyncStatus === 'error' ? (
                  <CloudOff className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                ) : (
                  <Cloud className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                )}
                <span className="truncate">{cloudEmail}</span>
              </span>
              <span
                className={`text-[10px] font-semibold uppercase tracking-wider shrink-0 ${
                  cloudSyncStatus === 'error'
                    ? 'text-rose-500'
                    : cloudSyncStatus === 'syncing'
                      ? 'accent-text'
                      : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {cloudSyncStatus === 'syncing'
                  ? 'Sync'
                  : cloudSyncStatus === 'error'
                    ? 'Err'
                    : 'OK'}
              </span>
            </button>
          )}

          {!isCollapsed && (
            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs">
              <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                {vaultUnlocked ? (
                  <Unlock className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                )}
                <span>Vault {vaultConfigured ? (vaultUnlocked ? 'Unlocked' : 'Locked') : 'Not Set'}</span>
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                AES-256
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className={`w-full flex items-center ${
              isCollapsed ? 'justify-center px-2' : 'justify-between px-3'
            } py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors`}
          >
            <span className="flex items-center gap-2.5">
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              {!isCollapsed && <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>}
            </span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex bg-slate-950/50 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onCloseMobile();
          }}
        >
          <div className="w-72 max-w-[82vw] h-full">{renderSidebarContent(true)}</div>
        </div>
      )}
    </>
  );
};
