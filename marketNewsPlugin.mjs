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

  const data = {
    items: allItems.slice(0, 40),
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

function mapYahooQuoteToSymbol(quote) {
  if (!quote || typeof quote.symbol !== 'string') return null;
  const rawSym = quote.symbol.trim().toUpperCase();
  const exchange = String(quote.exchange || '').toUpperCase();
  const quoteType = String(quote.quoteType || '').toUpperCase();
  if (quoteType && !['EQUITY', 'ETF', 'INDEX', 'MUTUALFUND'].includes(quoteType)) {
    return null;
  }

  const label = String(quote.shortname || quote.longname || rawSym).trim();

  // Indian stocks (prefer BSE: so TradingView embeds load prices cleanly without red ! error)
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
    const ticker = rawSym.replace(/\.NS$/, '');
    if (!ticker || !/^[A-Z0-9._-]+$/.test(ticker)) return null;
    return {
      symbol: `BSE:${ticker}`,
      label,
      region: 'india',
      exchange: 'BSE',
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

  const endpoint = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=20&newsCount=0`;
  const rawJson = await new Promise((resolve, reject) => {
    const req = https.get(
      endpoint,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          Accept: 'application/json',
        },
        timeout: 8000,
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`Stock search returned HTTP ${status}.`));
          return;
        }
        const chunks = [];
        let total = 0;
        res.on('data', (chunk) => {
          total += chunk.length;
          if (total > 512 * 1024) {
            req.destroy(new Error('Search response too large.'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
        res.on('error', reject);
      }
    );
    req.on('timeout', () => req.destroy(new Error('Stock search timed out.')));
    req.on('error', reject);
  });

  const parsed = JSON.parse(rawJson);
  const quotes = Array.isArray(parsed?.quotes) ? parsed.quotes : [];
  const bySymbol = new Map();

  for (const quote of quotes) {
    const mapped = mapYahooQuoteToSymbol(quote);
    if (!mapped) continue;
    const existing = bySymbol.get(mapped.symbol);
    if (!existing || mapped.priority < existing.priority) {
      bySymbol.set(mapped.symbol, mapped);
    }
  }

  const items = Array.from(bySymbol.values())
    .sort((a, b) => a.priority - b.priority)
    .slice(0, 12)
    .map(({ symbol, label, region, exchange }) => ({ symbol, label, region, exchange }));

  const data = { query, items };
  searchCache.set(cacheKey, { ts: Date.now(), data });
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
      !reqUrl.startsWith('/api/stock-search')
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
