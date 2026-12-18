# TrafficPulse

A small, honest traffic-promotion workspace. React/Vite frontend, Express API and PostgreSQL storage.

## Local setup
1. Install Node.js 20+ and PostgreSQL.
2. Copy `.env.example` to `.env` and set `DATABASE_URL`.
3. Run `npm install`, then `npm run dev`.
4. Open http://localhost:5173.

The server creates the database tables from `server/schema.sql` on startup when `DATABASE_URL` is configured. Schema changes are additive and preserve existing campaign and click data.

## Render deployment
Create a PostgreSQL database and a Web Service connected to this repository. Build command: `npm install && npm run build`; start command: `npm start`. Set `DATABASE_URL` to the Render internal database URL and `DATABASE_SSL=false` when using Render's internal network. Database tables are initialized automatically at service startup.

## Multi-website workspace

TrafficPulse supports multiple websites in one dashboard, including referral, affiliate, blog/content and other sites. Open **Websites**, enter the admin token on the Submissions page, then add each website using its HTTPS homepage.

Each website receives its own IndexNow key. The key is encrypted in PostgreSQL using AES-256-GCM with a key derived from the server-side `TRAFFICPULSE_ADMIN_TOKEN`. Keep that admin token stable while websites are registered; changing it will make existing encrypted IndexNow keys unreadable, so keys would need to be regenerated.

After adding a website, publish a public plain-text file at the exact path shown in the dashboard (for example `https://example.com/{key}.txt`). Its contents must be exactly the generated key. TrafficPulse checks that file before sending IndexNow notifications.

For Bing, verify every website in Bing Webmaster Tools. One `BING_WEBMASTER_API_KEY` for the connected Bing Webmaster account is used with the selected website URL. For Google, add each website's Search Console property and numeric GA4 property ID in the Websites page. The shared Google OAuth account must have access to every property.

## Server environment variables

Set credentials only in Render → Web Service → Environment. Never add secrets to Vite variables or frontend source.

- `TRAFFICPULSE_ADMIN_TOKEN`: long, random admin secret. The dashboard asks for it before website management, submissions, history or analytics.
- `BING_WEBMASTER_API_KEY`: optional Bing Webmaster API key for the connected account.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`: optional server-side Google OAuth credentials.

The Google refresh token must include these scopes:
- `https://www.googleapis.com/auth/webmasters` for Search Console sitemap submission.
- `https://www.googleapis.com/auth/analytics.readonly` for GA4 reporting.

Google OAuth credentials are exchanged server-side for short-lived access tokens. They are not stored in PostgreSQL.

## Dashboard features
- Multi-website portfolio with per-site IndexNow key and verification.
- Website-specific IndexNow and Bing URL batch submission (up to 100 URLs per request).
- Per-website Google Search Console sitemap submission.
- Per-website Google Analytics 4 reports for the last 28 days.
- Campaign creation and tracked-link redirect/click recording.
- Persistent submission history in PostgreSQL.

## Important limitations
A successful submission means the provider accepted the notification or sitemap request; it does not guarantee crawling, indexing, rankings, visitors, conversions or sales. Search engine APIs have quotas and provider policies. Submit only URLs on sites you own or are authorized to manage. TrafficPulse does not generate artificial visits, bypass CAPTCHA, or send unsolicited bulk submissions.

## API endpoints
- `GET /api/health`
- `GET /api/integrations/status`
- `GET /api/sites` (requires `x-admin-token`)
- `POST /api/sites` (requires `x-admin-token`) with `name`, `website_url`, `website_type`, and optional Google property fields.
- `DELETE /api/sites/:id` (requires `x-admin-token`)
- `GET /api/integrations/submissions` (requires `x-admin-token`)
- `POST /api/integrations/submit` (requires `x-admin-token`) with `provider`, `website_id`, and `urls`.
- `POST /api/integrations/sitemap` (requires `x-admin-token`) with `website_id` and `sitemap_url`.
- `GET /api/integrations/analytics?website_id=:id` (requires `x-admin-token`).
