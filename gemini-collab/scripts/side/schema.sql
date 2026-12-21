-- Dedicated channel metadata. Orca's runs and messages store the actual dialogue.
CREATE TABLE IF NOT EXISTS spaces (
  id TEXT PRIMARY KEY, root TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  origin TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 1000,
  slug TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT 'peer',
  depth INTEGER NOT NULL DEFAULT 2, confirm INTEGER NOT NULL DEFAULT 0,
  brief TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY, project TEXT NOT NULL, thread TEXT NOT NULL,
  title TEXT NOT NULL, lead TEXT NOT NULL DEFAULT '', effort TEXT NOT NULL DEFAULT '',
  touched REAL NOT NULL, UNIQUE(project,thread)
);
CREATE TABLE IF NOT EXISTS turns_v2 (
  id TEXT PRIMARY KEY, room TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '',
  agent TEXT NOT NULL, model TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL, state TEXT NOT NULL, attachments TEXT NOT NULL DEFAULT '[]',
  depth INTEGER NOT NULL DEFAULT 0, sent TEXT NOT NULL DEFAULT '', partial TEXT NOT NULL DEFAULT '',
  error TEXT NOT NULL DEFAULT '', created REAL NOT NULL, started REAL, finished REAL,
  reviewed INTEGER NOT NULL DEFAULT 0, handoff INTEGER NOT NULL DEFAULT 0,
  actual TEXT NOT NULL DEFAULT '', usage TEXT NOT NULL DEFAULT '{}', rev INTEGER NOT NULL DEFAULT 1
);
-- Keep 3.2 turns intact. Preserve the original role setting and any one-turn constraint.
CREATE TABLE IF NOT EXISTS turn_plans (
  turn TEXT PRIMARY KEY, choice TEXT NOT NULL, boundary TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS room_turn ON turns_v2(room,created);
CREATE UNIQUE INDEX IF NOT EXISTS one_turn ON turns_v2(room)
  WHERE state IN ('pending','running','stopping');
-- Keep frequent answer writes separate from the much larger request and attachments.
-- The transaction that finishes a turn also consumes its chunks.
CREATE TABLE IF NOT EXISTS answer_chunks (
  room TEXT NOT NULL, turn TEXT NOT NULL, seq INTEGER NOT NULL,
  delta TEXT NOT NULL, actual TEXT NOT NULL, PRIMARY KEY(room,turn,seq)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS side_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- Optimistic revisions prevent an inactive tab from overwriting another draft.
CREATE TABLE IF NOT EXISTS drafts_v3 (
  room TEXT PRIMARY KEY, revision TEXT NOT NULL, changed REAL NOT NULL, payload TEXT NOT NULL
);
-- Incoming selections can arrive while another window is typing a question.
CREATE TABLE IF NOT EXISTS draft_quotes (
  room TEXT PRIMARY KEY, revision TEXT NOT NULL, changed REAL NOT NULL, payload TEXT NOT NULL
);
-- A shared project direction contains only deliberately published text.
CREATE TABLE IF NOT EXISTS project_direction (
  project TEXT PRIMARY KEY, goal TEXT NOT NULL DEFAULT '', milestone TEXT NOT NULL DEFAULT '',
  revision TEXT NOT NULL, updated REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS work_steps (
  id TEXT PRIMARY KEY, room TEXT NOT NULL, number INTEGER NOT NULL, title TEXT NOT NULL,
  criterion TEXT NOT NULL, checkpoint TEXT NOT NULL DEFAULT '', result TEXT NOT NULL DEFAULT '',
  share INTEGER NOT NULL, author TEXT NOT NULL, updated REAL NOT NULL, closed REAL,
  revision TEXT NOT NULL, UNIQUE(room,number)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_current_step ON work_steps(room) WHERE closed IS NULL;
-- Existing turns retain their legacy context. Assign each new turn once, including reviews.
CREATE TABLE IF NOT EXISTS turn_scope (
  turn TEXT PRIMARY KEY, scope TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS scope_turn ON turn_scope(scope,turn);
CREATE INDEX IF NOT EXISTS message_lookup ON messages(run_id,thread_id,type);
CREATE INDEX IF NOT EXISTS review_lookup ON turns_v2(room,ref,created);
