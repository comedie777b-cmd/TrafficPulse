import { Router } from 'express';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { query } from './db.js';

const router = Router();

function admin(req, res, next) {
  const expected = process.env.TRAFFICPULSE_ADMIN_TOKEN;
  if (!expected) return res.status(503).json({ error: 'Set TRAFFICPULSE_ADMIN_TOKEN in Render first.' });
  if (req.get('x-admin-token') !== expected) return res.status(401).json({ error: 'Admin token is missing or incorrect.' });
  next();
}

function encryptionKey() {
  const secret = process.env.TRAFFICPULSE_ADMIN_TOKEN;
  if (!secret) throw new Error('Admin encryption is unavailable until TRAFFICPULSE_ADMIN_TOKEN is configured.');
  return createHash('sha256').update('TrafficPulse website key encryption:').update(secret).digest();
}

function encrypt(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return { iv: iv.toString('hex'), encrypted: Buffer.concat([encrypted, cipher.getAuthTag()]).toString('hex') };
}

export function decryptWebsiteKey(iv, encrypted) {
  const data = Buffer.from(encrypted, 'hex');
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(iv, 'hex'));
  decipher.setAuthTag(data.subarray(data.length - 16));
  return Buffer.concat([decipher.update(data.subarray(0, data.length - 16)), decipher.final()]).toString('utf8');
}

function normalizeWebsite(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:') throw new Error('Website must use HTTPS.');
  if (url.username || url.password || url.search || url.hash || (url.pathname !== '/' && url.pathname !== '')) {
    throw new Error('Enter the website homepage only, for example https://example.com.');
  }
  return url.origin;
}

router.get('/', admin, async (_req, res) => {
  try {
    const result = await query('SELECT * FROM websites ORDER BY created_at DESC');
    res.json(result.rows.map(site => ({
      id: site.id,
      name: site.name,
      website_url: site.website_url,
      website_type: site.website_type,
      google_search_console_site: site.google_search_console_site,
      google_analytics_property_id: site.google_analytics_property_id,
      indexnow_key: decryptWebsiteKey(site.indexnow_key_iv, site.indexnow_key_encrypted),
      created_at: site.created_at
    })));
  } catch (error) {
    res.status(503).json({ error: error.message });
  }
});

router.post('/', admin, async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim().slice(0, 100);
    const websiteUrl = normalizeWebsite(req.body?.website_url || '');
    const websiteType = ['referral', 'affiliate', 'content', 'other'].includes(req.body?.website_type) ? req.body.website_type : 'content';
    const googleSearchConsoleSite = String(req.body?.google_search_console_site || '').trim().slice(0, 255) || null;
    const googleAnalyticsPropertyId = String(req.body?.google_analytics_property_id || '').trim();
    if (googleAnalyticsPropertyId && !/^\\d+$/.test(googleAnalyticsPropertyId)) throw new Error('Google Analytics property ID must contain numbers only.');
    if (!name) throw new Error('Enter a name for this website.');
    const key = randomBytes(16).toString('hex');
    const sealed = encrypt(key);
    const result = await query(
      'INSERT INTO websites(name, website_url, website_type, indexnow_key_iv, indexnow_key_encrypted, google_search_console_site, google_analytics_property_id) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id, name, website_url, website_type, google_search_console_site, google_analytics_property_id, created_at',
      [name, websiteUrl, websiteType, sealed.iv, sealed.encrypted, googleSearchConsoleSite, googleAnalyticsPropertyId || null]
    );
    res.status(201).json({ ...result.rows[0], indexnow_key: key, indexnow_key_file_url: websiteUrl + '/' + key + '.txt' });
  } catch (error) {
    res.status(400).json({ error: error.code === '23505' ? 'This website has already been added.' : error.message });
  }
});

router.delete('/:id', admin, async (req, res) => {
  try {
    const result = await query('DELETE FROM websites WHERE id=$1 RETURNING id', [req.params.id]);
    if (!result.rowCount) return res.status(404).json({ error: 'Website not found.' });
    res.json({ deleted: true, id: result.rows[0].id });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

export default router;
