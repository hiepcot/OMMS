require('dotenv').config();
const db = require('./src/config/database');

// Columns required by each route
const REQUIRED_COLUMNS = {
  requests: [
    'department_id','forwarded_to_user','forwarded_to',
    'current_stage','cc_emails','rejection_reason','resolution_note','resolved_at'
  ],
  documents: ['download_count','is_active'],
  maintenance_schedules: ['asset_id','frequency_days','next_run_date','status'],
  work_orders: ['asset_id','assigned_to','status','priority','cost'],
  incidents: ['asset_id','severity','status','assigned_to','downtime_minutes'],
  maintenance_checklists: ['title','category','factory_id','created_by'],
  checklist_items: ['checklist_id','label','sort_order'],
  employee_requests: ['factory_id','requested_by','software_requirements','status'],
};

async function run() {
  console.log('\n══════════════════════════════════════════════');
  console.log('  COLUMN HEALTH CHECK');
  console.log('══════════════════════════════════════════════\n');

  await db.raw('SELECT 1');
  console.log('✅ Connected\n');

  let allOk = true;
  const fixes = [];

  for (const [table, cols] of Object.entries(REQUIRED_COLUMNS)) {
    console.log(`📋 ${table}:`);
    for (const col of cols) {
      const r = await db.raw(`
        SELECT column_name FROM information_schema.columns
        WHERE table_name = ? AND column_name = ?
      `, [table, col]);
      if (r.rows.length > 0) {
        console.log(`   ✅  ${col}`);
      } else {
        console.log(`   ❌  ${col}  ← MISSING`);
        allOk = false;
        fixes.push({ table, col });
      }
    }
    console.log();
  }

  if (fixes.length > 0) {
    console.log('══════════════════════════════════════════════');
    console.log('⚠️  Missing columns found. Run: node fix-columns.js');
    console.log('══════════════════════════════════════════════\n');
  } else {
    console.log('══════════════════════════════════════════════');
    console.log('🎉 All columns OK!\n');
    console.log('If errors still appear in UI:');
    console.log('  → Open browser DevTools F12 → Network tab');
    console.log('  → Reload page, click failed red requests');
    console.log('  → Share the API URL + response body\n');
    console.log('══════════════════════════════════════════════\n');
  }

  await db.destroy();
}

run().catch(e => { console.error(e.message); process.exit(1); });
