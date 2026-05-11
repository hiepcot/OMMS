require('dotenv').config();
const db = require('./src/config/database');

const REQUIRED_TABLES = [
  'users', 'factories', 'assets', 'departments', 'requests',
  'documents', 'employee_requests',
  'maintenance_schedules', 'work_orders',
  'incidents', 'wo_comments',
  'maintenance_checklists', 'checklist_items', 'request_workflow'
];

async function run() {
  console.log('\n══════════════════════════════════════════');
  console.log('  THE KINETIC VAULT — DB HEALTH CHECK');
  console.log('══════════════════════════════════════════\n');

  try {
    await db.raw('SELECT 1');
    console.log('✅ Database connected\n');
  } catch(e) {
    console.error('❌ Database connection FAILED:', e.message);
    process.exit(1);
  }

  console.log('📋 Table Status:');
  console.log('─────────────────────────────────────────');

  let missing = [];
  for (const table of REQUIRED_TABLES) {
    try {
      const r = await db.raw(`SELECT COUNT(*) as cnt FROM ${table}`);
      console.log(`  ✅  ${table.padEnd(28)} (${r.rows[0].cnt} rows)`);
    } catch(e) {
      console.log(`  ❌  ${table.padEnd(28)} MISSING`);
      missing.push(table);
    }
  }

  console.log('\n══════════════════════════════════════════');
  if (missing.length === 0) {
    console.log('🎉 All tables OK! DB is ready.\n');
    console.log('If you still see errors in the UI:');
    console.log('  → Open browser DevTools (F12) → Console tab');
    console.log('  → Copy the red error messages and share them\n');
  } else {
    console.log(`\n⚠️  ${missing.length} table(s) MISSING:\n`);
    missing.forEach(t => console.log(`     - ${t}`));
    console.log('\n▶ Fix: run this command:\n');
    console.log('     node run-migration-015.js\n');
  }
  console.log('══════════════════════════════════════════\n');

  await db.destroy();
}

run();
