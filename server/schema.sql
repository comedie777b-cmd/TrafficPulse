CREATE TABLE IF NOT EXISTS campaigns (
 id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, destination_url TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'draft', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS tracked_links (
 id BIGSERIAL PRIMARY KEY, campaign_id BIGINT REFERENCES campaigns(id) ON DELETE SET NULL,
 slug TEXT UNIQUE NOT NULL, destination_url TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS click_events (
 id BIGSERIAL PRIMARY KEY, link_id BIGINT REFERENCES tracked_links(id) ON DELETE CASCADE,
 referrer TEXT, user_agent TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS submission_sources (
 id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, website_url TEXT NOT NULL,
 submission_method TEXT NOT NULL DEFAULT 'manual', status TEXT NOT NULL DEFAULT 'review',
 notes TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS submission_logs (
 id BIGSERIAL PRIMARY KEY,
 provider TEXT NOT NULL,
 submitted_url TEXT NOT NULL,
 status TEXT NOT NULL,
 message TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS submission_logs_created_at_idx ON submission_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS websites (
 id BIGSERIAL PRIMARY KEY,
 name TEXT NOT NULL,
 website_url TEXT NOT NULL UNIQUE,
 website_type TEXT NOT NULL DEFAULT 'content',
 indexnow_key_iv TEXT NOT NULL,
 indexnow_key_encrypted TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 CHECK (website_type IN ('referral','affiliate','content','other'))
);
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS website_id BIGINT REFERENCES websites(id) ON DELETE SET NULL;
ALTER TABLE tracked_links ADD COLUMN IF NOT EXISTS website_id BIGINT REFERENCES websites(id) ON DELETE SET NULL;
ALTER TABLE submission_logs ADD COLUMN IF NOT EXISTS website_id BIGINT REFERENCES websites(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS websites_created_at_idx ON websites(created_at DESC);
CREATE INDEX IF NOT EXISTS submission_logs_website_created_idx ON submission_logs(website_id, created_at DESC);

ALTER TABLE websites ADD COLUMN IF NOT EXISTS google_search_console_site TEXT;
ALTER TABLE websites ADD COLUMN IF NOT EXISTS google_analytics_property_id TEXT;
