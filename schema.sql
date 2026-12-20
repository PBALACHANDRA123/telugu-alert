-- Telugu Alert — D1 schema (idempotent)
CREATE TABLE IF NOT EXISTS notifications (
  id           TEXT PRIMARY KEY,
  title_te     TEXT NOT NULL,
  org          TEXT NOT NULL,
  category     TEXT NOT NULL CHECK (category IN ('job','exam','result','scholarship')),
  state        TEXT NOT NULL CHECK (state IN ('AP','TS','central')),
  posts        INTEGER,
  line1_te     TEXT NOT NULL,   -- ఎవరు దరఖాస్తు చేయవచ్చు
  line2_te     TEXT NOT NULL,   -- చివరి తేదీ
  line3_te     TEXT NOT NULL,   -- ఫీజు, పత్రాలు
  deadline     TEXT,            -- YYYY-MM-DD (IST)
  status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','upcoming','closed')),
  notice_no    TEXT,
  source_name  TEXT NOT NULL,
  source_url   TEXT NOT NULL,
  verified_on  TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_notif_deadline ON notifications(status, deadline);
CREATE INDEX IF NOT EXISTS idx_notif_filters  ON notifications(category, state);

CREATE TABLE IF NOT EXISTS reminder_log (
  notification_id TEXT NOT NULL,
  channel         TEXT NOT NULL,
  day             TEXT NOT NULL,
  sent_at         TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (notification_id, channel, day)
);

CREATE TABLE IF NOT EXISTS push_subs (
  id         TEXT PRIMARY KEY,
  endpoint   TEXT NOT NULL UNIQUE,
  p256dh     TEXT,
  auth       TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
