import React, { useEffect, useMemo, useRef } from 'react';

interface TradingViewWidgetProps {
  scriptSrc: string;
  config: Record<string, unknown>;
  className?: string;
  height?: number | string;
  attributionLabel?: string;
  attributionUrl?: string;
  testId?: string;
}

/**
 * StrictMode-safe wrapper around TradingView's free external-embedding scripts.
 * Clears its container on every re-mount or config change so widgets never duplicate.
 */
export const TradingViewWidget: React.FC<TradingViewWidgetProps> = ({
  scriptSrc,
  config,
  className = '',
  height,
  attributionLabel,
  attributionUrl = 'https://www.tradingview.com/',
  testId,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const configJson = useMemo(() => JSON.stringify(config), [config]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.replaceChildren();

    const widgetSlot = document.createElement('div');
    widgetSlot.className = 'tradingview-widget-container__widget';
    widgetSlot.style.width = '100%';
    widgetSlot.style.height = '100%';

    const script = document.createElement('script');
    script.type = 'text/javascript';
    script.src = scriptSrc;
    script.async = true;
    script.textContent = configJson;

    container.appendChild(widgetSlot);
    container.appendChild(script);

    return () => {
      container.replaceChildren();
    };
  }, [scriptSrc, configJson]);

  return (
    <div
      className={`flex flex-col w-full ${className}`}
      style={height !== undefined ? { height: typeof height === 'number' ? `${height}px` : height } : undefined}
      data-testid={testId}
    >
      <div
        ref={containerRef}
        className="tradingview-widget-container flex-1 min-h-0 w-full"
      />
      {attributionLabel && (
        <div className="px-3 py-1 text-[10px] text-slate-400 dark:text-slate-500 text-right border-t border-slate-100 dark:border-slate-800/80 shrink-0">
          <a
            href={attributionUrl}
            target="_blank"
            rel="noopener nofollow noreferrer"
            className="hover:underline"
          >
            {attributionLabel}
          </a>{' '}
          by TradingView
        </div>
      )}
    </div>
  );
};
