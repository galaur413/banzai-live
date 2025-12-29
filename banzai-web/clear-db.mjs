import pg from 'pg';
import fs from 'fs';
import path from 'path';

const { Pool } = pg;

// Load Environment Variables manually
const envPath = path.resolve('.env.local');
let databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl && fs.existsSync(envPath)) {
  const envConfig = fs.readFileSync(envPath, 'utf-8');
  for (const line of envConfig.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('DATABASE_URL=')) {
      databaseUrl = trimmed.split('=')[1].replace(/^["'](.*)["']$/, '$1');
      break;
    }
  }
}

if (!databaseUrl) {
  console.error("Error: DATABASE_URL not found in .env.local or process.env");
  process.exit(1);
}

const pool = new Pool({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: false }
});

async function clearReports() {
  console.log("Connecting to Supabase...");
  const client = await pool.connect();
  try {
    console.log("Deleting all existing reports...");
    const res = await client.query('DELETE FROM reports');
    console.log(`Success! Deleted ${res.rowCount} reports.`);
    console.log("The database is now clean and ready for launch.");
  } catch (err) {
    console.error("Error clearing database:", err);
  } finally {
    client.release();
    await pool.end();
  }
}

clearReports();
