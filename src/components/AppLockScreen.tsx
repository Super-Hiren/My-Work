import React, { useEffect, useRef, useState } from 'react';
import { Delete, Lock, LogOut } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { verifyAppLockPin, type AppLockConfig } from '../lib/appLock';

interface AppLockScreenProps {
  workspaceName?: string;
  config: AppLockConfig;
  cloudEmail?: string | null;
  onUnlock: () => void;
  onForgotPinSignOut?: () => void;
}

const KEYPAD_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export const AppLockScreen: React.FC<AppLockScreenProps> = ({
  workspaceName = 'MySpace OS',
  config,
  cloudEmail,
  onUnlock,
  onForgotPinSignOut,
}) => {
  const [pin, setPin] = useState('');
  const pinRef = useRef('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const attemptVerify = async (candidate: string) => {
    setChecking(true);
    setError(null);
    try {
      const ok = await verifyAppLockPin(candidate, config);
      if (ok) {
        pinRef.current = '';
        setPin('');
        onUnlock();
      } else {
        setError('Wrong PIN. Please try again.');
        pinRef.current = '';
        setPin('');
      }
    } finally {
      setChecking(false);
    }
  };

  const appendDigit = (digit: string) => {
    if (checking || pinRef.current.length >= 4) return;
    setError(null);
    const next = pinRef.current + digit;
    pinRef.current = next;
    setPin(next);
    if (next.length === 4) {
      void attemptVerify(next);
    }
  };

  const removeDigit = () => {
    if (checking || pinRef.current.length === 0) return;
    setError(null);
    const next = pinRef.current.slice(0, -1);
    pinRef.current = next;
    setPin(next);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        appendDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        removeDigit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center p-5 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="App Lock Screen"
    >
      <div className="w-full max-w-xs flex flex-col items-center gap-6">
        <div className="flex flex-col items-center text-center gap-2.5">
          <BrandLogo size={56} className="rounded-2xl shadow-lg shadow-indigo-500/20" />
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Lock className="w-3.5 h-3.5 accent-text" />
            <span>{workspaceName} Locked</span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Enter your 4-digit PIN to continue
          </p>
        </div>

        {/* 4 PIN Dots */}
        <div className="flex items-center gap-4 py-2" aria-label="PIN progress">
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < pin.length;
            return (
              <span
                key={idx}
                className={`w-4 h-4 rounded-full border-2 transition-all duration-150 ${
                  filled
                    ? 'accent-bg border-transparent scale-110 shadow-sm'
                    : 'border-slate-300 dark:border-slate-600 bg-transparent'
                }`}
              />
            );
          })}
        </div>

        {error && (
          <div
            role="alert"
            className="text-xs font-medium text-rose-600 dark:text-rose-400 -mt-2 text-center"
          >
            {error}
          </div>
        )}

        {/* Touch-friendly Numeric Keypad */}
        <div className="grid grid-cols-3 gap-3.5 w-full">
          {KEYPAD_DIGITS.map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => appendDigit(digit)}
              disabled={checking}
              className="h-16 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 text-2xl font-semibold text-slate-900 dark:text-slate-100 shadow-xs transition-all"
            >
              {digit}
            </button>
          ))}

          <div />

          <button
            type="button"
            onClick={() => appendDigit('0')}
            disabled={checking}
            className="h-16 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 text-2xl font-semibold text-slate-900 dark:text-slate-100 shadow-xs transition-all"
          >
            0
          </button>

          <button
            type="button"
            onClick={removeDigit}
            disabled={checking || pin.length === 0}
            aria-label="Backspace"
            className="h-16 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/60 hover:bg-slate-200/70 dark:hover:bg-slate-800 active:scale-95 flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-40 transition-all"
          >
            <Delete className="w-6 h-6" />
          </button>
        </div>

        {onForgotPinSignOut && (
          <button
            type="button"
            onClick={onForgotPinSignOut}
            className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>
              {cloudEmail ? 'Forgot PIN? Sign out to reset' : 'Forgot PIN? Reset App Lock'}
            </span>
          </button>
        )}
      </div>
    </div>
  );
};
