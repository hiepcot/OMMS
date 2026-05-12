/**
 * Migration Runner — The Kinetic Vault v2.0
 * Runs all SQL migration files in order (001 → latest)
 *
 * Usage:
 *   npm run migrate         — Run all migrations
 *   npm run migrate -- 004  — Run specific migration
 */

const fs = require('fs');
const path = require('path');
const db = require('./database');

const MIGRATIONS_DIR = path.join(__dirname, '../../migrations');

// All migration files in order
const MIGRATION_FILES = [
  '001_initial_schema.sql',
  '002_seed_data.sql',
  '003_asset_transactions.sql',
  '004_email_config.sql',
  '005_performance_and_qr.sql',
  '006_factory_mms_foundation.sql',
  '007_ldap_auth.sql',
  '008_multi_factory.sql',
  '009_update_roles.sql',
  '010_request_workflow.sql',
  '011_documents_and_employees.sql',
  '012_maintenance.sql',
  '013_fix_department_approver.sql',
  '014_maintenance_upgrade.sql',
  '015_combined_fix.sql',
  '016_onboarding_completion.sql',
  '017_staff_roster.sql',
  '018_offboarding.sql',
  '019_budget_forecast.sql',
  '020_enterprise_schema_fix.sql',
];

async function runMigration(filename) {
  const filepath = path.join(MIGRATIONS_DIR, filename);
  if (!fs.existsSync(filepath)) {
    console.log(`⚠️  File not found, skipping: ${filename}`);
    return;
  }
  const sql = fs.readFileSync(filepath, 'utf8');
  try {
    await db.raw(sql);
    console.log(`✅ Migration completed: ${filename}`);
  } catch (err) {
    if (err.message.includes('already exists') || err.message.includes('duplicate')) {
      console.log(`⚠️  Already applied (skipping): ${filename}`);
    } else {
      throw new Error(`Migration failed [${filename}]: ${err.message}`);
    }
  }
}

async function main() {
  const targetFile = process.argv[2]; // e.g. "004"

  console.log('\n🗄️  The Kinetic Vault — Database Migration Runner');
  console.log('─'.repeat(50));

  try {
    if (targetFile) {
      // Run specific migration by number prefix
      const file = MIGRATION_FILES.find(f => f.startsWith(targetFile));
      if (!file) {
        console.error(`❌ No migration found starting with: ${targetFile}`);
        console.log('Available:', MIGRATION_FILES.join(', '));
        process.exit(1);
      }
      await runMigration(file);
    } else {
      // Run all in sequence
      for (const file of MIGRATION_FILES) {
        await runMigration(file);
      }
    }
    console.log('\n✅ All migrations completed successfully\n');
  } catch (err) {
    console.error('\n❌ Migration error:', err.message);
    process.exit(1);
  }

  process.exit(0);
}

main();
