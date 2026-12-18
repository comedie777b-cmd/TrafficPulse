import { Router } from 'express';
import { query } from './db.js';
import { decryptWebsiteKey } from './sites.js';

const router = Router();
let googleToken = null;
let googleTokenExpiresAt = 0;

const config = {
  indexnow: () => true,
  bing: () => Boolean(process.env.BING_WEBMASTER_API_KEY),
  googleSearchConsole: () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_REFRESH_TOKEN),
  googleAnalytics: () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_REFRESH_TOKEN)
};

function siteHost(value) {
  if (String(value).startsWith('sc-domain:')) return String(value).slice('sc-domain:'.length).toLowerCase();
  const url = new URL(value);
  if (url.protocol !== 'https:') throw new Error('Only HTTPS website URLs are accepted.');
  return url.hostname.toLowerCase();
}

function requireAdmin(req, res, next) {
  const expected = process.env.TRAFFICPULSE_ADMIN_TOKEN;
  if (!expected) return res.status(503).json({ error: 'Set TRAFFICPULSE_ADMIN_TOKEN in Render before using protected integrations.' });
  if (req.get('x-admin-token') !== expected) return res.status(401).json({ error: 'Admin token is missing or incorrect.' });
  next();
}

function validateUrls(urls, configuredSite) {
  if (!Array.isArray(urls) || urls.length < 1 || urls.length > 100) throw new Error('Submit between 1 and 100 URLs per batch.');
  const host = siteHost(configuredSite);
  return [...new Set(urls.map(value => {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.hostname.toLowerCase() !== host) throw new Error('Every URL must use HTTPS and belong to the configured website: ' + host);
    return url.toString();
  }))];
}

async function record(provider, url, status, message, websiteId = null) {
  await query(
    'INSERT INTO submission_logs(provider, submitted_url, status, message, website_id) VALUES($1,$2,$3,$4,$5)',
    [provider, url, status, String(message || '').slice(0, 1000), websiteId]
  );
}

async function googleAccessToken() {
  if (googleToken && Date.now() < googleTokenExpiresAt - 60000) return googleToken;
  const body = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    client_secret: process.env.GOOGLE_CLIENT_SECRET,
    refresh_token: process.env.GOOGLE_REFRESH_TOKEN,
    grant_type: 'refresh_token'
  });
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error(data.error_description || data.error || 'Google OAuth token refresh failed.');
  googleToken = data.access_token;
  googleTokenExpiresAt = Date.now() + (data.expires_in || 3600) * 1000;
  return googleToken;
}

async function googleRequest(url, options = {}) {
  const token = await googleAccessToken();
  const response = await fetch(url, {
    ...options,
    headers: { Authorization: 'Bearer ' + token, ...(options.headers || {}) }
  });
  const body = await response.text();
  if (!response.ok) throw new Error('Google API ' + response.status + ': ' + body.slice(0, 500));
  return body ? JSON.parse(body) : {};
}

router.get('/status', (_req, res) => {
  res.json([
    { id: 'indexnow', name: 'IndexNow', configured: config.indexnow(), purpose: 'Notify participating search engines about updated pages' },
    { id: 'bing', name: 'Bing Webmaster', configured: config.bing(), purpose: 'Submit URLs to your verified Bing site' },
    { id: 'googleSearchConsole', name: 'Google Search Console', configured: config.googleSearchConsole(), purpose: 'Submit sitemaps for your verified Search Console property' },
    { id: 'googleAnalytics', name: 'Google Analytics', configured: config.googleAnalytics(), purpose: 'Read real website traffic reports' }
  ]);
});

router.get('/submissions', requireAdmin, async (_req, res) => {
  try {
    const result = await query('SELECT id, provider, submitted_url, status, message, created_at FROM submission_logs ORDER BY created_at DESC LIMIT 100');
    res.json(result.rows);
  } catch (error) { res.status(503).json({ error: error.message }); }
});

router.post('/submit', requireAdmin, async (req, res) => {
  const provider = req.body?.provider;
  try {
    if (!['indexnow', 'bing'].includes(provider)) return res.status(400).json({ error: 'Choose IndexNow or Bing Webmaster for URL submission.' });
    if (!config[provider]()) return res.status(400).json({ error: provider + ' is not configured. Add its API credential in your Render environment variables.' });
    const websiteId = Number(req.body?.website_id);
    if (!Number.isSafeInteger(websiteId) || websiteId < 1) throw new Error('Select a website before submitting URLs.');
    const websiteResult = await query('SELECT * FROM websites WHERE id=$1', [websiteId]);
    if (!websiteResult.rowCount) throw new Error('Selected website was not found. Add it in the Websites section first.');
    const website = websiteResult.rows[0];
    const site = website.website_url;
    const urls = validateUrls(req.body?.urls, site);
    if (provider === 'indexnow') {
      const key = decryptWebsiteKey(website.indexnow_key_iv, website.indexnow_key_encrypted);
      const keyLocation = new URL('/' + key + '.txt', site).toString();
      const keyFile = await fetch(keyLocation);
      if (!keyFile.ok || (await keyFile.text()).trim() !== key) throw new Error('IndexNow key verification failed. Host a public text file named ' + key + '.txt containing the exact key on your website, or set INDEXNOW_KEY_LOCATION.');
      const response = await fetch('https://api.indexnow.org/indexnow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ host: new URL(site).hostname, key, keyLocation, urlList: urls })
      });
      const message = response.status === 200 || response.status === 202 ? 'Accepted by IndexNow' : await response.text();
      for (const url of urls) await record(provider, url, response.ok ? 'submitted' : 'failed', message, websiteId);
      if (!response.ok) return res.status(502).json({ error: 'IndexNow returned HTTP ' + response.status + ': ' + message });
      return res.json({ provider, submitted: urls.length, status: 'submitted', message });
    }
    const response = await fetch('https://ssl.bing.com/webmaster/api.svc/json/SubmitUrlBatch?apikey=' + encodeURIComponent(process.env.BING_WEBMASTER_API_KEY), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ siteUrl: site, urlList: urls })
    });
    const message = await response.text();
    for (const url of urls) await record(provider, url, response.ok ? 'submitted' : 'failed', message || ('HTTP ' + response.status), websiteId);
    if (!response.ok) return res.status(502).json({ error: 'Bing returned HTTP ' + response.status + ': ' + message.slice(0, 400) });
    res.json({ provider, submitted: urls.length, status: 'submitted', message: 'Bing accepted the URL batch. Indexing is not guaranteed.' });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/sitemap', requireAdmin, async (req, res) => {
  try {
    if (!config.googleSearchConsole()) return res.status(400).json({ error: 'Google OAuth is not configured. Add the Google credentials in Render.' });
    const websiteId = Number(req.body?.website_id);
    if (!Number.isSafeInteger(websiteId) || websiteId < 1) throw new Error('Select a website first.');
    const websiteResult = await query('SELECT * FROM websites WHERE id=$1', [websiteId]);
    if (!websiteResult.rowCount) throw new Error('Selected website was not found.');
    const website = websiteResult.rows[0];
    const site = website.google_search_console_site || website.website_url;
    const sitemap = new URL(req.body?.sitemap_url);
    if (sitemap.protocol !== 'https:' || sitemap.hostname.toLowerCase() !== siteHost(site)) throw new Error('The sitemap must be HTTPS and belong to the selected website’s verified Search Console property.');
    const endpoint = 'https://www.googleapis.com/webmasters/v3/sites/' + encodeURIComponent(site) + '/sitemaps/' + encodeURIComponent(sitemap.toString());
    await googleRequest(endpoint, { method: 'PUT' });
    await record('googleSearchConsole', sitemap.toString(), 'submitted', 'Sitemap submitted to Search Console', websiteId);
    res.json({ status: 'submitted', sitemap_url: sitemap.toString(), message: 'Sitemap submitted. Google decides when and whether to crawl it.' });
  } catch (error) { res.status(400).json({ error: error.message }); }
});

router.get('/analytics', requireAdmin, async (req, res) => {
  try {
    if (!config.googleAnalytics()) return res.status(400).json({ error: 'Google OAuth is not configured. Add the Google credentials in Render.' });
    const websiteId = Number(req.query.website_id);
    if (!Number.isSafeInteger(websiteId) || websiteId < 1) throw new Error('Select a website first.');
    const websiteResult = await query('SELECT * FROM websites WHERE id=$1', [websiteId]);
    if (!websiteResult.rowCount) throw new Error('Selected website was not found.');
    const propertyId = websiteResult.rows[0].google_analytics_property_id;
    if (!propertyId) throw new Error('Add this website’s numeric Google Analytics property ID in the Websites section.');
    const endDate = new Date();
    const startDate = new Date(endDate);
    startDate.setDate(startDate.getDate() - 27);
    const fmt = date => date.toISOString().slice(0, 10);
    const property = encodeURIComponent(propertyId);
    const data = await googleRequest('https://analyticsdata.googleapis.com/v1beta/properties/' + property + ':runReport', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dateRanges: [{ startDate: fmt(startDate), endDate: fmt(endDate) }],
        metrics: [{ name: 'activeUsers' }, { name: 'sessions' }, { name: 'screenPageViews' }],
        dimensions: [{ name: 'sessionDefaultChannelGroup' }, { name: 'sessionSource' }, { name: 'sessionMedium' }, { name: 'sessionCampaignName' }],
        limit: 20
      })
    });
    res.json(data);
  } catch (error) { res.status(502).json({ error: error.message }); }
});

export default router;
