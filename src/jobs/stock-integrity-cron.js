const cron = require('node-cron');
const db = require('../config/database');

const STOCK_INTEGRITY_CRON_SCHEDULE = process.env.STOCK_INTEGRITY_CRON_SCHEDULE || '30 7 * * *';
const STOCK_ITEM_TYPES = ['consumable', 'spare_part', 'raw_material', 'material', 'tool'];

async function countBalanceMismatches(factoryId = null) {
  const assets = db('assets as a')
    .whereNull('a.deleted_at')
    .whereIn('a.item_type', STOCK_ITEM_TYPES)
    .modify((query) => {
      if (factoryId) query.where('a.factory_id', factoryId);
    })
    .select('a.id', 'a.quantity_on_hand');

  const [row] = await db
    .from(assets.as('a'))
    .leftJoin(
      db('inventory_balances')
        .select('stock_item_id')
        .sum('quantity_on_hand as quantity_on_hand')
        .groupBy('stock_item_id')
        .as('b'),
      'b.stock_item_id',
      'a.id',
    )
    .whereRaw('COALESCE(a.quantity_on_hand, 0)::numeric <> COALESCE(b.quantity_on_hand, 0)::numeric')
    .count('a.id as count');

  return Number(row.count) || 0;
}

async function countLatestTransactionMismatches(factoryId = null) {
  const assets = db('assets as a')
    .whereNull('a.deleted_at')
    .whereIn('a.item_type', STOCK_ITEM_TYPES)
    .modify((query) => {
      if (factoryId) query.where('a.factory_id', factoryId);
    })
    .select('a.id', 'a.quantity_on_hand');

  const [row] = await db
    .with('latest', qb => {
      qb.select(db.raw('DISTINCT ON (item_id) item_id, quantity_after'))
        .from('stock_transactions')
        .orderBy('item_id')
        .orderBy('transaction_date', 'desc')
        .orderBy('created_at', 'desc');
    })
    .from(assets.as('a'))
    .join('latest as l', 'l.item_id', 'a.id')
    .whereRaw('COALESCE(a.quantity_on_hand, 0)::numeric <> COALESCE(l.quantity_after, 0)::numeric')
    .count('a.id as count');

  return Number(row.count) || 0;
}

async function countMissingLedgers(factoryId = null) {
  const assets = db('assets as a')
    .whereNull('a.deleted_at')
    .whereIn('a.item_type', STOCK_ITEM_TYPES)
    .modify((query) => {
      if (factoryId) query.where('a.factory_id', factoryId);
    })
    .select('a.id', 'a.quantity_on_hand');

  const [row] = await db
    .from(assets.as('a'))
    .whereRaw('COALESCE(a.quantity_on_hand, 0)::numeric <> 0')
    .whereNotExists(function whereNoLedger() {
      this.select(db.raw('1'))
        .from('stock_transactions as st')
        .whereRaw('st.item_id = a.id');
    })
    .count('a.id as count');

  return Number(row.count) || 0;
}

async function runStockIntegrityCheck(factoryId = null) {
  const issues = {
    balance_mismatch: await countBalanceMismatches(factoryId),
    latest_transaction_mismatch: await countLatestTransactionMismatches(factoryId),
    missing_ledger: await countMissingLedgers(factoryId),
  };
  const ok = Object.values(issues).every(count => count === 0);

  if (!ok) {
    await db('audit_logs').insert({
      action: 'STOCK_INTEGRITY_CHECK',
      entity_type: 'system',
      factory_id: factoryId,
      new_values: JSON.stringify({
        checked_at: new Date().toISOString(),
        issues,
      }),
    });
  }

  return { ok, issues };
}

function initStockIntegrityCron() {
  if (process.env.STOCK_INTEGRITY_CRON_ENABLED === 'false') return;

  cron.schedule(STOCK_INTEGRITY_CRON_SCHEDULE, async () => {
    try {
      const factories = await db('factories').where({ is_active: true }).select('id');
      for (const factory of factories) {
        await runStockIntegrityCheck(factory.id);
      }
    } catch (err) {
      console.error('[Stock Integrity Cron] Failed:', err.message);
    }
  }, {
    timezone: process.env.TZ || 'Asia/Ho_Chi_Minh',
  });

  console.log(`Stock integrity cron initialized [schedule: "${STOCK_INTEGRITY_CRON_SCHEDULE}"]`);
}

module.exports = {
  initStockIntegrityCron,
  runStockIntegrityCheck,
};
