require('dotenv').config();
const db = require('./src/config/database');

// All columns that might be missing — safe with IF NOT EXISTS logic
const FIXES = [
  // maintenance_schedules — status column
  `ALTER TABLE maintenance_schedules
     ADD COLUMN IF NOT EXISTS status VARCHAR(30) DEFAULT 'Active'`,

  // requests table — columns added by workflow feature

  `ALTER TABLE requests
     ADD COLUMN IF NOT EXISTS department_id     UUID REFERENCES departments(id),
     ADD COLUMN IF NOT EXISTS forwarded_to_user UUID REFERENCES users(id),
     ADD COLUMN IF NOT EXISTS forwarded_to      VARCHAR(60),
     ADD COLUMN IF NOT EXISTS current_stage     VARCHAR(60) DEFAULT 'pending_approval',
     ADD COLUMN IF NOT EXISTS cc_emails         TEXT,
     ADD COLUMN IF NOT EXISTS rejection_reason  TEXT,
     ADD COLUMN IF NOT EXISTS resolution_note   TEXT,
     ADD COLUMN IF NOT EXISTS resolved_at       TIMESTAMP`,

  // documents table
  `ALTER TABLE documents
     ADD COLUMN IF NOT EXISTS download_count  INT DEFAULT 0,
     ADD COLUMN IF NOT EXISTS is_active       BOOLEAN DEFAULT true`,

  // maintenance_checklists
  `ALTER TABLE maintenance_checklists
     ADD COLUMN IF NOT EXISTS description VARCHAR(500),
     ADD COLUMN IF NOT EXISTS category    VARCHAR(60) DEFAULT 'General'`,

  // checklist_items sort_order
  `ALTER TABLE checklist_items
     ADD COLUMN IF NOT EXISTS sort_order INT DEFAULT 0`,
];

async function run() {
  console.log('\n══════════════════════════════════════════════');
  console.log('  FIXING MISSING COLUMNS');
  console.log('══════════════════════════════════════════════\n');

  await db.raw('SELECT 1');
  console.log('✅ Connected\n');

  for (const sql of FIXES) {
    const tableName = sql.match(/ALTER TABLE (\w+)/)?.[1] || '?';
    try {
      await db.raw(sql);
      console.log(`✅  ${tableName} — columns ensured`);
    } catch (e) {
      console.log(`❌  ${tableName} — ${e.message}`);
    }
  }

  console.log('\n══════════════════════════════════════════════');
  console.log('✅ Done! Reload your browser now.\n');
  console.log('══════════════════════════════════════════════\n');

  await db.destroy();
}

run().catch(e => { console.error(e.message); process.exit(1); });
