require('dotenv').config({ path: '.env.local' });
const { Pool } = require('pg');
const fs = require('fs');

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL_UNPOOLED,
  ssl: { rejectUnauthorized: false }
});

const migrationSQL = fs.readFileSync('./drizzle/0010_married_azazel.sql', 'utf-8');
const statements = migrationSQL.split('--> statement-breakpoint').filter(s => s.trim());

async function run() {
  for (const stmt of statements) {
    if (stmt.trim()) {
      try {
        await pool.query(stmt);
        console.log('Executed:', stmt.trim().substring(0, 60) + '...');
      } catch (e) {
        // Check if it's a "already exists" error
        if (e.message.includes('already exists') || e.message.includes('duplicate')) {
          console.log('Skipped (already exists):', stmt.trim().substring(0, 60) + '...');
        } else {
          console.error('Error:', e.message);
          console.error('Statement:', stmt.trim().substring(0, 200));
        }
      }
    }
  }
  await pool.end();
  console.log('Done');
}

run().catch(console.error);