import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Clock,
  ExternalLink,
  Loader2,
  Newspaper,
  RefreshCw,
  Search,
  WifiOff,
  X,
} from 'lucide-react';
import {
  fetchMarketArticleInline,
  fetchMarketNewsFeed,
  filterMarketNews,
  formatRelativeNewsTime,
  isSafeHttpUrl,
  loadCachedMarketNews,
  saveCachedMarketNews,
  type MarketArticleContent,
  type MarketNewsArticle,
  type MarketNewsRegion,
} from '../lib/marketNews';
import { Modal } from './Modal';

interface MarketNewsPanelProps {
  isOnline: boolean;
  compact?: boolean;
  refreshSignal?: number;
  onViewAll?: () => void;
}

const REGION_PILLS: { id: MarketNewsRegion; label: string }[] = [
  { id: 'all', label: 'All News' },
  { id: 'india', label: 'India' },
  { id: 'global', label: 'Global' },
];

const REGION_BADGE: Record<'india' | 'global', string> = {
  india: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
  global: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300',
};

export const MarketNewsPanel: React.FC<MarketNewsPanelProps> = ({
  isOnline,
  compact = false,
  refreshSignal = 0,
  onViewAll,
}) => {
  const cachedInitial = useMemo(() => loadCachedMarketNews(), []);
  const [articles, setArticles] = useState<MarketNewsArticle[]>(cachedInitial?.items ?? []);
  const [activeSources, setActiveSources] = useState<string[]>(cachedInitial?.sources ?? []);
  const [fetchedAt, setFetchedAt] = useState<string | null>(cachedInitial?.fetchedAt ?? null);
  const [loading, setLoading] = useState<boolean>(!cachedInitial && isOnline);
  const [error, setError] = useState<string | null>(null);
  const [regionFilter, setRegionFilter] = useState<MarketNewsRegion>('all');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  // In-app Article Reader Modal state
  const [readingArticle, setReadingArticle] = useState<MarketNewsArticle | null>(null);
  const [readerContent, setReaderContent] = useState<MarketArticleContent | null>(null);
  const [readerLoading, setReaderLoading] = useState(false);
  const [readerError, setReaderError] = useState<string | null>(null);
  const readerAbortRef = useRef<AbortController | null>(null);

  const loadNews = useCallback(async () => {
    if (!isOnline) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchMarketNewsFeed('all');
      setArticles(data.items);
      setActiveSources(data.sources);
      setFetchedAt(data.fetchedAt);
      if (data.items.length > 0) {
        saveCachedMarketNews(data);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Live news feed is unavailable right now. Start via npm run dev or npm run preview.'
      );
    } finally {
      setLoading(false);
    }
  }, [isOnline]);

  useEffect(() => {
    void loadNews();
  }, [loadNews, refreshSignal]);

  // Cleanup any pending article fetch on unmount
  useEffect(() => {
    return () => {
      readerAbortRef.current?.abort();
    };
  }, []);

  const availableSources = useMemo(() => {
    const set = new Set<string>();
    articles.forEach((a) => {
      if (regionFilter === 'all' || a.region === regionFilter) {
        set.add(a.source);
      }
    });
    return Array.from(set).sort();
  }, [articles, regionFilter]);

  const filteredArticles = useMemo(() => {
    const byRegionAndSearch = filterMarketNews(articles, {
      region: regionFilter,
      search: searchQuery,
    });
    if (sourceFilter === 'all') return byRegionAndSearch;
    return byRegionAndSearch.filter((a) => a.source === sourceFilter);
  }, [articles, regionFilter, sourceFilter, searchQuery]);

  const visibleArticles = compact ? filteredArticles.slice(0, 6) : filteredArticles;

  const openArticleReader = async (article: MarketNewsArticle) => {
    readerAbortRef.current?.abort();
    setReadingArticle(article);
    setReaderContent(null);
    setReaderError(null);

    if (!isOnline || !article.canReadInline) {
      setReaderLoading(false);
      return;
    }

    const controller = new AbortController();
    readerAbortRef.current = controller;
    setReaderLoading(true);

    try {
      const content = await fetchMarketArticleInline(article.url, controller.signal);
      if (!controller.signal.aborted) {
        setReaderContent(content);
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setReaderError(
          err instanceof Error ? err.message : 'Unable to extract full article text inline.'
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setReaderLoading(false);
      }
    }
  };

  const closeArticleReader = () => {
    readerAbortRef.current?.abort();
    readerAbortRef.current = null;
    setReadingArticle(null);
    setReaderContent(null);
    setReaderError(null);
    setReaderLoading(false);
  };

  const readerImageUrl =
    (readerContent?.imageUrl && isSafeHttpUrl(readerContent.imageUrl) && readerContent.imageUrl) ||
    (readingArticle?.imageUrl && isSafeHttpUrl(readingArticle.imageUrl) && readingArticle.imageUrl) ||
    null;

  return (
    <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Newspaper className="w-4 h-4 accent-text shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Stock Market News
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Click any headline to read right here inside MySpace OS — no TradingView redirect.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {REGION_PILLS.map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => {
                  setRegionFilter(pill.id);
                  setSourceFilter('all');
                }}
                className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                  regionFilter === pill.id
                    ? 'accent-bg text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {pill.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => void loadNews()}
              disabled={loading || !isOnline}
              title="Refresh stock news"
              aria-label="Refresh stock news"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>

            {compact && onViewAll && (
              <button
                type="button"
                onClick={onViewAll}
                className="text-xs font-medium accent-text hover:underline ml-1"
              >
                Full view
              </button>
            )}
          </div>
        </div>

        {/* Search, Source Filter & Meta (stacked cleanly so Search box never squishes!) */}
        {!compact && (
          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search stocks, IPOs, Nifty, Fed, earnings..."
                  aria-label="Search stock market news"
                  className="w-full pl-10 pr-9 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 accent-ring"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear news search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                aria-label="Filter news by source"
                className="sm:w-52 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-xs sm:text-sm text-slate-700 dark:text-slate-200 accent-ring shrink-0"
              >
                <option value="all">All Sources ({availableSources.length})</option>
                {availableSources.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>

              {(searchQuery || sourceFilter !== 'all' || regionFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSourceFilter('all');
                    setRegionFilter('all');
                  }}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  Clear Filters
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                Showing <strong className="text-slate-700 dark:text-slate-200">{filteredArticles.length}</strong> of {articles.length} headlines
                {activeSources.length > 0 ? ` • Sources: ${activeSources.join(', ')}` : ''}
              </span>
              {fetchedAt && (
                <span className="inline-flex items-center gap-1 shrink-0">
                  <Clock className="w-3 h-3" />
                  Updated {formatRelativeNewsTime(fetchedAt)}
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Offline / Error Banners */}
      {!isOnline && (
        <div className="px-5 py-2.5 bg-amber-50/80 dark:bg-amber-500/10 border-b border-amber-200/70 dark:border-amber-500/20 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>
            {articles.length > 0
              ? 'Offline — showing last cached stock market headlines. Summaries still open inline.'
              : 'Offline — connect to the internet to load live stock market news.'}
          </span>
        </div>
      )}

      {error && (
        <div className="px-5 py-2.5 bg-rose-50/80 dark:bg-rose-500/10 border-b border-rose-200/70 dark:border-rose-500/20 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* News List / Grid */}
      <div className="p-5">
        {loading && visibleArticles.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400 text-xs sm:text-sm">
            <Loader2 className="w-5 h-5 animate-spin accent-text" />
            <span>Loading latest Indian &amp; Global stock market news...</span>
          </div>
        ) : visibleArticles.length === 0 ? (
          <div className="py-12 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {articles.length === 0
              ? 'No stock market news loaded yet. Click refresh once connected.'
              : 'No headlines match your filter or search.'}
          </div>
        ) : (
          <div className={`grid grid-cols-1 ${compact ? 'md:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-3'} gap-4`}>
            {visibleArticles.map((article) => {
              const showImg =
                article.imageUrl &&
                isSafeHttpUrl(article.imageUrl) &&
                !brokenImages[article.id];

              return (
                <button
                  key={article.id}
                  type="button"
                  onClick={() => void openArticleReader(article)}
                  data-testid="market-news-card"
                  className="group text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-white dark:hover:bg-slate-800/60 transition-all overflow-hidden flex flex-col"
                >
                  {showImg && (
                    <div className="h-36 w-full overflow-hidden bg-slate-200/60 dark:bg-slate-800 shrink-0">
                      <img
                        src={article.imageUrl!}
                        alt=""
                        loading="lazy"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [article.id]: true }))
                        }
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                      />
                    </div>
                  )}

                  <div className="p-4 flex flex-col flex-1 gap-2">
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`px-1.5 py-0.5 rounded font-semibold uppercase tracking-wide shrink-0 ${REGION_BADGE[article.region]}`}
                        >
                          {article.region}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 truncate font-medium">
                          {article.source}
                        </span>
                      </span>
                      <span className="text-slate-400 dark:text-slate-500 shrink-0">
                        {formatRelativeNewsTime(article.publishedAt)}
                      </span>
                    </div>

                    <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:accent-text line-clamp-2 leading-snug">
                      {article.title}
                    </h3>

                    {article.summary && (
                      <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 line-clamp-3 leading-relaxed">
                        {article.summary}
                      </p>
                    )}

                    <div className="mt-auto pt-2 flex items-center gap-1.5 text-[11px] font-medium accent-text">
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Read article here</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* In-App Article Reader Modal */}
      <Modal
        open={readingArticle !== null}
        onClose={closeArticleReader}
        title={readingArticle?.source ?? 'Market News'}
        description={
          readingArticle
            ? `${readingArticle.region === 'india' ? 'Indian Market' : 'Global Market'} • ${new Date(readingArticle.publishedAt).toLocaleString()}${readerContent?.readTimeMinutes ? ` • ${readerContent.readTimeMinutes} min read` : ''}`
            : undefined
        }
        maxWidthClass="max-w-2xl"
      >
        {readingArticle && (
          <article className="space-y-4">
            <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-100 leading-snug">
              {readerContent?.title || readingArticle.title}
            </h2>

            {readerContent?.author && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                By <span className="font-medium text-slate-700 dark:text-slate-200">{readerContent.author}</span>
              </p>
            )}

            {readerImageUrl && !brokenImages[`reader_${readingArticle.id}`] && (
              <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800">
                <img
                  src={readerImageUrl}
                  alt={readingArticle.title}
                  onError={() =>
                    setBrokenImages((prev) => ({
                      ...prev,
                      [`reader_${readingArticle.id}`]: true,
                    }))
                  }
                  className="w-full max-h-72 object-cover"
                />
              </div>
            )}

            {readingArticle.summary && (
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200 leading-relaxed border-l-2 border-indigo-500/60 pl-3.5 py-0.5">
                {readingArticle.summary}
              </p>
            )}

            {readerLoading && (
              <div className="py-6 flex items-center gap-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin accent-text" />
                <span>Loading full article right here...</span>
              </div>
            )}

            {!readerLoading && readerContent && readerContent.paragraphs.length > 0 && (
              <div className="space-y-3.5 text-sm text-slate-700 dark:text-slate-300 leading-7">
                {readerContent.paragraphs.map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </div>
            )}

            {!readerLoading &&
              (!readerContent || readerContent.paragraphs.length === 0) && (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-3.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {readerError
                    ? `Full article text could not be loaded inline (${readerError}). Showing headline & summary right here.`
                    : !isOnline
                      ? 'You are offline — showing the cached headline and summary right here.'
                      : 'The publisher only shared a summary for this story (or requires a subscription for full text).'}
                </div>
              )}

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <a
                href={readingArticle.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              >
                <span>Open original publisher page</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={closeArticleReader}
                className="px-4 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-medium"
              >
                Close
              </button>
            </div>
          </article>
        )}
      </Modal>
    </section>
  );
};
