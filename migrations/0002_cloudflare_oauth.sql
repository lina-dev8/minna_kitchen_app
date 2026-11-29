-- Cloudflare OAuth PKCE transactions. D1, preview only until full API migration.
-- The verifier is an ephemeral secret: never log or return it.
CREATE TABLE IF NOT EXISTS app_oauth_flows (
  flow_hash TEXT PRIMARY KEY,
  verifier TEXT NOT NULL,
  return_path TEXT NOT NULL DEFAULT '/?account=1',
  previous_session_hash TEXT,
  created_at_ms INTEGER NOT NULL,
  expires_at_ms INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_app_oauth_expiry ON app_oauth_flows(expires_at_ms);
