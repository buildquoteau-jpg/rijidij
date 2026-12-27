-- Southwest Story D1 Database Schema (SQLite)
-- Apply locally:  npx cf d1 migrations apply rijidij-db --local
-- Apply remotely: npx cf d1 migrations apply <DATABASE_ID>

CREATE TABLE IF NOT EXISTS owners (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bore_readings (
  id TEXT PRIMARY KEY,
  year INTEGER NOT NULL,
  month TEXT NOT NULL,
  depth TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_bore_readings_year ON bore_readings (year DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS harvest_records (
  id TEXT PRIMARY KEY,
  year INTEGER NOT NULL,
  month TEXT NOT NULL,
  produce TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_harvest_records_year ON harvest_records (year DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS sightings (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  species TEXT NOT NULL,
  note TEXT,
  threatened INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sightings_date ON sightings (date DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS calendar_events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  type TEXT NOT NULL,
  note TEXT,
  recurring TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_calendar_events_date ON calendar_events (date ASC, created_at ASC);

CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY,
  r2_key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL DEFAULT 'image/jpeg',
  caption TEXT,
  photo_date TEXT,
  category TEXT,
  page TEXT NOT NULL,
  is_private INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_photos_page_date ON photos (page, photo_date DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS page_content (
  id TEXT PRIMARY KEY,
  page TEXT NOT NULL UNIQUE,
  content TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS timeline_events (
  id TEXT PRIMARY KEY,
  chapter TEXT NOT NULL,
  year INTEGER,
  description TEXT NOT NULL,
  significant INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_timeline_events_year ON timeline_events (year ASC, created_at ASC);
