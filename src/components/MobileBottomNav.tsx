import React, { useState } from 'react';
import {
  BookOpen,
  CheckSquare,
  Fuel,
  Home,
  Plus,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type { AppView } from '../types/workspace';

interface MobileBottomNavProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onQuickTransaction: () => void;
  onQuickFuel: () => void;
  onQuickTask: () => void;
  onQuickNote: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeView,
  onSelectView,
  onQuickTransaction,
  onQuickFuel,
  onQuickTask,
  onQuickNote,
}) => {
  const [sheetOpen, setSheetOpen] = useState(false);

  const navTab = (id: AppView, label: string, Icon: React.ComponentType<{ className?: string }>) => {
    const active = activeView === id;
    return (
      <button
        type="button"
        onClick={() => {
          setSheetOpen(false);
          onSelectView(id);
        }}
        className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-1.5 rounded-xl transition-colors ${
          active
            ? 'accent-text'
            : 'text-slate-500 dark:text-slate-400 active:bg-slate-100 dark:active:bg-slate-800/60'
        }`}
        aria-current={active ? 'page' : undefined}
      >
        <Icon className="w-5 h-5" />
        <span className="text-[10px] font-medium leading-none">{label}</span>
      </button>
    );
  };

  return (
    <>
      {/* Quick Add Bottom Sheet */}
      {sheetOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[2px] flex items-end"
          onClick={() => setSheetOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Quick Add Menu"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-3xl border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 pb-24 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Quick Add
              </span>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label="Close quick add menu"
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setSheetOpen(false);
                  onQuickTransaction();
                }}
                className="flex items-center gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 active:scale-[0.98] text-left transition-all"
              >
                <span className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Transaction
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    Income / Expense
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSheetOpen(false);
                  onQuickFuel();
                }}
                className="flex items-center gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 active:scale-[0.98] text-left transition-all"
              >
                <span className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Fuel className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Petrol Entry
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    Log KM &amp; avg
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSheetOpen(false);
                  onQuickTask();
                }}
                className="flex items-center gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 active:scale-[0.98] text-left transition-all"
              >
                <span className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <CheckSquare className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    New Task
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    With reminder
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSheetOpen(false);
                  onQuickNote();
                }}
                className="flex items-center gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 active:scale-[0.98] text-left transition-all"
              >
                <span className="w-9 h-9 rounded-xl accent-soft-bg accent-text flex items-center justify-center shrink-0">
                  <BookOpen className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    New Note
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    Memory &amp; links
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fixed Bottom Navigation Bar (Mobile only) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="flex items-center justify-around gap-1">
          {navTab('overview', 'Home', Home)}
          {navTab('finance', 'Finance', Wallet)}

          <button
            type="button"
            onClick={() => setSheetOpen((open) => !open)}
            aria-label={sheetOpen ? 'Close quick add' : 'Quick add'}
            aria-expanded={sheetOpen}
            className="w-12 h-12 -mt-5 rounded-full accent-bg text-white shadow-lg shadow-indigo-500/30 flex items-center justify-center active:scale-95 transition-transform shrink-0"
          >
            <Plus className={`w-6 h-6 transition-transform duration-150 ${sheetOpen ? 'rotate-45' : ''}`} />
          </button>

          {navTab('markets', 'Markets', TrendingUp)}
          {navTab('tasks', 'Tasks', CheckSquare)}
        </div>
      </nav>
    </>
  );
};
