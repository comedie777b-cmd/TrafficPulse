# TrafficPulse

A small, honest traffic-promotion workspace. React/Vite frontend, Express API and PostgreSQL storage.

## Local setup
1. Install Node.js 20+ and PostgreSQL.
2. Copy `.env.example` to `.env` and set `DATABASE_URL`.
3. Run `npm install`, then `npm run dev`.
4. Open http://localhost:5173.

The server creates the database tables from `server/schema.sql` on startup when `DATABASE_URL` is configured. The SQL uses `CREATE TABLE IF NOT EXISTS`, so existing campaign and click data is preserved.

## Render deployment
Create a PostgreSQL database and a Web Service connected to this repository. Build command: `npm install && npm run build`; start command: `npm start`. Set `DATABASE_URL` to the Render internal database URL and `DATABASE_SSL=false` when using Render's internal network. Database tables are initialized automatically at service startup.

## Free API integrations

All credentials are read only by the Express server. Never add secrets to Vite variables or frontend source. Set a long random `TRAFFICPULSE_ADMIN_TOKEN` in Render; the dashboard asks for this token before allowing submissions, history access or analytics queries.

### IndexNow
Set:
- `INDEXNOW_SITE_URL`: your canonical HTTPS site URL, for example `https://www.example.com`.
- `INDEXNOW_KEY`: a random 8–128 character key containing letters, numbers or hyphens.
- `INDEXNOW_KEY_LOCATION` (optional): public URL of the key file.

Before submitting, publish a plain-text file named `{INDEXNOW_KEY}.txt` on the website. Its contents must be exactly the key. By default TrafficPulse checks `https://www.example.com/{INDEXNOW_KEY}.txt`. The file must be publicly reachable and return the key as plain text. The website must be yours or one you are authorized to manage.

### Bing Webmaster
Verify your website in Bing Webmaster Tools, generate a Webmaster API key, then set `BING_WEBMASTER_API_KEY` and `BING_SITE_URL`. TrafficPulse uses Bing's documented batch URL submission endpoint.

### Google Search Console and Analytics
Create a Google Cloud OAuth client and generate a refresh token for a Google account that has access to your verified properties. Grant the required scopes:
- `https://www.googleapis.com/auth/webmasters` for Search Console sitemap submission.
- `https://www.googleapis.com/auth/analytics.readonly` for GA4 reporting.

Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REFRESH_TOKEN`. Then set:
- `GOOGLE_SEARCH_CONSOLE_SITE`: exact property URL such as `https://www.example.com/`, or a domain property such as `sc-domain:example.com`.
- `GOOGLE_ANALYTICS_PROPERTY_ID`: numeric GA4 property ID, not the measurement ID.

The Google refresh token is exchanged server-side for short-lived access tokens. TrafficPulse does not store Google credentials in PostgreSQL.

## Dashboard features
- Campaign creation and tracked-link redirect/click recording.
- API connection status based on server environment configuration.
- IndexNow and Bing batch URL submission (up to 100 URLs per request).
- Google Search Console sitemap submission.
- Google Analytics 4 report for the last 28 days.
- Persistent submission history in PostgreSQL.

## Important limitations
A successful submission means the provider accepted the notification or sitemap request; it does not guarantee crawling, indexing, rankings, visitors, conversions or sales. Search engine APIs have quotas and provider policies. Submit only URLs on sites you own or are authorized to manage. TrafficPulse does not generate artificial visits, bypass CAPTCHA, or send unsolicited bulk submissions.

## API endpoints
- `GET /api/health`
- `GET /api/integrations/status`
- `GET /api/integrations/submissions` (requires `x-admin-token` header)
- `POST /api/integrations/submit` (requires `x-admin-token` header) with `{ "provider": "indexnow" | "bing", "urls": ["https://..."] }`
- `POST /api/integrations/sitemap` (requires `x-admin-token` header) with `{ "sitemap_url": "https://.../sitemap.xml" }`
- `GET /api/integrations/analytics` (requires `x-admin-token` header)
