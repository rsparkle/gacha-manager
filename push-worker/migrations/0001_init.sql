CREATE TABLE subscriptions (
    id TEXT PRIMARY KEY,
    endpoint TEXT NOT NULL UNIQUE,
    updated_at INTEGER NOT NULL
);

CREATE TABLE reminders (
    subscription_id TEXT NOT NULL,
    fire_at INTEGER NOT NULL,
    PRIMARY KEY (subscription_id, fire_at)
) WITHOUT ROWID;

CREATE INDEX reminders_fire_at ON reminders (fire_at);

CREATE TABLE vapid_tokens (
    origin TEXT PRIMARY KEY,
    token TEXT NOT NULL,
    expires_at INTEGER NOT NULL
);
