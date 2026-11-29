-- Minna Kitchen: Cloudflare D1 baseline schema.
-- Development branch only. Apply to a NEW D1 database before activating Pages Functions.
-- This file does not migrate or overwrite existing local data/secure-store.json.
-- Keep provider tokens, OAuth code verifiers, invite secrets and raw session cookies OUT of D1.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS app_accounts (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  provider_subject TEXT NOT NULL,
  email TEXT NOT NULL,
  email_verified INTEGER NOT NULL DEFAULT 0 CHECK (email_verified IN (0, 1)),
  display_name TEXT NOT NULL DEFAULT '',
  disabled INTEGER NOT NULL DEFAULT 0 CHECK (disabled IN (0, 1)),
  created_at_ms INTEGER NOT NULL,
  updated_at_ms INTEGER NOT NULL,
  UNIQUE (provider, provider_subject)
);

-- session_hash is SHA-256 of a 256-bit random bearer cookie.
-- The raw session cookie must never be persisted in this table.
CREATE TABLE IF NOT EXISTS app_sessions (
  session_hash TEXT PRIMARY KEY,
  session_id TEXT NOT NULL UNIQUE,
  account_id TEXT REFERENCES app_accounts(id) ON DELETE CASCADE,
  memberships_json TEXT NOT NULL DEFAULT '{}',
  created_at_ms INTEGER NOT NULL,
  expires_at_ms INTEGER NOT NULL,
  revoked_at_ms INTEGER
);
CREATE INDEX IF NOT EXISTS idx_app_sessions_account ON app_sessions(account_id, expires_at_ms);
CREATE INDEX IF NOT EXISTS idx_app_sessions_expiry ON app_sessions(expires_at_ms);

-- Structured documents keep the existing logic.js event format.
-- Event writes must use optimistic concurrency:
-- UPDATE ... SET version = version + 1 WHERE event_id = ? AND version = ?.
CREATE TABLE IF NOT EXISTS app_events (
  event_id TEXT PRIMARY KEY,
  document_json TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  created_at_ms INTEGER NOT NULL,
  updated_at_ms INTEGER NOT NULL
);

-- Invite secret hashes/expiry/version are stored INSIDE document_json.
-- Never persist the plaintext invite token in a log or a public response.
