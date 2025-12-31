import { Pool } from 'pg';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false // Required for Supabase/Vercel
  }
});

// Initialize the database with the reports table
const initDb = async () => {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS reports (
        id SERIAL PRIMARY KEY,
        status TEXT NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        timestamp BIGINT NOT NULL,
        user_id TEXT,
        photo_url TEXT,
        confidence REAL DEFAULT 1.0,
        ai_wet_detected INTEGER DEFAULT 0,
        ai_labels TEXT,
        reason TEXT
      );

      -- Enable RLS
      ALTER TABLE reports ENABLE ROW LEVEL SECURITY;

      -- Create policy to allow anyone to read reports
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_policies WHERE tablename = 'reports' AND policyname = 'Allow public read access'
        ) THEN
          CREATE POLICY "Allow public read access" ON reports FOR SELECT USING (true);
        END IF;
      END
      $$;
    `);
    
    // Check/Migrate Columns if needed (Postgres specific)
    // Note: In production, use proper migrations. For prototype, we check loosely.
    // This part is skipped to keep it simple and reliable for now. 
    // The CREATE IF NOT EXISTS handles the base case.
  } catch (err) {
    console.error("DB Init Error:", err);
  } finally {
    client.release();
  }
};

// Run init on start (serverless warning: this might run multiple times, which is fine for IF NOT EXISTS)
initDb();

export default pool;