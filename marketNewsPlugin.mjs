// Local-only Vite middleware plugin for fetching stock-market RSS feeds and
// extracting readable plain-text articles so news opens right inside MySpace OS.
// Uses only Node built-ins (no third-party proxies, zero API keys).

import https from 'node:https';

const RSS_FEEDS = [
  {
    id: 'et-stocks',
    source: 'Economic Times',
    region: 'india',
    url: 'https://economictimes.indiatimes.com/markets/stocks/rssfeeds/2146842.cms',
  },
  {
    id: 'livemint-markets',
    source: 'LiveMint Markets',
    region: 'india',
    url: 'https://www.livemint.com/rss/markets',
  },
  {
    id: 'et-markets',
    source: 'Economic Times Markets',
    region: 'india',
    url: 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms',
  },
  {
    id: 'moneycontrol-markets',
    source: 'Moneycontrol Markets',
    region: 'india',
    url: 'https://www.moneycontrol.com/rss/marketreports.xml',
  },
  {
    id: 'moneycontrol-top',
    source: 'Moneycontrol',
    region: 'india',
    url: 'https://www.moneycontrol.com/rss/MCtopnews.xml',
  },
  {
    id: 'business-standard',
    source: 'Business Standard',
    region: 'india',
    url: 'https://www.business-standard.com/rss/markets-106.rss',
  },
  {
    id: 'cnbc-investing',
    source: 'CNBC Investing',
    region: 'global',
    url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=15839069',
  },
  {
    id: 'yahoo-finance',
    source: 'Yahoo Finance',
    region: 'global',
    url: 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=%5EGSPC,%5EIXIC,AAPL,NVDA,MSFT,TSLA&region=US&lang=en-US',
  },
];

const ALLOWED_ARTICLE_HOSTS = new Set([
  'economictimes.indiatimes.com',
  'www.livemint.com',
  'www.moneycontrol.com',
  'www.business-standard.com',
  'www.cnbc.com',
  'finance.yahoo.com',
]);

const FEED_CACHE_TTL_MS = 3 * 60 * 1000;
const ARTICLE_CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_RESPONSE_BYTES = 1_500_000;
const REQUEST_TIMEOUT_MS = 8_000;
const FETCH_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

const feedCache = new Map();
const articleCache = new Map();

function decodeEntities(input) {
  return String(input || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#([0-9]+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#8217;|&rsquo;/g, '’')
    .replace(/&#8216;|&lsquo;/g, '‘')
    .replace(/&#8220;|&ldquo;/g, '“')
    .replace(/&#8221;|&rdquo;/g, '”')
    .replace(/&#8211;|&ndash;/g, '–')
    .replace(/&#8212;|&mdash;/g, '—');
}

function stripTags(html) {
  return decodeEntities(
    String(html || '')
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tagName) {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = block.match(re);
  return match ? match[1] : '';
}

function extractAttr(block, tagName, attrName) {
  const re = new RegExp(`<${tagName}[^>]*\\s${attrName}=["']([^"']+)["'][^>]*>`, 'i');
  const match = block.match(re);
  return match ? decodeEntities(match[1]) : null;
}

function isSafeHttpsUrl(raw) {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function isAllowedArticleUrl(raw) {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && ALLOWED_ARTICLE_HOSTS.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

async function readLimitedText(response) {
  const contentLength = Number(response.headers.get('content-length') || '0');
  if (contentLength > MAX_RESPONSE_BYTES) {
    throw new Error('Response exceeded size limit.');
  }
  const buffer = await response.arrayBuffer();
  if (buffer.byteLength > MAX_RESPONSE_BYTES) {
    throw new Error('Response exceeded size limit.');
  }
  return new TextDecoder('utf-8').decode(buffer);
}

function parseFeedXml(xml, feedMeta) {
  const items = [];
  const itemMatches = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];

  for (const block of itemMatches.slice(0, 25)) {
    const rawTitle = extractTag(block, 'title');
    const title = stripTags(rawTitle);
    const rawLink = stripTags(extractTag(block, 'link'));
    const rawDesc = extractTag(block, 'description');
    const summary = stripTags(rawDesc);
    const rawDate = stripTags(extractTag(block, 'pubDate'));

    const imageCandidate =
      extractAttr(block, 'media:content', 'url') ||
      extractAttr(block, 'media:thumbnail', 'url') ||
      extractAttr(block, 'enclosure', 'url') ||
      null;

    if (!title || !isSafeHttpsUrl(rawLink)) continue;

    const parsedTime = rawDate ? Date.parse(rawDate) : NaN;
    const publishedAt = Number.isNaN(parsedTime) ? new Date().toISOString() : new Date(parsedTime).toISOString();

    items.push({
      id: `${feedMeta.id}_${Buffer.from(rawLink).toString('base64url').slice(0, 28)}`,
      title,
      summary: summary.slice(0, 420),
      url: rawLink,
      source: feedMeta.source,
      region: feedMeta.region,
      publishedAt,
      imageUrl: isSafeHttpsUrl(imageCandidate) ? imageCandidate : null,
      canReadInline: isAllowedArticleUrl(rawLink),
    });
  }

  return items;
}

function extractParagraphsFromJsonLd(html) {
  const matches = html.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) || [];

  const visit = (node) => {
    if (!node || typeof node !== 'object') return null;
    if (Array.isArray(node)) {
      for (const entry of node) {
        const found = visit(entry);
        if (found) return found;
      }
      return null;
    }
    if (typeof node.articleBody === 'string' && node.articleBody.trim().length > 160) {
      return {
        body: node.articleBody.trim(),
        headline: typeof node.headline === 'string' ? node.headline.trim() : null,
        author:
          typeof node.author === 'string'
            ? node.author
            : Array.isArray(node.author)
              ? node.author.map((a) => (typeof a === 'string' ? a : a?.name)).filter(Boolean).join(', ')
              : node.author?.name || null,
        publishedAt: typeof node.datePublished === 'string' ? node.datePublished : null,
        imageUrl:
          typeof node.image === 'string'
            ? node.image
            : Array.isArray(node.image)
              ? typeof node.image[0] === 'string'
                ? node.image[0]
                : node.image[0]?.url || null
              : node.image?.url || null,
      };
    }
    if (node['@graph']) {
      return visit(node['@graph']);
    }
    return null;
  };

  for (const scriptTag of matches) {
    const inner = scriptTag.replace(/^<script[^>]*>/i, '').replace(/<\/script>$/i, '').trim();
    if (!inner) continue;
    try {
      const parsed = JSON.parse(inner);
      const result = visit(parsed);
      if (result) {
        const cleaned = decodeEntities(result.body)
          .replace(/\r/g, '')
          .split(/\n{2,}|\n(?=[A-Z0-9"“‘])/)
          .map((p) => p.replace(/\s+/g, ' ').trim())
          .filter((p) => p.length >= 40);

        if (cleaned.length === 0 && result.body.length > 120) {
          // Split long single-line body into readable chunks of ~2-3 sentences
          const sentences = decodeEntities(result.body).match(/[^.!?]+[.!?]+(?:\s|$)/g) || [];
          const grouped = [];
          for (let i = 0; i < sentences.length; i += 3) {
            const chunk = sentences.slice(i, i + 3).join(' ').trim();
            if (chunk.length >= 40) grouped.push(chunk);
          }
          if (grouped.length > 0) {
            return { ...result, paragraphs: grouped };
          }
        }
        return { ...result, paragraphs: cleaned };
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }

  return null;
}

const NOISE_PATTERNS =
  /cookie|subscribe|newsletter|sign up|all rights reserved|privacy policy|terms of service|download the|follow us|read more|disclaimer|advertisement|browser does not support|watch live|copyright/i;

function extractParagraphsFromHtml(html) {
  const articleMatch =
    html.match(/<article[\s>][\s\S]*?<\/article>/i) ||
    html.match(/<main[\s>][\s\S]*?<\/main>/i);
  const scope = articleMatch ? articleMatch[0] : html;
  const pMatches = scope.match(/<p(?:\s[^>]*)?>[\s\S]*?<\/p>/gi) || [];

  const seen = new Set();
  const paragraphs = [];
  for (const pTag of pMatches) {
    const text = stripTags(pTag);
    if (text.length < 55 || text.length > 1800) continue;
    if (NOISE_PATTERNS.test(text)) continue;
    if (seen.has(text)) continue;
    seen.add(text);
    paragraphs.push(text);
    if (paragraphs.length >= 30) break;
  }
  return paragraphs;
}

function extractMetaContent(html, attrName, attrValue) {
  const re1 = new RegExp(
    `<meta[^>]*${attrName}=["']${attrValue}["'][^>]*content=["']([^"']+)["'][^>]*>`,
    'i'
  );
  const re2 = new RegExp(
    `<meta[^>]*content=["']([^"']+)["'][^>]*${attrName}=["']${attrValue}["'][^>]*>`,
    'i'
  );
  const m = html.match(re1) || html.match(re2);
  return m ? decodeEntities(m[1]).trim() : null;
}

export async function fetchMarketNews(regionParam) {
  const region =
    regionParam === 'india' || regionParam === 'global' ? regionParam : 'all';
  const cacheKey = `news:${region}`;
  const cached = feedCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < FEED_CACHE_TTL_MS) {
    return cached.data;
  }

  const feedsToFetch =
    region === 'all' ? RSS_FEEDS : RSS_FEEDS.filter((f) => f.region === region);

  const settled = await Promise.allSettled(
    feedsToFetch.map(async (feed) => {
      const response = await fetch(feed.url, {
        headers: FETCH_HEADERS,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) {
        throw new Error(`${feed.source}: HTTP ${response.status}`);
      }
      const xml = await readLimitedText(response);
      return { source: feed.source, items: parseFeedXml(xml, feed) };
    })
  );

  const allItems = [];
  const activeSources = [];
  const seenUrls = new Set();
  const seenTitles = new Set();

  for (const res of settled) {
    if (res.status !== 'fulfilled') continue;
    if (res.value.items.length > 0) {
      activeSources.push(res.value.source);
    }
    for (const item of res.value.items) {
      const titleKey = item.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 72);
      if (seenUrls.has(item.url) || (titleKey && seenTitles.has(titleKey))) continue;
      seenUrls.add(item.url);
      if (titleKey) seenTitles.add(titleKey);
      allItems.push(item);
    }
  }

  allItems.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  // Balance India + Global feeds so high-volume US feeds never push Indian stock news off screen
  // Pattern: 2 latest Indian headlines -> 1 latest Global headline
  let finalItems = allItems.slice(0, 46);
  if (region === 'all') {
    const indiaItems = allItems.filter((i) => i.region === 'india').slice(0, 30);
    const globalItems = allItems.filter((i) => i.region === 'global').slice(0, 16);
    const interleaved = [];
    let idxIn = 0;
    let idxGl = 0;
    while (idxIn < indiaItems.length || idxGl < globalItems.length) {
      if (idxIn < indiaItems.length) interleaved.push(indiaItems[idxIn++]);
      if (idxIn < indiaItems.length) interleaved.push(indiaItems[idxIn++]);
      if (idxGl < globalItems.length) interleaved.push(globalItems[idxGl++]);
    }
    finalItems = interleaved;
  }

  const data = {
    items: finalItems,
    sources: activeSources,
    fetchedAt: new Date().toISOString(),
  };

  if (data.items.length > 0) {
    feedCache.set(cacheKey, { ts: Date.now(), data });
  }
  return data;
}

function fetchHttpsText(rawUrl, redirectsLeft = 3) {
  return new Promise((resolve, reject) => {
    if (!isAllowedArticleUrl(rawUrl)) {
      reject(new Error('Unsupported article domain.'));
      return;
    }

    const req = https.get(
      rawUrl,
      {
        headers: FETCH_HEADERS,
        timeout: REQUEST_TIMEOUT_MS,
        maxHeaderSize: 65536,
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          if (redirectsLeft <= 0) {
            reject(new Error('Too many redirects.'));
            return;
          }
          const nextUrl = new URL(res.headers.location, rawUrl).toString();
          if (!isAllowedArticleUrl(nextUrl)) {
            reject(new Error('Article redirected to an unsupported domain.'));
            return;
          }
          resolve(fetchHttpsText(nextUrl, redirectsLeft - 1));
          return;
        }

        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`Publisher returned HTTP ${status}.`));
          return;
        }

        const chunks = [];
        let totalBytes = 0;
        res.on('data', (chunk) => {
          totalBytes += chunk.length;
          if (totalBytes > MAX_RESPONSE_BYTES) {
            req.destroy(new Error('Response exceeded size limit.'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => {
          resolve(Buffer.concat(chunks).toString('utf-8'));
        });
        res.on('error', reject);
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Article request timed out.'));
    });
    req.on('error', reject);
  });
}

export async function fetchArticleContent(rawUrl) {
  if (!isAllowedArticleUrl(rawUrl)) {
    throw new Error('This news source cannot be loaded inline.');
  }

  const cached = articleCache.get(rawUrl);
  if (cached && Date.now() - cached.ts < ARTICLE_CACHE_TTL_MS) {
    return cached.data;
  }

  const html = await fetchHttpsText(rawUrl);
  const jsonLd = extractParagraphsFromJsonLd(html);
  const paragraphs =
    jsonLd && jsonLd.paragraphs.length >= 2
      ? jsonLd.paragraphs
      : extractParagraphsFromHtml(html);

  const ogImage = extractMetaContent(html, 'property', 'og:image');
  const ogDesc = extractMetaContent(html, 'property', 'og:description');
  const ogTitle = extractMetaContent(html, 'property', 'og:title');
  const imageUrl = isSafeHttpsUrl(jsonLd?.imageUrl || ogImage)
    ? jsonLd?.imageUrl || ogImage
    : null;

  const wordCount = paragraphs.join(' ').split(/\s+/).filter(Boolean).length;
  const readTimeMinutes = wordCount > 0 ? Math.max(1, Math.round(wordCount / 200)) : 1;

  const data = {
    title: jsonLd?.headline || ogTitle || null,
    summary: ogDesc ? stripTags(ogDesc) : null,
    author: jsonLd?.author || null,
    publishedAt: jsonLd?.publishedAt || null,
    imageUrl,
    paragraphs,
    readTimeMinutes,
    sourceUrl: rawUrl,
  };

  articleCache.set(rawUrl, { ts: Date.now(), data });
  return data;
}

const searchCache = new Map();
const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;

const INDIAN_STOCK_ALIASES = {
  zomato: 'eternal',
  tatamotors: 'tata motors',
  'tata motors': 'tmpv',
  sbi: 'sbin',
  hul: 'hindunilvr',
  lt: 'larsen',
};

function fetchHttpsJson(endpoint, extraHeaders = {}, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      endpoint,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          Accept: 'application/json',
          ...extraHeaders,
        },
        timeout: timeoutMs,
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`Search endpoint returned HTTP ${status}.`));
          return;
        }
        const chunks = [];
        let total = 0;
        res.on('data', (chunk) => {
          total += chunk.length;
          if (total > 1024 * 1024) {
            req.destroy(new Error('Search response too large.'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8')));
          } catch (err) {
            reject(err);
          }
        });
        res.on('error', reject);
      }
    );
    req.on('timeout', () => req.destroy(new Error('Stock search timed out.')));
    req.on('error', reject);
  });
}

function mapTradingViewSymbol(entry) {
  if (!entry || typeof entry.symbol !== 'string' || typeof entry.exchange !== 'string') return null;
  const rawType = String(entry.type || '').toLowerCase();
  if (['futures', 'bond', 'spread', 'option', 'warrant', 'structured'].includes(rawType)) {
    return null;
  }

  const exchange = entry.exchange.trim().toUpperCase();
  const ticker = entry.symbol.trim().toUpperCase();
  if (!exchange || !ticker || !/^[A-Z0-9._!-]+$/.test(ticker)) return null;

  const label = stripTags(String(entry.description || ticker)).trim() || ticker;
  const tvSymbol = `${exchange}:${ticker}`;

  if (exchange === 'BSE') {
    return { symbol: tvSymbol, label, region: 'india', exchange: 'BSE', priority: 1 };
  }
  if (exchange === 'NSE') {
    return { symbol: tvSymbol, label, region: 'india', exchange: 'NSE', priority: 2 };
  }
  if (['NASDAQ', 'NYSE', 'AMEX'].includes(exchange)) {
    return { symbol: tvSymbol, label, region: 'global', exchange, priority: 3 };
  }
  if (rawType === 'crypto' || ['BINANCE', 'COINBASE', 'BITSTAMP', 'CRYPTO'].includes(exchange)) {
    return { symbol: tvSymbol, label, region: 'crypto', exchange, priority: 4 };
  }
  if (rawType === 'commodity' || ['OANDA', 'TVC', 'FX_IDC', 'COMEX', 'NYMEX'].includes(exchange)) {
    return { symbol: tvSymbol, label, region: 'commodities', exchange, priority: 4 };
  }
  return null;
}

async function queryTradingViewSymbols(query) {
  const tvHeaders = {
    Origin: 'https://www.tradingview.com',
    Referer: 'https://www.tradingview.com/',
  };
  const alias = INDIAN_STOCK_ALIASES[query.toLowerCase()];
  const textQueries = alias && alias !== query.toLowerCase() ? [query, alias] : [query];

  const urls = [];
  for (const q of textQueries) {
    urls.push(
      `https://symbol-search.tradingview.com/symbol_search/v3/?text=${encodeURIComponent(q)}&hl=0&exchange=BSE&lang=en&domain=production&sort_by_country=IN`,
      `https://symbol-search.tradingview.com/symbol_search/v3/?text=${encodeURIComponent(q)}&hl=0&exchange=NSE&lang=en&domain=production&sort_by_country=IN`,
      `https://symbol-search.tradingview.com/symbol_search/v3/?text=${encodeURIComponent(q)}&hl=0&exchange=&lang=en&domain=production&sort_by_country=IN`
    );
  }

  const settled = await Promise.allSettled(urls.map((u) => fetchHttpsJson(u, tvHeaders, 7000)));
  const bySymbol = new Map();
  let anySuccess = false;

  for (const res of settled) {
    if (res.status !== 'fulfilled') continue;
    anySuccess = true;
    const list = Array.isArray(res.value?.symbols) ? res.value.symbols : [];
    for (const entry of list) {
      const mapped = mapTradingViewSymbol(entry);
      if (!mapped) continue;
      if (!bySymbol.has(mapped.symbol)) {
        bySymbol.set(mapped.symbol, mapped);
      }
    }
  }

  if (!anySuccess) {
    throw new Error('TradingView symbol search unavailable.');
  }

  return Array.from(bySymbol.values());
}

function mapYahooQuoteToSymbol(quote) {
  if (!quote || typeof quote.symbol !== 'string') return null;
  const rawSym = quote.symbol.trim().toUpperCase();
  const exchange = String(quote.exchange || '').toUpperCase();
  const quoteType = String(quote.quoteType || '').toUpperCase();
  if (quoteType && !['EQUITY', 'ETF', 'INDEX', 'MUTUALFUND'].includes(quoteType)) {
    return null;
  }

  const label = String(quote.shortname || quote.longname || rawSym).trim();

  // Keep BOTH BSE and NSE Indian stocks cleanly
  if (rawSym.endsWith('.BO') || exchange === 'BSE') {
    const ticker = rawSym.replace(/\.BO$/, '');
    if (!ticker || !/^[A-Z0-9._-]+$/.test(ticker)) return null;
    return {
      symbol: `BSE:${ticker}`,
      label,
      region: 'india',
      exchange: 'BSE',
      priority: 1,
    };
  }
  if (rawSym.endsWith('.NS') || exchange === 'NSI') {
    if (rawSym === '^NSEI') return { symbol: 'NSE:NIFTY', label: 'NIFTY 50', region: 'india', exchange: 'NSE', priority: 2 };
    if (rawSym === '^NSEBANK') return { symbol: 'NSE:BANKNIFTY', label: 'NIFTY BANK', region: 'india', exchange: 'NSE', priority: 2 };
    if (rawSym === '^CNXIT') return { symbol: 'NSE:CNXIT', label: 'NIFTY IT', region: 'india', exchange: 'NSE', priority: 2 };
    if (rawSym === '^CRSLDX') return { symbol: 'NSE:CNX500', label: 'NIFTY 500', region: 'india', exchange: 'NSE', priority: 2 };
    const ticker = rawSym.replace(/\.NS$/, '');
    if (!ticker || !/^[A-Z0-9._-]+$/.test(ticker)) return null;
    return {
      symbol: `NSE:${ticker}`,
      label,
      region: 'india',
      exchange: 'NSE',
      priority: 2,
    };
  }

  // Major US stocks
  if (['NMS', 'NGM', 'NCM', 'NAS'].includes(exchange)) {
    if (!/^[A-Z0-9.-]+$/.test(rawSym)) return null;
    return {
      symbol: `NASDAQ:${rawSym}`,
      label,
      region: 'global',
      exchange: 'NASDAQ',
      priority: 3,
    };
  }
  if (exchange === 'NYQ') {
    if (!/^[A-Z0-9.-]+$/.test(rawSym)) return null;
    return {
      symbol: `NYSE:${rawSym.replace(/-/g, '.')}`,
      label,
      region: 'global',
      exchange: 'NYSE',
      priority: 3,
    };
  }

  return null;
}

async function queryYahooSymbolsFallback(query) {
  const alias = INDIAN_STOCK_ALIASES[query.toLowerCase()];
  const q = alias || query;
  const endpoint = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=30&newsCount=0&enableFuzzyQuery=true`;
  const parsed = await fetchHttpsJson(endpoint, {}, 8000);
  const quotes = Array.isArray(parsed?.quotes) ? parsed.quotes : [];
  const bySymbol = new Map();

  for (const quote of quotes) {
    const mapped = mapYahooQuoteToSymbol(quote);
    if (!mapped) continue;
    if (!bySymbol.has(mapped.symbol)) {
      bySymbol.set(mapped.symbol, mapped);
    }
  }
  return Array.from(bySymbol.values());
}

export async function searchMarketSymbols(rawQuery) {
  const query = String(rawQuery || '').trim();
  if (query.length < 2) {
    return { query, items: [] };
  }
  const cacheKey = query.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < SEARCH_CACHE_TTL_MS) {
    return cached.data;
  }

  let results = [];
  try {
    results = await queryTradingViewSymbols(query);
  } catch {
    results = await queryYahooSymbolsFallback(query);
  }

  // If TradingView returned 0 matches (rare edge case), try Yahoo fallback
  if (results.length === 0) {
    try {
      results = await queryYahooSymbolsFallback(query);
    } catch {
      results = [];
    }
  }

  // Preserve TradingView relevance order with balanced buckets so BSE, NSE, and Global all appear
  const bseItems = [];
  const nseItems = [];
  const otherItems = [];

  for (const item of results) {
    if (item.exchange === 'BSE') bseItems.push(item);
    else if (item.exchange === 'NSE') nseItems.push(item);
    else otherItems.push(item);
  }

  // Exact-match boost for query ticker (e.g. 'cupid' -> BSE:CUPID, NSE:CUPID before CUPIDALBV)
  const qUpper = query.toUpperCase();
  const boostExact = (arr) =>
    arr.sort((a, b) => {
      const aTicker = a.symbol.split(':')[1] || '';
      const bTicker = b.symbol.split(':')[1] || '';
      const aExact = aTicker === qUpper ? 0 : aTicker.startsWith(qUpper) ? 1 : 2;
      const bExact = bTicker === qUpper ? 0 : bTicker.startsWith(qUpper) ? 1 : 2;
      return aExact - bExact;
    });

  boostExact(bseItems);
  boostExact(nseItems);
  boostExact(otherItems);

  const picked = [];
  const seenPicked = new Set();
  const pushItem = (item) => {
    if (!item || seenPicked.has(item.symbol)) return;
    seenPicked.add(item.symbol);
    picked.push(item);
  };

  // Interleave top BSE + NSE pairs first, then Global/Crypto/Commodities
  const pairLimit = 12;
  for (let i = 0; i < pairLimit; i += 1) {
    if (bseItems[i]) pushItem(bseItems[i]);
    if (nseItems[i]) pushItem(nseItems[i]);
  }
  for (const item of otherItems.slice(0, 8)) {
    pushItem(item);
  }

  // Fill remaining slots up to 30 if any bucket was small
  for (const item of results) {
    if (picked.length >= 30) break;
    pushItem(item);
  }

  const items = picked
    .slice(0, 30)
    .map(({ symbol, label, region, exchange }) => ({ symbol, label, region, exchange }));

  const data = { query, items };
  if (items.length > 0) {
    searchCache.set(cacheKey, { ts: Date.now(), data });
  }
  return data;
}

const quoteCache = new Map();
const QUOTE_CACHE_TTL_MS = 60 * 1000;

const SPECIAL_TV_TO_YAHOO = {
  'BSE:SENSEX': '^BSESN',
  'BSE:BSE100': '^BSE100',
  'BSE:BSE200': '^BSE200',
  'BSE:BSE500': '^BSE500',
  'BSE:BANK': '^BSEBANK',
  'BSE:IT': '^BSEIT',
  'BSE:AUTO': '^BSEAUTO',
  'BSE:HC': '^BSEHC',
  'BSE:FMCG': '^BSEFMCG',
  'BSE:METAL': '^BSEMETAL',
  'BSE:MIDCAP': '^BSEMIDCAP',
  'BSE:SMLCAP': '^BSESMLCAP',
  'BSE:POWER': '^BSEPOWER',
  'BSE:REALTY': '^BSEREALTY',
  'BSE:OILGAS': '^BSEOILGAS',
  'NSE:NIFTY': '^NSEI',
  'NSE:BANKNIFTY': '^NSEBANK',
  'NSE:CNXIT': '^CNXIT',
  'NSE:CNX500': '^CRSLDX',
  'FOREXCOM:SPXUSD': '^GSPC',
  'FOREXCOM:NSXUSD': '^NDX',
  'FOREXCOM:DJI': '^DJI',
  'FOREXCOM:UKXGBP': '^FTSE',
  'FOREXCOM:GRXEUR': '^GDAXI',
  'TVC:NI225': '^N225',
  'TVC:HSI': '^HSI',
  'TVC:CAC40': '^FCHI',
  'TVC:SHCOMP': '000001.SS',
  'TVC:KOSPI': '^KS11',
  'TVC:RUT': '^RUT',
  'TVC:VIX': '^VIX',
  'OANDA:XAUUSD': 'GC=F',
  'TVC:SILVER': 'SI=F',
  'TVC:USOIL': 'CL=F',
  'TVC:UKOIL': 'BZ=F',
  'TVC:NGAS': 'NG=F',
  'COMEX:HG1!': 'HG=F',
  'FX_IDC:USDINR': 'INR=X',
  'TVC:DXY': 'DX-Y.NYB',
  'FX:EURUSD': 'EURUSD=X',
  'FX:GBPUSD': 'GBPUSD=X',
  'FX:USDJPY': 'JPY=X',
  'TVC:US10Y': '^TNX',
};

function getYahooQuoteCandidates(tvSymbol) {
  const normalized = String(tvSymbol || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!normalized || !/^[A-Z0-9._!-]+(?::[A-Z0-9._!-]+)?$/.test(normalized)) {
    return [];
  }
  if (SPECIAL_TV_TO_YAHOO[normalized]) {
    return [SPECIAL_TV_TO_YAHOO[normalized]];
  }
  const [exchange, rawTicker] = normalized.includes(':')
    ? normalized.split(':')
    : ['', normalized];
  if (!rawTicker) return [];

  if (exchange === 'BSE') {
    return [`${rawTicker}.BO`, `${rawTicker}.NS`];
  }
  if (exchange === 'NSE') {
    return [`${rawTicker}.NS`, `${rawTicker}.BO`];
  }
  if (['NASDAQ', 'NYSE', 'AMEX'].includes(exchange)) {
    return [rawTicker.replace(/\./g, '-')];
  }
  if (['BINANCE', 'COINBASE', 'BITSTAMP', 'CRYPTO'].includes(exchange)) {
    const base = rawTicker.replace(/(USDT|USDC|USD)$/, '');
    return base ? [`${base}-USD`] : [];
  }
  return [rawTicker];
}

function toFiniteOrNull(val) {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

export async function fetchStockQuote(rawSymbol) {
  const symbol = String(rawSymbol || '').trim().toUpperCase().replace(/\s+/g, '');
  const candidates = getYahooQuoteCandidates(symbol);
  if (candidates.length === 0) {
    throw new Error('Invalid stock symbol.');
  }

  const cached = quoteCache.get(symbol);
  if (cached && Date.now() - cached.ts < QUOTE_CACHE_TTL_MS) {
    return cached.data;
  }

  let lastError = null;
  for (const yahooSymbol of candidates) {
    try {
      const endpoint = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=1d&range=1d`;
      const json = await fetchHttpsJson(endpoint, {}, 8000);
      const result = json?.chart?.result?.[0];
      const meta = result?.meta;
      if (!meta || typeof meta.regularMarketPrice !== 'number') {
        lastError = new Error(`No quote data returned for ${yahooSymbol}.`);
        continue;
      }

      const openSeries = result?.indicators?.quote?.[0]?.open;
      const latestOpen = Array.isArray(openSeries)
        ? openSeries.find((v) => typeof v === 'number' && Number.isFinite(v)) ?? null
        : null;

      const price = meta.regularMarketPrice;
      const previousClose =
        toFiniteOrNull(meta.chartPreviousClose) ?? toFiniteOrNull(meta.previousClose);
      const change = previousClose !== null ? Number((price - previousClose).toFixed(2)) : null;
      const changePercent =
        previousClose !== null && previousClose > 0
          ? Number((((price - previousClose) / previousClose) * 100).toFixed(2))
          : null;

      const data = {
        symbol,
        yahooSymbol,
        price,
        previousClose,
        open: latestOpen,
        change,
        changePercent,
        dayHigh: toFiniteOrNull(meta.regularMarketDayHigh),
        dayLow: toFiniteOrNull(meta.regularMarketDayLow),
        week52High: toFiniteOrNull(meta.fiftyTwoWeekHigh),
        week52Low: toFiniteOrNull(meta.fiftyTwoWeekLow),
        volume: toFiniteOrNull(meta.regularMarketVolume),
        currency: typeof meta.currency === 'string' ? meta.currency : 'INR',
        exchange: typeof meta.exchangeName === 'string' ? meta.exchangeName : '',
        marketTime:
          typeof meta.regularMarketTime === 'number'
            ? new Date(meta.regularMarketTime * 1000).toISOString()
            : null,
      };
      quoteCache.set(symbol, { ts: Date.now(), data });
      return data;
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Unable to load stock quote.');
}

const scannerCache = new Map();
const SCANNER_CACHE_TTL_MS = 2 * 60 * 1000;

function postHttpsJson(endpoint, bodyObj, extraHeaders = {}, timeoutMs = 9000) {
  const payload = JSON.stringify(bodyObj);
  return new Promise((resolve, reject) => {
    const u = new URL(endpoint);
    const req = https.request(
      {
        hostname: u.hostname,
        path: `${u.pathname}${u.search}`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          Accept: 'application/json',
          ...extraHeaders,
        },
        timeout: timeoutMs,
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`Scanner returned HTTP ${status}.`));
          return;
        }
        const chunks = [];
        let total = 0;
        res.on('data', (chunk) => {
          total += chunk.length;
          if (total > 2 * 1024 * 1024) {
            req.destroy(new Error('Scanner response too large.'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8')));
          } catch (err) {
            reject(err);
          }
        });
        res.on('error', reject);
      }
    );
    req.on('timeout', () => req.destroy(new Error('Scanner request timed out.')));
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

const GROWW_SECTORS = [
  { id: 'Finance', label: 'Banking & Finance', icon: 'bank' },
  { id: 'Technology Services', label: 'IT & Software', icon: 'cpu' },
  { id: 'Producer Manufacturing', label: 'Auto & Manufacturing', icon: 'factory' },
  { id: 'Health Technology', label: 'Pharma & Healthcare', icon: 'heart' },
  { id: 'Consumer Non-Durables', label: 'FMCG & Consumer', icon: 'cart' },
  { id: 'Energy Minerals', label: 'Energy & Oil', icon: 'flame' },
  { id: 'Utilities', label: 'Power & Utilities', icon: 'zap' },
  { id: 'Non-Energy Minerals', label: 'Metals & Mining', icon: 'layers' },
  { id: 'Process Industries', label: 'Chemicals & Process', icon: 'flask' },
  { id: 'Consumer Durables', label: 'Electronics & Durables', icon: 'tv' },
  { id: 'Retail Trade', label: 'Retail & E-Commerce', icon: 'bag' },
  { id: 'Communications', label: 'Telecom & Media', icon: 'radio' },
];

export async function fetchMarketScanner(rawCategory, rawExchange, rawSector = '', forceRefresh = false) {
  const allowedCategories = ['52w_high', '52w_low', 'gainers', 'losers', 'volume', 'sectors', 'sector'];
  const category = allowedCategories.includes(rawCategory) ? rawCategory : '52w_high';
  const exchange = String(rawExchange || '').toUpperCase() === 'BSE' ? 'BSE' : 'NSE';
  const sectorMeta = GROWW_SECTORS.find((s) => s.id === rawSector) || null;
  const sectorKey = category === 'sector' && sectorMeta ? sectorMeta.id : '';

  const cacheKey = `${category}:${exchange}:${sectorKey}`;
  const cached = scannerCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.ts < SCANNER_CACHE_TTL_MS) {
    return cached.data;
  }

  const baseFilter = [
    { left: 'type', operation: 'in_range', right: ['stock', 'dr'] },
    { left: 'exchange', operation: 'equal', right: exchange },
    { left: 'close', operation: 'greater', right: 10 },
    { left: 'volume', operation: 'greater', right: 50000 },
  ];

  // Groww-style Sector Overview cards (all 12 sectors with live avg %, gainers/losers & top stock)
  if (category === 'sectors') {
    const body = {
      filter: baseFilter,
      options: { lang: 'en' },
      markets: ['india'],
      symbols: { query: { types: [] }, tickers: [] },
      columns: ['name', 'description', 'sector', 'change', 'market_cap_basic'],
      sort: { sortBy: 'market_cap_basic', sortOrder: 'desc' },
      range: [0, 600],
    };

    const json = await postHttpsJson(
      'https://scanner.tradingview.com/india/scan',
      body,
      { Origin: 'https://www.tradingview.com', Referer: 'https://www.tradingview.com/' },
      9000
    );

    const rows = Array.isArray(json?.data) ? json.data : [];
    const buckets = new Map();
    for (const s of GROWW_SECTORS) {
      buckets.set(s.id, {
        id: s.id,
        label: s.label,
        icon: s.icon,
        count: 0,
        sumChange: 0,
        gainers: 0,
        losers: 0,
        topStock: null,
      });
    }

    for (const row of rows) {
      const d = Array.isArray(row?.d) ? row.d : [];
      const bucket = buckets.get(String(d[2] || ''));
      if (!bucket) continue;
      const chg = toFiniteOrNull(d[3]) ?? 0;
      bucket.count += 1;
      bucket.sumChange += chg;
      if (chg > 0) bucket.gainers += 1;
      else if (chg < 0) bucket.losers += 1;
      if (!bucket.topStock && d[0]) {
        bucket.topStock = String(d[0]);
      }
    }

    const sectors = Array.from(buckets.values())
      .filter((b) => b.count > 0)
      .map((b) => ({
        id: b.id,
        label: b.label,
        icon: b.icon,
        count: b.count,
        avgChangePercent: Number((b.sumChange / b.count).toFixed(2)),
        gainers: b.gainers,
        losers: b.losers,
        topStock: b.topStock,
      }))
      .sort((a, b) => b.avgChangePercent - a.avgChangePercent);

    const data = {
      category: 'sectors',
      exchange,
      totalCount: sectors.reduce((sum, s) => sum + s.count, 0),
      sectors,
      items: [],
      fetchedAt: new Date().toISOString(),
    };
    scannerCache.set(cacheKey, { ts: Date.now(), data });
    return data;
  }

  let extraFilter = [];
  let sort = { sortBy: 'volume', sortOrder: 'desc' };

  if (category === '52w_high') {
    extraFilter = [{ left: 'high', operation: 'egreater', right: 'price_52_week_high' }];
    sort = { sortBy: 'volume', sortOrder: 'desc' };
  } else if (category === '52w_low') {
    extraFilter = [{ left: 'low', operation: 'eless', right: 'price_52_week_low' }];
    sort = { sortBy: 'volume', sortOrder: 'desc' };
  } else if (category === 'gainers') {
    sort = { sortBy: 'change', sortOrder: 'desc' };
  } else if (category === 'losers') {
    sort = { sortBy: 'change', sortOrder: 'asc' };
  } else if (category === 'volume') {
    sort = { sortBy: 'volume', sortOrder: 'desc' };
  } else if (category === 'sector' && sectorKey) {
    extraFilter = [{ left: 'sector', operation: 'equal', right: sectorKey }];
    sort = { sortBy: 'market_cap_basic', sortOrder: 'desc' };
  }

  const body = {
    filter: [...baseFilter, ...extraFilter],
    options: { lang: 'en' },
    markets: ['india'],
    symbols: { query: { types: [] }, tickers: [] },
    columns: [
      'name',
      'description',
      'exchange',
      'close',
      'change',
      'change_abs',
      'volume',
      'price_52_week_high',
      'price_52_week_low',
      'market_cap_basic',
    ],
    sort,
    range: [0, 30],
  };

  const json = await postHttpsJson(
    'https://scanner.tradingview.com/india/scan',
    body,
    { Origin: 'https://www.tradingview.com', Referer: 'https://www.tradingview.com/' },
    9000
  );

  const rows = Array.isArray(json?.data) ? json.data : [];
  const items = rows
    .map((row) => {
      const d = Array.isArray(row?.d) ? row.d : [];
      const ticker = String(d[0] || '').trim().toUpperCase();
      const exch = String(d[2] || exchange).trim().toUpperCase();
      if (!ticker || typeof d[3] !== 'number') return null;
      return {
        symbol: `${exch}:${ticker}`,
        ticker,
        name: String(d[1] || ticker).trim(),
        exchange: exch,
        price: d[3],
        changePercent: toFiniteOrNull(d[4]),
        change: toFiniteOrNull(d[5]),
        volume: toFiniteOrNull(d[6]),
        week52High: toFiniteOrNull(d[7]),
        week52Low: toFiniteOrNull(d[8]),
        marketCap: toFiniteOrNull(d[9]),
      };
    })
    .filter(Boolean);

  const data = {
    category,
    exchange,
    totalCount: typeof json?.totalCount === 'number' ? json.totalCount : items.length,
    items,
    fetchedAt: new Date().toISOString(),
  };

  scannerCache.set(cacheKey, { ts: Date.now(), data });
  return data;
}

const calendarCache = new Map();
const CALENDAR_CACHE_TTL_MS = 5 * 60 * 1000;

export async function fetchEconomicCalendar(rawCountries = 'US,IN', forceRefresh = false) {
  const countryNorm = String(rawCountries || 'US,IN').toUpperCase();
  const countries =
    countryNorm === 'US' ? 'US' : countryNorm === 'IN' ? 'IN' : 'US,IN';

  const cacheKey = `cal:${countries}`;
  const cached = calendarCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.ts < CALENDAR_CACHE_TTL_MS) {
    return cached.data;
  }

  const now = Date.now();
  const from = new Date(now - 12 * 60 * 60 * 1000).toISOString();
  const to = new Date(now + 21 * 24 * 60 * 60 * 1000).toISOString();
  const endpoint = `https://economic-calendar.tradingview.com/events?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&countries=${encodeURIComponent(countries)}`;

  const json = await fetchHttpsJson(
    endpoint,
    { Origin: 'https://www.tradingview.com', Referer: 'https://www.tradingview.com/' },
    9000
  );

  const rawList = Array.isArray(json?.result) ? json.result : [];
  const events = rawList
    .filter((ev) => ev && typeof ev.title === 'string' && typeof ev.date === 'string')
    .map((ev) => ({
      id: String(ev.id || `${ev.country}_${ev.date}_${ev.title}`),
      title: String(ev.title).trim(),
      country: String(ev.country || '').toUpperCase(),
      category: String(ev.category || '').trim(),
      date: ev.date, // ISO UTC timestamp (rendered in IST on client)
      importance: typeof ev.importance === 'number' ? ev.importance : 0, // 1 = High, 0 = Medium, -1 = Low
      actual: ev.actual !== null && ev.actual !== undefined ? String(ev.actual) : null,
      forecast: ev.forecast !== null && ev.forecast !== undefined ? String(ev.forecast) : null,
      previous: ev.previous !== null && ev.previous !== undefined ? String(ev.previous) : null,
      unit: typeof ev.unit === 'string' ? ev.unit : '',
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const data = {
    countries,
    events,
    fetchedAt: new Date().toISOString(),
  };

  calendarCache.set(cacheKey, { ts: Date.now(), data });
  return data;
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function attachMiddleware(middlewares) {
  middlewares.use(async (req, res, next) => {
    const reqUrl = req.url || '';
    if (
      !reqUrl.startsWith('/api/market-news') &&
      !reqUrl.startsWith('/api/market-article') &&
      !reqUrl.startsWith('/api/stock-search') &&
      !reqUrl.startsWith('/api/stock-quote') &&
      !reqUrl.startsWith('/api/market-scanner') &&
      !reqUrl.startsWith('/api/economic-calendar')
    ) {
      next();
      return;
    }

    if (req.method !== 'GET') {
      sendJson(res, 405, { error: 'Method not allowed.' });
      return;
    }

    try {
      const parsed = new URL(reqUrl, 'http://localhost');

      if (parsed.pathname === '/api/market-news') {
        const region = parsed.searchParams.get('region') || 'all';
        const data = await fetchMarketNews(region);
        sendJson(res, 200, data);
        return;
      }

      if (parsed.pathname === '/api/stock-search') {
        const q = parsed.searchParams.get('q') || '';
        const data = await searchMarketSymbols(q);
        sendJson(res, 200, data);
        return;
      }

      if (parsed.pathname === '/api/stock-quote') {
        const symbol = parsed.searchParams.get('symbol') || '';
        const data = await fetchStockQuote(symbol);
        sendJson(res, 200, data);
        return;
      }

      if (parsed.pathname === '/api/market-scanner') {
        const category = parsed.searchParams.get('category') || '52w_high';
        const exchange = parsed.searchParams.get('exchange') || 'NSE';
        const sector = parsed.searchParams.get('sector') || '';
        const forceRefresh = parsed.searchParams.get('refresh') === '1';
        const data = await fetchMarketScanner(category, exchange, sector, forceRefresh);
        sendJson(res, 200, data);
        return;
      }

      if (parsed.pathname === '/api/economic-calendar') {
        const countries = parsed.searchParams.get('countries') || 'US,IN';
        const forceRefresh = parsed.searchParams.get('refresh') === '1';
        const data = await fetchEconomicCalendar(countries, forceRefresh);
        sendJson(res, 200, data);
        return;
      }

      if (parsed.pathname === '/api/market-article') {
        const targetUrl = parsed.searchParams.get('url') || '';
        const data = await fetchArticleContent(targetUrl);
        sendJson(res, 200, data);
        return;
      }

      next();
    } catch (err) {
      sendJson(res, 502, {
        error: err instanceof Error ? err.message : 'Unable to fetch market news right now.',
      });
    }
  });
}

export function marketNewsPlugin() {
  return {
    name: 'myspace-market-news-proxy',
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    },
  };
}
