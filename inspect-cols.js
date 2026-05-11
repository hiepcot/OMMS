require('dotenv').config();
const db = require('./src/config/database');

async function run() {
  await db.raw('SELECT 1');

  // Check assets column name: tag or asset_tag?
  const assetCols = await db.raw(`
    SELECT column_name FROM information_schema.columns
    WHERE table_name = 'assets' AND column_name IN ('tag','asset_tag','name')
    ORDER BY column_name
  `);
  console.log('\n📋 assets columns (tag check):');
  assetCols.rows.forEach(r => console.log('  ', r.column_name));

  // Check maintenance_schedules columns
  const schedCols = await db.raw(`
    SELECT column_name FROM information_schema.columns
    WHERE table_name = 'maintenance_schedules'
    ORDER BY column_name
  `);
  console.log('\n📋 maintenance_schedules columns:');
  schedCols.rows.forEach(r => console.log('  ', r.column_name));

  // Check work_orders columns
  const woCols = await db.raw(`
    SELECT column_name FROM information_schema.columns
    WHERE table_name = 'work_orders'
    ORDER BY column_name
  `);
  console.log('\n📋 work_orders columns:');
  woCols.rows.forEach(r => console.log('  ', r.column_name));

  await db.destroy();
}
run().catch(e => { console.error(e.message); process.exit(1); });
