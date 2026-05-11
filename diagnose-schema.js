require('dotenv').config();
const db = require('./src/config/database');

async function diagnose() {
  const tables = ['users', 'assets', 'factories', 'departments', 'requests', 'maintenance_schedules', 'work_orders', 'documents'];
  for (const t of tables) {
    try {
      const r = await db.raw(`
        SELECT column_name, data_type, udt_name
        FROM information_schema.columns
        WHERE table_name = ? AND column_name = 'id'
      `, [t]);
      const row = r.rows[0];
      if (row) console.log(`${t}.id => ${row.data_type} (${row.udt_name})`);
      else console.log(`${t} => table not found or no id column`);
    } catch(e) { console.log(`${t} => ERROR: ${e.message}`); }
  }
  await db.destroy();
}
diagnose();
