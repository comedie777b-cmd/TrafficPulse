# TrafficPulse
A small, honest traffic-promotion workspace. React/Vite frontend, Express API and PostgreSQL storage.

## Local setup
1. Install Node.js 20+ and PostgreSQL.
2. Create a database and run `psql "$DATABASE_URL" -f server/schema.sql`.
3. Copy `.env.example` to `.env` and set `DATABASE_URL`.
4. Run `npm install`, then `npm run dev`.
5. Open http://localhost:5173.

## Render
Create a PostgreSQL database, then a Web Service connected to this repository. Build command: `npm install && npm run build`; start command: `npm start`. Set `DATABASE_URL` to the Render internal database URL and `DATABASE_SSL=false` when using Render's internal network. Run the schema SQL once against the database.

## Current scope
Campaign creation, tracked-link creation API, real redirect click logging, dashboard counts, health endpoint and compact dark sidebar UI are implemented. Automatic publishing adapters, authentication/roles, source discovery, conversion attribution, scheduler and detailed analytics are not implemented yet. The UI intentionally labels unfinished areas rather than inventing data. Only integrate sources through authorized APIs or documented submission mechanisms; never bypass CAPTCHA or send unsolicited bulk submissions. Visits are not guaranteed.
