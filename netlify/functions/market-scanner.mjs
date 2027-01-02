import { fetchMarketScanner } from '../../marketNewsPlugin.mjs';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept',
};

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  }
  if (event.httpMethod !== 'GET') {
    return {
      statusCode: 405,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ error: 'Method not allowed.' }),
    };
  }

  try {
    const category = event.queryStringParameters?.category || '52w_high';
    const exchange = event.queryStringParameters?.exchange || 'NSE';
    const sector = event.queryStringParameters?.sector || '';
    const forceRefresh = event.queryStringParameters?.refresh === '1';
    const data = await fetchMarketScanner(category, exchange, sector, forceRefresh);
    return {
      statusCode: 200,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': forceRefresh ? 'no-store' : 'public, max-age=120',
      },
      body: JSON.stringify(data),
    };
  } catch (err) {
    return {
      statusCode: 502,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        error: err instanceof Error ? err.message : 'Unable to fetch scanner list right now.',
      }),
    };
  }
}
