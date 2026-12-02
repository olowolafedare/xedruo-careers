require('dotenv').config({ path: '.env.local' });
const { Pool } = require('pg');
const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function main() {
  try {
    const tables = await pool.query(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE 'hireuo_%' ORDER BY table_name`);
    console.log('Tables:', tables.rows.map(r => r.table_name));
    const columns = await pool.query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'hireuo_candidate_profiles' AND column_name = 'profile_picture_key'`);
    console.log('profile_picture_key column exists:', columns.rows.length > 0);
    const enums = await pool.query(`SELECT typname FROM pg_type WHERE typname IN ('job_submission_source', 'job_submission_status')`);
    console.log('Enums:', enums.rows.map(r => r.typname));
    const migrations = await pool.query(`SELECT * FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 5`).catch(() => ({ rows: [] }));
    console.log('Recent migrations:', migrations.rows);
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    await pool.end();
  }
}
main();