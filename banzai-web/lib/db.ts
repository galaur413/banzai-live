import Database from 'better-sqlite3';
import path from 'path';

const dbPath = path.join(process.cwd(), 'banzai.db');
const db = new Database(dbPath);

// Initialize the database with the reports table
db.exec(`
  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    status TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    timestamp INTEGER NOT NULL,
    user_id TEXT,
    photo_url TEXT,
    confidence REAL DEFAULT 1.0,
    ai_wet_detected INTEGER DEFAULT 0,
    ai_labels TEXT,
    reason TEXT
  )
`);

// Migration: Check if new columns exist, if not add them
try {
  const columns = db.prepare("PRAGMA table_info(reports)").all() as any[];
  const hasAiWet = columns.some(c => c.name === 'ai_wet_detected');
  const hasReason = columns.some(c => c.name === 'reason');
  
  if (!hasAiWet) {
    console.log("Migrating database: Adding AI columns...");
    db.exec("ALTER TABLE reports ADD COLUMN ai_wet_detected INTEGER DEFAULT 0");
    db.exec("ALTER TABLE reports ADD COLUMN ai_labels TEXT");
  }

  if (!hasReason) {
    console.log("Migrating database: Adding reason column...");
    db.exec("ALTER TABLE reports ADD COLUMN reason TEXT");
  }
} catch (err) {
  console.error("Migration failed:", err);
}

export default db;
