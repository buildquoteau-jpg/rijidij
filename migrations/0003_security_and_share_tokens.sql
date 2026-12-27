-- Migration 0003: Login rate limiting (Codex P2) + Personal Vault Share Tokens (iPhone Shortcuts / Email Worker)
-- Apply locally:  npm run db:migrate:local
-- Apply remotely: npx cf d1 migrations apply 65c510ab-0731-4be7-8153-197a3f6e304c

CREATE TABLE IF NOT EXISTS login_attempts (
  key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  window_start INTEGER NOT NULL,
  locked_until INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS vault_tokens (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_used_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_vault_tokens_hash ON vault_tokens (token_hash);
