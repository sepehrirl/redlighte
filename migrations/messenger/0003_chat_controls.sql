CREATE TABLE IF NOT EXISTS message_replies (
 message_id TEXT PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
 reply_to_message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS pinned_messages (
 conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
 message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
 pinned_by TEXT NOT NULL,
 pinned_at INTEGER NOT NULL,
 PRIMARY KEY(conversation_id,message_id)
);
CREATE TABLE IF NOT EXISTS conversation_user_settings (
 conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
 user_id TEXT NOT NULL,
 archived INTEGER NOT NULL DEFAULT 0,
 muted INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(conversation_id,user_id)
);