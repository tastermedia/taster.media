// Cloudflare Worker: taster-netstats-api
// Proxies Cloudflare Web Analytics (RUM) GraphQL queries for taster.media/webstats
// so the API token never reaches the browser.
//
// Auth: HTTP Basic. Username is ignored, password is the NETSTATS_PASSWORD secret.
// Secrets: NETSTATS_PASSWORD, CF_API_TOKEN (Account Analytics:Read). Var: CF_ACCOUNT_ID (optional).
//
// GET /health                         -> { ok: true } (no auth)
// GET /query?range=24h|week|30d|90d|all
//
// Cloudflare limits one query to about 13 weeks, so longer ranges are split into
// 90-day chunks and merged here. Keep this file ASCII only and keep the GraphQL
// query on one line: the dashboard editor has broken on both before.

const CF_GRAPHQL = 'https://api.cloudflare.com/client/v4/graphql';
const HOST = 'taster.media';
const DAY = 86400000;
const CHUNK_DAYS = 90;

const RANGES = {
  '24h': { ms: DAY, gran: 'hour', prev: true },
  'week': { ms: 7 * DAY, gran: 'hour', prev: true },
  '30d': { ms: 30 * DAY, gran: 'day', prev: true },
  '90d': { ms: 90 * DAY, gran: 'day', prev: true },
  'all': { ms: 730 * DAY, gran: 'day', prev: false },
};
RANGES.year = RANGES.all; // old links

const LISTS = {
  pages: { limit: 25, dim: 'requestPath', key: 'path' },
  referrers: { limit: 25, dim: 'refererHost', key: 'referrer' },
  countries: { limit: 50, dim: 'countryName', key: 'country' },
  browsers: { limit: 20, dim: 'userAgentBrowser', key: 'browser' },
  os: { limit: 20, dim: 'userAgentOs', key: 'os' },
  devices: { limit: 10, dim: 'deviceType', key: 'device' },
};

function buildQuery(gran) {
  const ts = gran === 'hour' ? 'datetimeHour' : 'date';
  const order = gran === 'hour' ? 'datetimeHour_ASC' : 'date_ASC';
  const g = 'rumPageloadEventsAdaptiveGroups';
  let q = 'query Stats($a: String!, $f: RumPageloadEventsAdaptiveGroupsFilter_InputObject!) { viewer { accounts(filter: { accountTag: $a }) { ';
  q += 'totals: ' + g + '(limit: 1, filter: $f) { count sum { visits } } ';
  q += 'series: ' + g + '(limit: 2500, filter: $f, orderBy: [' + order + ']) { count sum { visits } dimensions { ts: ' + ts + ' } } ';
  for (const [alias, l] of Object.entries(LISTS)) {
    q += alias + ': ' + g + '(limit: ' + l.limit + ', filter: $f, orderBy: [sum_visits_DESC]) { count sum { visits } dimensions { v: ' + l.dim + ' } } ';
  }
  q += '} } }';
  return q;
}

const TOTALS_QUERY = 'query Prev($a: String!, $f: RumPageloadEventsAdaptiveGroupsFilter_InputObject!) { viewer { accounts(filter: { accountTag: $a }) { totals: rumPageloadEventsAdaptiveGroups(limit: 1, filter: $f) { count sum { visits } } } } }';

async function gql(env, accountTag, query, start, end) {
  const resp = await fetch(CF_GRAPHQL, {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + env.CF_API_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query,
      variables: {
        a: accountTag,
        f: { requestHost: HOST, datetime_geq: new Date(start).toISOString(), datetime_leq: new Date(end).toISOString() },
      },
    }),
  });
  const json = await resp.json().catch(() => ({ errors: [{ message: 'bad JSON from Cloudflare (HTTP ' + resp.status + ')' }] }));
  if (!resp.ok || json.errors) {
    const err = new Error((json.errors && json.errors[0] && json.errors[0].message) || ('HTTP ' + resp.status));
    err.detail = json;
    throw err;
  }
  return (json.data && json.data.viewer && json.data.viewer.accounts && json.data.viewer.accounts[0]) || {};
}

function totalsOf(acct) {
  const r = (acct.totals && acct.totals[0]) || {};
  return { pageviews: r.count || 0, visits: (r.sum && r.sum.visits) || 0 };
}

// Merge chunk results: sum totals, append series, add up list rows by key.
function merge(chunks) {
  const out = { totals: { pageviews: 0, visits: 0 }, series: [] };
  const lists = {};
  for (const name of Object.keys(LISTS)) lists[name] = new Map();
  for (const acct of chunks) {
    const t = totalsOf(acct);
    out.totals.pageviews += t.pageviews;
    out.totals.visits += t.visits;
    for (const r of acct.series || []) {
      out.series.push({ ts: r.dimensions && r.dimensions.ts, pageviews: r.count || 0, visits: (r.sum && r.sum.visits) || 0 });
    }
    for (const name of Object.keys(LISTS)) {
      for (const r of acct[name] || []) {
        const k = (r.dimensions && r.dimensions.v) || '';
        const cur = lists[name].get(k) || { pageviews: 0, visits: 0 };
        cur.pageviews += r.count || 0;
        cur.visits += (r.sum && r.sum.visits) || 0;
        lists[name].set(k, cur);
      }
    }
  }
  out.series.sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
  for (const [name, l] of Object.entries(LISTS)) {
    out[name] = [...lists[name].entries()]
      .map(([k, v]) => ({ [l.key]: k, pageviews: v.pageviews, visits: v.visits }))
      .sort((a, b) => b.visits - a.visits || b.pageviews - a.pageviews)
      .slice(0, l.limit);
  }
  return out;
}

let cachedAccountTag = null;
async function accountTagFor(env) {
  if (env.CF_ACCOUNT_ID) return env.CF_ACCOUNT_ID;
  if (cachedAccountTag) return cachedAccountTag;
  const resp = await fetch(CF_GRAPHQL, {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + env.CF_API_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: 'query { viewer { accounts(limit: 1) { accountTag } } }' }),
  });
  const json = await resp.json().catch(() => ({}));
  const tag = json && json.data && json.data.viewer && json.data.viewer.accounts && json.data.viewer.accounts[0] && json.data.viewer.accounts[0].accountTag;
  if (tag) cachedAccountTag = tag;
  return tag;
}

function checkAuth(request, password) {
  const header = request.headers.get('Authorization') || '';
  if (!password || !header.startsWith('Basic ')) return false;
  try {
    const decoded = atob(header.slice(6));
    const idx = decoded.indexOf(':');
    return idx >= 0 && decoded.slice(idx + 1) === password;
  } catch (e) { return false; }
}

function corsHeaders(origin) {
  const allowed = ['https://taster.media', 'http://localhost:8000', 'http://127.0.0.1:8000'];
  return {
    'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : 'https://taster.media',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Vary': 'Origin',
  };
}

function json(body, status, cors) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = corsHeaders(request.headers.get('Origin') || '');

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (url.pathname === '/health') return json({ ok: true }, 200, cors);
    if (url.pathname !== '/query') return new Response('Not found', { status: 404, headers: cors });

    if (!checkAuth(request, env.NETSTATS_PASSWORD)) {
      return new Response('Authentication required.', {
        status: 401,
        headers: { 'WWW-Authenticate': 'Basic realm="taster.media stats"', 'Content-Type': 'text/plain', ...cors },
      });
    }

    const range = url.searchParams.get('range') || 'week';
    const spec = RANGES[range];
    if (!spec) return json({ error: 'invalid range' }, 400, cors);

    const accountTag = await accountTagFor(env);
    if (!accountTag) return json({ error: 'no_accessible_account', hint: 'Token has no readable accounts. Recreate it with Account Analytics:Read.' }, 502, cors);

    const end = Date.now();
    const start = end - spec.ms;
    const query = buildQuery(spec.gran);

    // Newest chunk first. If an older chunk fails (past retention), keep what we have.
    const chunks = [];
    let coveredFrom = end;
    let note = null;
    for (let cEnd = end; cEnd > start; cEnd -= CHUNK_DAYS * DAY) {
      const cStart = Math.max(start, cEnd - CHUNK_DAYS * DAY);
      try {
        chunks.push(await gql(env, accountTag, query, cStart, cEnd));
        coveredFrom = cStart;
      } catch (e) {
        if (!chunks.length) return json({ error: 'cloudflare_error', message: e.message, detail: e.detail }, 502, cors);
        note = 'Older data not available: ' + e.message;
        break;
      }
    }

    const data = merge(chunks);
    let previous = null;
    if (spec.prev) {
      try { previous = totalsOf(await gql(env, accountTag, TOTALS_QUERY, start - spec.ms, start)); }
      catch (e) { previous = null; }
    }

    return json({
      range,
      granularity: spec.gran,
      window: { since: new Date(coveredFrom).toISOString(), until: new Date(end).toISOString() },
      generatedAt: new Date(end).toISOString(),
      note,
      totals: data.totals,
      previous,
      series: data.series,
      pages: data.pages,
      referrers: data.referrers,
      countries: data.countries,
      browsers: data.browsers,
      os: data.os,
      devices: data.devices,
    }, 200, cors);
  },
};
