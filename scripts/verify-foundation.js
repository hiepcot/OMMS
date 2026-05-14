require('dotenv').config();

const fs = require('fs');
const path = require('path');
const db = require('../src/config/database');

const MIGRATIONS_DIR = path.join(__dirname, '../migrations');

const REQUIRED_TABLES = [
  'factories',
  'users',
  'employees',
  'staff_roster',
  'departments',
  'locations',
  'assets',
  'asset_assignments',
  'asset_categories',
  'items',
  'requests',
  'employee_requests',
  'license_assignments',
  'stock_transactions',
  'inventory_balances',
  'notification_delivery_log',
  'audit_logs',
];

const REQUIRED_COLUMNS = {
  users: ['id', 'email', 'role', 'employee_id', 'factory_id'],
  employees: ['id', 'full_name', 'email', 'status', 'factory_id'],
  staff_roster: ['id', 'employee_id', 'user_id', 'personnel_asset_id', 'factory_id'],
  assets: [
    'id',
    'asset_tag',
    'assigned_user_id',
    'is_personnel',
    'employee_email',
    'item_type',
    'quantity_on_hand',
    'factory_id',
    'item_id',
    'serial_number',
    'model',
    'purchase_date',
    'lifecycle_status',
  ],
  items: ['id', 'factory_id', 'item_code', 'name', 'item_type', 'unit', 'category_id', 'reorder_point', 'status'],
  asset_assignments: [
    'id',
    'asset_id',
    'employee_id',
    'user_id',
    'status',
    'factory_id',
    'handover_document_url',
    'handover_confirmed_at',
    'handover_confirmed_by',
  ],
  license_assignments: ['id', 'license_id', 'employee_id', 'user_id', 'status', 'factory_id'],
  stock_transactions: ['id', 'item_id', 'factory_id', 'transaction_type', 'quantity', 'quantity_before', 'quantity_after'],
  inventory_balances: ['id', 'factory_id', 'stock_item_id', 'catalog_item_id', 'location_id', 'quantity_on_hand'],
  notification_delivery_log: ['id', 'channel', 'recipient', 'subject', 'status', 'attempts', 'payload'],
  audit_logs: ['id', 'action', 'entity_type', 'entity_id', 'user_id', 'factory_id'],
};

const results = [];

function record(status, name, details = '') {
  results.push({ status, name, details });
  const label = status.padEnd(4);
  console.log(`[${label}] ${name}${details ? ` - ${details}` : ''}`);
}

async function tableExists(table) {
  const row = await db('information_schema.tables')
    .where({ table_schema: 'public', table_name: table })
    .first('table_name');
  return Boolean(row);
}

async function columnExists(table, column) {
  const row = await db('information_schema.columns')
    .where({ table_schema: 'public', table_name: table, column_name: column })
    .first('column_name');
  return Boolean(row);
}

async function countRaw(sql, bindings = []) {
  const result = await db.raw(sql, bindings);
  return Number(result.rows[0].count);
}

async function existsRaw(sql, bindings = []) {
  const result = await db.raw(sql, bindings);
  return Boolean(result.rows[0]?.exists);
}

async function checkCount(name, sql, bindings = [], severity = 'FAIL') {
  const count = await countRaw(sql, bindings);
  if (count === 0) {
    record('PASS', name);
  } else {
    record(severity, name, `${count} row(s)`);
  }
}

async function checkExists(name, sql, bindings = []) {
  const exists = await existsRaw(sql, bindings);
  if (exists) {
    record('PASS', name);
  } else {
    record('FAIL', name, 'missing');
  }
}

function getMigrationFiles() {
  return fs.readdirSync(MIGRATIONS_DIR)
    .filter(file => /^\d+_.+\.sql$/i.test(file))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

function duplicateMigrationPrefixes(files) {
  const prefixes = new Map();
  files.forEach((file) => {
    const prefix = file.split('_')[0];
    prefixes.set(prefix, [...(prefixes.get(prefix) || []), file]);
  });

  return [...prefixes.entries()].filter(([, names]) => names.length > 1);
}

async function checkMigrations() {
  const files = getMigrationFiles();
  record('PASS', 'SQL migration files discovered', `${files.length} file(s)`);

  const duplicates = duplicateMigrationPrefixes(files);
  if (duplicates.length === 0) {
    record('PASS', 'Migration numeric prefixes are unique');
  } else {
    const details = duplicates.map(([prefix, names]) => `${prefix}: ${names.join(', ')}`).join('; ');
    record('WARN', 'Duplicate migration numeric prefixes', details);
  }
}

async function checkSchema() {
  for (const table of REQUIRED_TABLES) {
    if (await tableExists(table)) {
      record('PASS', `Table exists: ${table}`);
    } else {
      record('FAIL', `Table exists: ${table}`, 'missing');
    }
  }

  for (const [table, columns] of Object.entries(REQUIRED_COLUMNS)) {
    if (!(await tableExists(table))) continue;

    for (const column of columns) {
      if (await columnExists(table, column)) {
        record('PASS', `Column exists: ${table}.${column}`);
      } else {
        record('FAIL', `Column exists: ${table}.${column}`, 'missing');
      }
    }
  }
}

async function checkDataIntegrity() {
  await checkCount(
    'Users linked to employees stay inside the same factory',
    `
      SELECT COUNT(*)::int AS count
      FROM users u
      JOIN employees e ON e.id = u.employee_id
      WHERE u.factory_id IS DISTINCT FROM e.factory_id
    `
  );

  await checkCount(
    'Staff roster employee links stay inside the same factory',
    `
      SELECT COUNT(*)::int AS count
      FROM staff_roster sr
      JOIN employees e ON e.id = sr.employee_id
      WHERE sr.factory_id IS DISTINCT FROM e.factory_id
        AND sr.deleted_at IS NULL
    `
  );

  await checkCount(
    'No active duplicate asset assignments',
    `
      SELECT COUNT(*)::int AS count
      FROM (
        SELECT asset_id
        FROM asset_assignments
        WHERE status = 'Active' AND returned_at IS NULL
        GROUP BY asset_id
        HAVING COUNT(*) > 1
      ) duplicates
    `
  );

  await checkCount(
    'Active asset assignments match asset factory',
    `
      SELECT COUNT(*)::int AS count
      FROM asset_assignments aa
      JOIN assets a ON a.id = aa.asset_id
      WHERE aa.status = 'Active'
        AND aa.returned_at IS NULL
        AND aa.factory_id IS DISTINCT FROM a.factory_id
    `
  );

  await checkCount(
    'Active asset assignments match employee factory',
    `
      SELECT COUNT(*)::int AS count
      FROM asset_assignments aa
      JOIN employees e ON e.id = aa.employee_id
      WHERE aa.status = 'Active'
        AND aa.returned_at IS NULL
        AND aa.factory_id IS DISTINCT FROM e.factory_id
    `
  );

  await checkCount(
    'Legacy assigned assets have active assignment records',
    `
      SELECT COUNT(*)::int AS count
      FROM assets a
      WHERE a.assigned_user_id IS NOT NULL
        AND a.deleted_at IS NULL
        AND COALESCE(a.is_personnel, false) = false
        AND NOT EXISTS (
          SELECT 1
          FROM asset_assignments aa
          WHERE aa.asset_id = a.id
            AND aa.status = 'Active'
            AND aa.returned_at IS NULL
        )
    `
  );

  await checkCount(
    'Active license assignments match license factory',
    `
      SELECT COUNT(*)::int AS count
      FROM license_assignments la
      JOIN assets a ON a.id = la.license_id
      WHERE la.status = 'Active'
        AND la.revoked_at IS NULL
        AND la.factory_id IS DISTINCT FROM a.factory_id
    `
  );

  await checkCount(
    'Active license assignments match employee factory',
    `
      SELECT COUNT(*)::int AS count
      FROM license_assignments la
      JOIN employees e ON e.id = la.employee_id
      WHERE la.status = 'Active'
        AND la.revoked_at IS NULL
        AND la.factory_id IS DISTINCT FROM e.factory_id
    `
  );

  await checkCount(
    'Stock transactions reference existing items',
    `
      SELECT COUNT(*)::int AS count
      FROM stock_transactions st
      LEFT JOIN assets a ON a.id = st.item_id
      WHERE a.id IS NULL
    `
  );

  await checkCount(
    'Stock item quantity matches latest transaction balance',
    `
      WITH latest AS (
        SELECT DISTINCT ON (item_id)
          item_id,
          quantity_after
        FROM stock_transactions
        ORDER BY item_id, transaction_date DESC, created_at DESC
      )
      SELECT COUNT(*)::int AS count
      FROM latest l
      JOIN assets a ON a.id = l.item_id
      WHERE COALESCE(a.quantity_on_hand, 0)::numeric <> COALESCE(l.quantity_after, 0)::numeric
    `
  );

  await checkCount(
    'Inventory balances match stock item quantity',
    `
      SELECT COUNT(*)::int AS count
      FROM assets a
      LEFT JOIN (
        SELECT stock_item_id, SUM(quantity_on_hand)::numeric AS quantity_on_hand
        FROM inventory_balances
        GROUP BY stock_item_id
      ) b ON b.stock_item_id = a.id
      WHERE a.deleted_at IS NULL
        AND a.item_type IN ('consumable', 'spare_part', 'raw_material', 'material', 'tool')
        AND COALESCE(a.quantity_on_hand, 0)::numeric <> COALESCE(b.quantity_on_hand, 0)::numeric
    `
  );

  await checkCount(
    'Stock items with quantity but no transaction history',
    `
      SELECT COUNT(*)::int AS count
      FROM assets a
      WHERE a.deleted_at IS NULL
        AND a.item_type IN ('consumable', 'spare_part', 'raw_material', 'tool')
        AND COALESCE(a.quantity_on_hand, 0)::numeric <> 0
        AND NOT EXISTS (
          SELECT 1
          FROM stock_transactions st
          WHERE st.item_id = a.id
        )
    `,
    [],
    'WARN'
  );

  await checkCount(
    'Factory-scoped core records have factory_id',
    `
      SELECT (
        (SELECT COUNT(*) FROM users WHERE factory_id IS NULL)
        + (SELECT COUNT(*) FROM employees WHERE factory_id IS NULL AND deleted_at IS NULL)
        + (SELECT COUNT(*) FROM staff_roster WHERE factory_id IS NULL AND deleted_at IS NULL)
        + (SELECT COUNT(*) FROM assets WHERE factory_id IS NULL AND deleted_at IS NULL)
        + (SELECT COUNT(*) FROM asset_assignments WHERE factory_id IS NULL)
        + (SELECT COUNT(*) FROM license_assignments WHERE factory_id IS NULL)
      )::int AS count
    `
  );

  await checkCount(
    'Assigned physical assets have assigned lifecycle',
    `
      SELECT COUNT(*)::int AS count
      FROM assets
      WHERE deleted_at IS NULL
        AND COALESCE(is_personnel, false) = false
        AND assigned_user_id IS NOT NULL
        AND lifecycle_status IS DISTINCT FROM 'assigned'
    `
  );
}

async function checkPhase1Hardening() {
  await checkExists(
    'Asset assignment factory trigger exists',
    `
      SELECT EXISTS (
        SELECT 1
        FROM pg_trigger
        WHERE tgname = 'trg_asset_assignment_factory'
          AND NOT tgisinternal
      ) AS exists
    `
  );

  await checkExists(
    'License assignment factory trigger exists',
    `
      SELECT EXISTS (
        SELECT 1
        FROM pg_trigger
        WHERE tgname = 'trg_license_assignment_factory'
          AND NOT tgisinternal
      ) AS exists
    `
  );

  await checkExists(
    'Assets factory/status index exists',
    `
      SELECT EXISTS (
        SELECT 1
        FROM pg_indexes
        WHERE schemaname = 'public'
          AND indexname = 'idx_assets_factory_status'
      ) AS exists
    `
  );

  await checkExists(
    'Requests factory/status/stage index exists',
    `
      SELECT EXISTS (
        SELECT 1
        FROM pg_indexes
        WHERE schemaname = 'public'
          AND indexname = 'idx_requests_factory_status_stage'
      ) AS exists
    `
  );
}

async function main() {
  console.log('\nFoundation verification');
  console.log('--------------------------------------------------');

  try {
    await db.raw('SELECT 1');
    record('PASS', 'Database connection');

    await checkMigrations();
    await checkSchema();
    await checkDataIntegrity();
    await checkPhase1Hardening();

    const failed = results.filter(result => result.status === 'FAIL').length;
    const warned = results.filter(result => result.status === 'WARN').length;

    console.log('--------------------------------------------------');
    console.log(`Summary: ${failed} failure(s), ${warned} warning(s), ${results.length} check(s)`);

    process.exit(failed > 0 ? 1 : 0);
  } catch (err) {
    console.error('Verification error:', err.message);
    process.exit(1);
  } finally {
    await db.destroy();
  }
}

main();
