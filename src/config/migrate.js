/**
 * Migration runner for The Kinetic Vault.
 *
 * Usage:
 *   npm run migrate
 *   npm run migrate -- 004
 *   npm run migrate -- 021_personnel_assets.sql
 */

const fs = require('fs');
const path = require('path');
const db = require('./database');

const MIGRATIONS_DIR = path.join(__dirname, '../../migrations');
const MIGRATIONS_TABLE = 'schema_migrations';

const MIGRATION_STATUS_PROBES = {
  '001_initial_schema.sql': [
    tableProbe('departments'),
    tableProbe('locations'),
    tableProbe('users'),
    tableProbe('asset_categories'),
    tableProbe('assets'),
    tableProbe('requests'),
    tableProbe('audit_logs'),
    tableProbe('import_sessions'),
    columnProbe('departments', 'manager_id'),
  ],
  '002_seed_data.sql': [
    rowProbe('asset_categories', { name: 'Laptop' }),
    rowProbe('users', { email: 'admin@vault.local' }),
    rowProbe('assets', { asset_tag: 'LT-2024-001' }),
  ],
  '003_asset_transactions.sql': [tableProbe('asset_transactions')],
  '004_email_config.sql': [tableProbe('system_email_config'), tableProbe('email_recipients')],
  '005_performance_and_qr.sql': [
    columnProbe('assets', 'qr_code'),
    columnProbe('assets', 'salvage_value'),
    columnProbe('requests', 'resolved_by'),
  ],
  '006_factory_mms_foundation.sql': [
    columnProbe('assets', 'item_type'),
    tableProbe('vendors'),
    tableProbe('stock_transactions'),
  ],
  '007_ldap_auth.sql': [columnProbe('users', 'ldap_dn'), columnProbe('users', 'ldap_source')],
  '008_multi_factory.sql': [
    tableProbe('factories'),
    columnProbe('users', 'factory_id'),
    columnProbe('assets', 'factory_id'),
    columnProbe('requests', 'factory_id'),
  ],
  '009_update_roles.sql': [columnDefaultProbe('users', 'role', "'User'::character varying")],
  '010_request_workflow.sql': [
    columnProbe('departments', 'superuser_id'),
    columnProbe('requests', 'current_stage'),
    tableProbe('request_workflow'),
  ],
  '011_documents_and_employees.sql': [tableProbe('documents'), tableProbe('employee_requests')],
  '012_maintenance.sql': [tableProbe('maintenance_schedules'), tableProbe('work_orders')],
  '013_fix_department_approver.sql': [
    columnProbe('departments', 'superuser_id'),
    columnProbe('departments', 'superuser_email'),
  ],
  '014_maintenance_upgrade.sql': [
    tableProbe('maintenance_checklists'),
    tableProbe('checklist_executions'),
    tableProbe('incidents'),
    tableProbe('wo_comments'),
  ],
  '015_combined_fix.sql': [
    columnProbe('requests', 'resolution_note'),
    tableProbe('request_workflow'),
    tableProbe('documents'),
    tableProbe('employee_requests'),
    columnProbe('work_orders', 'resolution'),
  ],
  '016_onboarding_completion.sql': [
    columnProbe('employee_requests', 'email'),
    columnProbe('employee_requests', 'provisioned_software'),
    columnProbe('employee_requests', 'system_user_id'),
    columnProbe('employee_requests', 'o365_license_id'),
  ],
  '017_staff_roster.sql': [tableProbe('staff_roster')],
  '018_offboarding.sql': [
    columnProbe('employee_requests', 'type'),
    columnProbe('employee_requests', 'offboard_email'),
    columnProbe('employee_requests', 'last_work_date'),
  ],
  '019_budget_forecast.sql': [
    columnProbe('assets', 'replacement_cost_estimate'),
    tableProbe('budget_forecasts'),
    tableProbe('budget_items'),
  ],
  '020_enterprise_schema_fix.sql': [
    columnProbe('asset_transactions', 'factory_id'),
    columnProbe('maintenance_schedules', 'factory_id'),
    columnProbe('work_orders', 'factory_id'),
    columnProbe('incidents', 'factory_id'),
    indexProbe('idx_asset_txn_factory'),
  ],
  '021_personnel_assets.sql': [
    columnProbe('assets', 'is_personnel'),
    columnProbe('assets', 'employee_email'),
    columnProbe('assets', 'quantity_assigned'),
  ],
  '022_offboarding_hardening.sql': [
    columnProbe('staff_roster', 'user_id'),
    columnProbe('staff_roster', 'personnel_asset_id'),
    columnProbe('employee_requests', 'roster_id'),
  ],
  '023_people_assignments.sql': [
    tableProbe('employees'),
    columnProbe('staff_roster', 'employee_id'),
    columnProbe('users', 'employee_id'),
    tableProbe('asset_assignments'),
    tableProbe('license_assignments'),
  ],
  '024_expand_audit_action_length.sql': [columnLengthProbe('audit_logs', 'action', 100)],
  '025_assignment_consistency_constraints.sql': [
    indexProbe('idx_employees_code_factory_active'),
    indexProbe('idx_assets_tag_factory_active'),
    constraintProbe('employees_factory_id_required'),
    constraintProbe('asset_assignments_factory_id_required'),
  ],
  '026_notification_delivery_log.sql': [tableProbe('notification_delivery_log')],
  '027_phase1_factory_scope_hardening.sql': [
    indexProbe('idx_assets_factory_status'),
    indexProbe('idx_requests_factory_status_stage'),
    triggerProbe('trg_asset_assignment_factory'),
    triggerProbe('trg_license_assignment_factory'),
  ],
  '028_items_catalog.sql': [
    tableProbe('items'),
    columnProbe('assets', 'item_id'),
    indexProbe('idx_assets_item_id'),
  ],
  '029_stock_service_balances.sql': [
    columnProbe('stock_transactions', 'factory_id'),
    columnProbe('stock_transactions', 'request_id'),
    tableProbe('inventory_balances'),
  ],
  '030_asset_normalized_fields.sql': [
    columnProbe('assets', 'serial_number'),
    columnProbe('assets', 'model'),
    columnProbe('assets', 'purchase_date'),
    columnProbe('assets', 'lifecycle_status'),
  ],
  '031_asset_lifecycle_backfill.sql': [columnProbe('assets', 'lifecycle_status')],
  '032_assignment_handover_fields.sql': [
    columnProbe('asset_assignments', 'handover_document_url'),
    columnProbe('asset_assignments', 'handover_confirmed_at'),
    columnProbe('asset_assignments', 'handover_confirmed_by'),
    indexProbe('idx_asset_assignments_handover_pending'),
  ],
  '033_manager_employee_relationship.sql': [
    columnProbe('employees', 'manager_employee_id'),
    columnProbe('employee_requests', 'manager_employee_id'),
    indexProbe('idx_employees_manager_employee'),
    indexProbe('idx_employee_requests_manager_employee'),
  ],
  '034_employee_transfer_fields.sql': [
    columnProbe('employees', 'location_id'),
    columnProbe('employees', 'location_name'),
    indexProbe('idx_employees_location'),
  ],
  '035_license_compliance_normalization.sql': [
    tableProbe('software'),
    tableProbe('license_entitlements'),
    columnProbe('license_assignments', 'entitlement_id'),
    columnProbe('license_assignments', 'software_id'),
    indexProbe('idx_license_entitlements_factory_status'),
  ],
  '036_procurement_workflow.sql': [
    tableProbe('purchase_requests'),
    tableProbe('purchase_orders'),
    tableProbe('goods_receipts'),
    tableProbe('cost_centers'),
    columnProbe('stock_transactions', 'goods_receipt_id'),
    columnProbe('requests', 'purchase_request_id'),
    columnProbe('work_orders', 'request_id'),
  ],
  '037_cmms_operational_hardening.sql': [
    columnProbe('work_orders', 'incident_id'),
    columnProbe('work_orders', 'downtime_minutes'),
    columnProbe('incidents', 'work_order_id'),
    columnProbe('checklist_items', 'item_type'),
    tableProbe('maintenance_part_consumptions'),
    columnProbe('stock_transactions', 'maintenance_work_order_id'),
  ],
  '038_reporting_schedules.sql': [
    tableProbe('report_schedules'),
    indexProbe('idx_report_schedules_factory_active'),
    indexProbe('idx_report_schedules_due'),
  ],
};

function tableProbe(table) {
  return () => objectExists('table', table);
}

function columnProbe(table, column) {
  return () => columnExists(table, column);
}

function columnDefaultProbe(table, column, expectedDefault) {
  return async () => {
    const row = await db('information_schema.columns')
      .where({ table_schema: 'public', table_name: table, column_name: column })
      .first('column_default');

    return row?.column_default === expectedDefault;
  };
}

function columnLengthProbe(table, column, minimumLength) {
  return async () => {
    const row = await db('information_schema.columns')
      .where({ table_schema: 'public', table_name: table, column_name: column })
      .first('character_maximum_length');

    return Number(row?.character_maximum_length || 0) >= minimumLength;
  };
}

function constraintProbe(constraint) {
  return () => objectExists('constraint', constraint);
}

function indexProbe(index) {
  return () => objectExists('index', index);
}

function triggerProbe(trigger) {
  return () => objectExists('trigger', trigger);
}

function rowProbe(table, where) {
  return async () => {
    if (!(await objectExists('table', table))) return false;
    const row = await db(table).where(where).first();
    return Boolean(row);
  };
}

function getMigrationFiles() {
  return fs.readdirSync(MIGRATIONS_DIR)
    .filter(file => /^\d+_.+\.sql$/i.test(file))
    .sort((a, b) => {
      const aPrefix = Number(a.split('_')[0]);
      const bPrefix = Number(b.split('_')[0]);
      if (aPrefix !== bPrefix) return aPrefix - bPrefix;
      return a.localeCompare(b, undefined, { numeric: true });
    });
}

function validateMigrationFiles(migrationFiles) {
  const seen = new Map();
  const duplicates = [];

  for (const file of migrationFiles) {
    const prefix = file.split('_')[0];
    if (seen.has(prefix)) {
      duplicates.push(`${prefix}: ${seen.get(prefix)}, ${file}`);
    } else {
      seen.set(prefix, file);
    }
  }

  if (duplicates.length) {
    throw new Error(`Duplicate migration numbering detected:\n${duplicates.join('\n')}`);
  }
}

async function objectExists(type, name) {
  if (type === 'table') {
    const row = await db('information_schema.tables')
      .where({ table_schema: 'public', table_name: name })
      .first('table_name');
    return Boolean(row);
  }

  if (type === 'constraint') {
    const row = await db('pg_constraint')
      .where({ conname: name })
      .first('conname');
    return Boolean(row);
  }

  if (type === 'index') {
    const row = await db('pg_indexes')
      .where({ schemaname: 'public', indexname: name })
      .first('indexname');
    return Boolean(row);
  }

  if (type === 'trigger') {
    const result = await db.raw(
      'SELECT 1 FROM pg_trigger WHERE tgname = ? AND NOT tgisinternal LIMIT 1',
      [name]
    );
    return Boolean(result.rows[0]);
  }

  return false;
}

async function columnExists(table, column) {
  const row = await db('information_schema.columns')
    .where({ table_schema: 'public', table_name: table, column_name: column })
    .first('column_name');
  return Boolean(row);
}

async function ensureMigrationsTable() {
  const exists = await db.schema.hasTable(MIGRATIONS_TABLE);
  if (exists) return;

  await db.schema.createTable(MIGRATIONS_TABLE, table => {
    table.string('filename').primary();
    table.timestamp('applied_at', { useTz: true }).notNullable().defaultTo(db.fn.now());
  });
}

async function getAppliedMigrations() {
  await ensureMigrationsTable();
  const rows = await db(MIGRATIONS_TABLE).select('filename');
  return new Set(rows.map(row => row.filename));
}

async function isMigrationRepresented(filename) {
  const probes = MIGRATION_STATUS_PROBES[filename];
  if (!probes) return false;

  for (const probe of probes) {
    if (!(await probe())) return false;
  }

  return true;
}

async function getMigrationStatus(migrationFiles) {
  const applied = await getAppliedMigrations();
  const represented = new Set();

  for (const file of migrationFiles) {
    if (!applied.has(file) && await isMigrationRepresented(file)) {
      represented.add(file);
    }
  }

  return { applied, represented };
}

async function recordMigration(filename) {
  await db(MIGRATIONS_TABLE)
    .insert({ filename })
    .onConflict('filename')
    .ignore();
}

async function runMigration(filename) {
  const filepath = path.join(MIGRATIONS_DIR, filename);
  if (!fs.existsSync(filepath)) {
    console.log(`File not found, skipping: ${filename}`);
    return;
  }

  const alreadyApplied = await db(MIGRATIONS_TABLE).where({ filename }).first();
  if (alreadyApplied) {
    console.log(`Already applied, skipping: ${filename}`);
    return;
  }

  if (await isMigrationRepresented(filename)) {
    await recordMigration(filename);
    console.log(`Already represented in database, recorded: ${filename}`);
    return;
  }

  const sql = fs.readFileSync(filepath, 'utf8');
  try {
    await db.transaction(async trx => {
      await trx.raw(sql);
      await trx(MIGRATIONS_TABLE)
        .insert({ filename })
        .onConflict('filename')
        .ignore();
    });
    console.log(`Migration completed: ${filename}`);
  } catch (err) {
    const isAlreadyAppliedError = ['42P07', '42701', '42710'].includes(err.code)
      || err.message.includes('already exists');

    if (isAlreadyAppliedError) {
      await recordMigration(filename);
      console.log(`Already applied outside migration table, recorded: ${filename}`);
    } else {
      throw new Error(`Migration failed [${filename}]: ${err.message}`);
    }
  }
}

async function printMigrationStatus(migrationFiles) {
  const { applied, represented } = await getMigrationStatus(migrationFiles);
  const isDone = file => applied.has(file) || represented.has(file);
  const pending = migrationFiles.filter(file => !isDone(file));

  console.log('\nThe Kinetic Vault - Migration Status');
  console.log('--------------------------------------------------');
  for (const file of migrationFiles) {
    const marker = isDone(file) ? '[x]' : '[ ]';
    const source = represented.has(file) ? ' (represented in DB)' : '';
    console.log(`${marker} ${file}${source}`);
  }
  console.log('--------------------------------------------------');
  console.log(`Applied: ${migrationFiles.length - pending.length}`);
  console.log(`Pending: ${pending.length}`);
  if (represented.size) {
    console.log(`Represented but untracked: ${represented.size}`);
  }
}

async function main() {
  const targetFile = process.argv[2];
  const migrationFiles = getMigrationFiles();
  validateMigrationFiles(migrationFiles);

  console.log('\nThe Kinetic Vault - Database Migration Runner');
  console.log('--------------------------------------------------');

  try {
    const isStatusCheck = targetFile === 'status' || targetFile === '--status';

    if (isStatusCheck) {
      await printMigrationStatus(migrationFiles);
    } else if (targetFile) {
      await ensureMigrationsTable();
      const exactMatch = migrationFiles.find(file => file === targetFile);
      const matches = exactMatch ? [exactMatch] : migrationFiles.filter(file => file.startsWith(targetFile));

      if (matches.length > 1) {
        console.error(`Multiple migrations found starting with: ${targetFile}`);
        console.log('Matches:', matches.join(', '));
        console.log('Use the full filename to avoid ambiguity.');
        process.exit(1);
      }

      const file = matches[0];
      if (!file) {
        console.error(`No migration found for: ${targetFile}`);
        console.log('Available:', migrationFiles.join(', '));
        process.exit(1);
      }

      await runMigration(file);
    } else {
      await ensureMigrationsTable();
      for (const file of migrationFiles) {
        await runMigration(file);
      }
    }

    if (!isStatusCheck) {
      console.log('\nAll migrations completed successfully\n');
    }
  } catch (err) {
    console.error('\nMigration error:', err.message);
    process.exit(1);
  } finally {
    await db.destroy();
  }
}

main();
