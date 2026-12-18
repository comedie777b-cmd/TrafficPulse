import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import integrationsRouter from './integrations.js';
import sitesRouter from './sites.js';
import { fileURLToPath } from 'node:url';
import { query, pool } from './db.js';
const app = express();
const port = process.env.PORT || 10000;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
app.use(cors({ origin: process.env.CLIENT_ORIGIN || true }));
app.use(express.json({ limit: '1mb' }));
app.use('/api/integrations', integrationsRouter);
app.use('/api/sites', sitesRouter);
app.get('/api/health', async (_req, res) => {
 let database = 'not_configured';
 if (pool) { try { await query('SELECT 1'); database = 'connected'; } catch { database = 'error'; } }
 res.status(database === 'error' ? 503 : 200).json({ status: database === 'error' ? 'degraded' : 'ok', database, timestamp: new Date().toISOString() });
});
app.get('/api/dashboard', async (_req,res) => {
 try {
  const [campaigns, links, clicks, sources] = await Promise.all([
   query('SELECT COUNT(*)::int AS count FROM campaigns'),
   query('SELECT COUNT(*)::int AS count FROM tracked_links'),
   query('SELECT COUNT(*)::int AS count FROM click_events'),
   query("SELECT COUNT(*)::int AS count FROM submission_sources WHERE status='approved'")
  ]);
  res.json({ campaigns: campaigns.rows[0].count, links: links.rows[0].count, visits: clicks.rows[0].count, approvedSources: sources.rows[0].count });
 } catch(e) { res.status(503).json({ error: e.message }); }
});
app.get('/api/campaigns', async (_req,res) => { try { res.json((await query('SELECT * FROM campaigns ORDER BY created_at DESC')).rows); } catch(e){res.status(503).json({error:e.message});} });
app.post('/api/campaigns', async (req,res) => {
 const {name,destination_url} = req.body || {};
 try { const r=await query('INSERT INTO campaigns(name,destination_url) VALUES($1,$2) RETURNING *',[name,destination_url]); res.status(201).json(r.rows[0]); }
 catch(e){res.status(400).json({error:e.message});}
});
app.get('/api/links', async (_req,res) => { try { res.json((await query('SELECT l.*,c.name AS campaign_name FROM tracked_links l LEFT JOIN campaigns c ON c.id=l.campaign_id ORDER BY l.created_at DESC')).rows); } catch(e){res.status(503).json({error:e.message});} });
app.post('/api/links', async (req,res) => {
 const {destination_url,campaign_id}=req.body||{};
 try {
  const slug=randomUUID().replaceAll('-','').slice(0,10);
  const r=await query('INSERT INTO tracked_links(slug,destination_url,campaign_id) VALUES($1,$2,$3) RETURNING *',[slug,destination_url,campaign_id||null]);
  res.status(201).json({...r.rows[0],tracking_url:req.protocol+'://'+req.get('host')+'/r/'+slug});
 } catch(e){res.status(400).json({error:e.message});}
});
app.get('/r/:slug', async (req,res) => {
 try {
  const r=await query('SELECT * FROM tracked_links WHERE slug=$1',[req.params.slug]);
  if(!r.rowCount) return res.status(404).send('Tracking link not found');
  await query('INSERT INTO click_events(link_id,referrer,user_agent) VALUES($1,$2,$3)',[r.rows[0].id,req.get('referer')||null,req.get('user-agent')||null]);
  res.redirect(302,r.rows[0].destination_url);
 } catch(e){res.status(503).send('Tracking service unavailable');}
});
app.get('/api/sources', async (_req,res) => { try {res.json((await query('SELECT * FROM submission_sources ORDER BY name')).rows);}catch(e){res.status(503).json({error:e.message});} });
app.use(express.static(path.join(__dirname,'../dist')));
app.get('*',(req,res)=>res.sendFile(path.join(__dirname,'../dist/index.html')));
async function start() {
 if (pool) {
  const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  await query(schema);
  console.log('TrafficPulse database schema is ready');
 }
 app.listen(port,()=>console.log('TrafficPulse API listening on '+port));
}
start().catch(error => {
 console.error('TrafficPulse startup failed:', error);
 process.exit(1);
});