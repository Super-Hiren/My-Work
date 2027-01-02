import React, { useState } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  ExternalLink,
  Globe,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import type { MarketJournalItem, MarketJournalKind } from '../types/workspace';
import { RESEARCH_HUB_LINKS } from '../lib/marketTools';
import { formatCurrency } from '../lib/finance';

export interface MarketJournalInput {
  symbol: string;
  kind: MarketJournalKind;
  targetPrice: number | null;
  eventDate: string | null;
  note: string;
}

interface MarketJournalTabProps {
  items: MarketJournalItem[];
  currency: string;
  onAddItem: (input: MarketJournalInput) => void;
  onToggleItem: (id: string) => void;
  onDeleteItem: (id: string) => void;
}

const KIND_META: Record<MarketJournalKind, { label: string; badgeClass: string }> = {
  target: {
    label: 'Target',
    badgeClass: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  },
  support: {
    label: 'Support / SL',
    badgeClass: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
  },
  study: {
    label: 'Study Note',
    badgeClass: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300',
  },
  event: {
    label: 'Result / Event',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
  },
};

export const MarketJournalTab: React.FC<MarketJournalTabProps> = ({
  items,
  currency,
  onAddItem,
  onToggleItem,
  onDeleteItem,
}) => {
  const [symbol, setSymbol] = useState('');
  const [kind, setKind] = useState<MarketJournalKind>('target');
  const [targetPrice, setTargetPrice] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [note, setNote] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const sym = symbol.trim().toUpperCase();
    const cleanNote = note.trim();
    if (!sym || !cleanNote) return;
    onAddItem({
      symbol: sym,
      kind,
      targetPrice: targetPrice ? Number(targetPrice) : null,
      eventDate: eventDate || null,
      note: cleanNote,
    });
    setSymbol('');
    setTargetPrice('');
    setEventDate('');
    setNote('');
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <Target className="w-4 h-4 accent-text" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Price Targets, Results &amp; Study Journal
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Keep your target prices, support levels, quarterly result dates, and stock thesis in one place.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              required
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              placeholder="Symbol (e.g., CUPID)"
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm font-mono uppercase accent-ring"
            />
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as MarketJournalKind)}
              aria-label="Note type"
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
            >
              <option value="target">Target Price</option>
              <option value="support">Support / Stop Loss</option>
              <option value="event">Result / Event Date</option>
              <option value="study">Study Note</option>
            </select>
            <input
              type="number"
              step="0.01"
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
              placeholder={`Level (${currency})`}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm tabular-nums accent-ring"
            />
            <input
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              aria-label="Event date"
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              required
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Write your target reason, Q3 result note, or breakout plan..."
              className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-sm accent-ring"
            />
            <button
              type="submit"
              disabled={!symbol.trim() || !note.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-sm font-medium disabled:opacity-45 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Save</span>
            </button>
          </div>
        </form>

        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No stock targets or study notes saved yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((item) => {
              const meta = KIND_META[item.kind];
              return (
                <div key={item.id} className="py-3 flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleItem(item.id)}
                    className="flex items-start gap-3 flex-1 min-w-0 text-left"
                  >
                    <span
                      className={`mt-0.5 w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                        item.done
                          ? 'accent-bg border-transparent text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {item.done && <Check className="w-3 h-3" />}
                    </span>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">
                          {item.symbol}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                        {item.targetPrice != null && item.targetPrice > 0 && (
                          <span className="text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                            {formatCurrency(item.targetPrice, currency)}
                          </span>
                        )}
                        {item.eventDate && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                            <Calendar className="w-3 h-3" />
                            {item.eventDate}
                          </span>
                        )}
                      </div>
                      <p
                        className={`text-xs sm:text-sm ${
                          item.done
                            ? 'line-through text-slate-400'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {item.note}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteItem(item.id)}
                    aria-label={`Delete note ${item.symbol}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Research & Screener Links Hub */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 accent-text" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Stock Research &amp; Screener Hub
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {RESEARCH_HUB_LINKS.map((link) => (
            <a
              key={link.url}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 hover:border-slate-300 dark:hover:border-slate-700 transition-colors flex flex-col justify-between gap-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:accent-text">
                  <BookOpen className="w-3.5 h-3.5 accent-text" />
                  {link.label}
                </span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{link.description}</p>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
};
