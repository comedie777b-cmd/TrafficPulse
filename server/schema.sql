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
