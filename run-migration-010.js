/**
 * Run migration 010 via Node.js (no psql required)
 * Usage: node run-migration-010.js
 */
require('dotenv').config();
const fs   = require('fs');
const path = require('path');

async function main() {
  let db;
  try {
    db = require('./src/config/database');
    await db.raw('SELECT 1');
    console.log('✅ Database connected');
  } catch (err) {
    console.error('❌ Cannot connect to database:', err.message);
    process.exit(1);
  }

  const sql = fs.readFileSync(path.join(__dirname, 'migrations/010_request_workflow.sql'), 'utf8');

  // Split on semicolons, run each statement individually
  const statements = sql
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0 && !s.startsWith('--'));

  let ok = 0, skip = 0;
  for (const stmt of statements) {
    try {
      await db.raw(stmt);
      console.log('  ✓', stmt.substring(0, 80).replace(/\n/g, ' '));
      ok++;
    } catch (err) {
      if (err.message.includes('already exists') || err.message.includes('duplicate column')) {
        console.log('  ⚠ Already exists (skipped):', stmt.substring(0, 60).replace(/\n/g, ' '));
        skip++;
      } else {
        console.error('  ✗ Error:', err.message);
        console.error('    Statement:', stmt.substring(0, 100));
      }
    }
  }

  console.log(`\n✅ Migration done: ${ok} OK, ${skip} skipped`);
  await db.destroy();
}

main();
