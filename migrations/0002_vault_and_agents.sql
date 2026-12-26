-- Phase 1 & 2: Smart Property Vault, Contacts, Equipment, and Specialist Agent Memory
-- Apply locally:  npm run db:migrate:local
-- Apply remotely: npx cf d1 migrations apply 65c510ab-0731-4be7-8153-197a3f6e304c

-- Allow timeline events to attach a photo (e.g. family BBQ or milestone shared straight to the timeline)
ALTER TABLE timeline_events ADD COLUMN photo_id TEXT;

CREATE TABLE IF NOT EXISTS vault_items (
  id TEXT PRIMARY KEY,
  r2_key TEXT,
  mime_type TEXT,
  file_name TEXT,
  item_type TEXT NOT NULL DEFAULT 'note', -- photo | quote | invoice | manual | voice_note | document | note
  domain TEXT NOT NULL DEFAULT 'general', -- water | orchard | wildlife | family | land | maps | vault | general
  target_page TEXT NOT NULL DEFAULT 'vault', -- vault | orchard | gallery | our-story | water | wildlife | maps | calendar
  title TEXT NOT NULL,
  summary TEXT,
  raw_text TEXT,
  extracted_json TEXT,
  photo_id TEXT,
  is_private INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'filed', -- inbox | filed | archived
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_vault_items_domain ON vault_items (domain, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vault_items_type ON vault_items (item_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vault_items_page ON vault_items (target_page, created_at DESC);

CREATE TABLE IF NOT EXISTS contacts (
  id TEXT PRIMARY KEY,
  domain TEXT NOT NULL DEFAULT 'general',
  name TEXT NOT NULL,
  business TEXT,
  role TEXT,
  phone TEXT,
  email TEXT,
  notes TEXT,
  source_vault_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_contacts_domain ON contacts (domain, name ASC);

CREATE TABLE IF NOT EXISTS equipment (
  id TEXT PRIMARY KEY,
  domain TEXT NOT NULL DEFAULT 'water',
  name TEXT NOT NULL,
  brand_model TEXT,
  purchased_from TEXT,
  purchase_date TEXT,
  warranty_until TEXT,
  manual_vault_id TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_equipment_domain ON equipment (domain, name ASC);

CREATE TABLE IF NOT EXISTS agent_memories (
  id TEXT PRIMARY KEY,
  domain TEXT NOT NULL DEFAULT 'general',
  category TEXT NOT NULL DEFAULT 'fact', -- fact | maintenance | preference | lesson | contact_note | equipment_note
  fact TEXT NOT NULL,
  source_vault_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_agent_memories_domain ON agent_memories (domain, created_at DESC);

CREATE TABLE IF NOT EXISTS agent_messages (
  id TEXT PRIMARY KEY,
  domain TEXT NOT NULL,
  role TEXT NOT NULL, -- user | assistant
  content TEXT NOT NULL,
  saved_memories_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_agent_messages_domain ON agent_messages (domain, created_at ASC);
