/**
 * Stock Management Routes — The Kinetic Vault Factory MMS
 * Phase A: Inventory Engine for consumables, spare parts, raw materials
 *
 * Endpoints:
 *   GET  /api/stock                  — List all stock items (consumables/spare_parts)
 *   GET  /api/stock/alerts           — Items below reorder_point
 *   GET  /api/stock/:id/transactions — Transaction history for an item
 *   POST /api/stock/receive          — Stock IN transaction
 *   POST /api/stock/issue            — Stock OUT transaction
 *   POST /api/stock/transfer         — TRANSFER between locations
 *   POST /api/stock/adjust           — Manual ADJUST (audit correction)
 */

const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authenticate } = require('../middleware/auth');
const { logAudit } = require('../utils/helpers');
const { factoryScope } = require('../middleware/factory');

router.use(authenticate);

// ── GET /api/stock — List stock items ───────────────────────────────────────
router.get('/', async (req, res, next) => {
  try {
    const {
      item_type, category_id, location_id, search,
      low_stock_only, page = 1, limit = 50,
    } = req.query;

    let query = factoryScope(db('assets as a'), req, 'a')
      .leftJoin('asset_categories as c', 'a.category_id', 'c.id')
      .leftJoin('locations as l', 'a.location_id', 'l.id')
      .whereNull('a.deleted_at')
      .whereIn('a.item_type', ['consumable', 'spare_part', 'raw_material', 'tool']);

    if (item_type) query = query.where('a.item_type', item_type);
    if (category_id) query = query.where('a.category_id', category_id);
    if (location_id) query = query.where('a.location_id', location_id);
    if (search) query = query.where(b => b.whereILike('a.name', `%${search}%`).orWhereILike('a.asset_tag', `%${search}%`));
    if (low_stock_only === 'true') {
      query = query.whereRaw('a.quantity_on_hand <= COALESCE(a.reorder_point, a.min_stock, 0)');
    }

    const offset = (parseInt(page) - 1) * parseInt(limit);
    const [{ count }] = await query.clone().count('a.id as count');
    const data = await query.clone().select(
        'a.id', 'a.asset_tag', 'a.name', 'a.item_type', 'a.unit',
        'a.quantity_on_hand', 'a.min_stock', 'a.max_stock', 'a.reorder_point',
        'a.purchase_cost', 'a.current_status',
        'c.name as category_name',
        'l.name as location_name',
        'a.updated_at'
      ).orderBy('a.name').limit(parseInt(limit)).offset(offset);

    res.json({
      data,
      pagination: {
        total: parseInt(count),
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(parseInt(count) / parseInt(limit)),
      },
    });
  } catch (err) { next(err); }
});

// ── GET /api/stock/alerts — Items below reorder point ───────────────────────
router.get('/alerts', async (req, res, next) => {
  try {
    const alerts = await factoryScope(db('assets as a'), req, 'a')
      .leftJoin('asset_categories as c', 'a.category_id', 'c.id')
      .leftJoin('locations as l', 'a.location_id', 'l.id')
      .whereNull('a.deleted_at')
      .whereIn('a.item_type', ['consumable', 'spare_part', 'raw_material'])
      .whereNotNull('a.reorder_point')
      .whereRaw('a.quantity_on_hand <= a.reorder_point')
      .select(
        'a.id', 'a.asset_tag', 'a.name', 'a.unit',
        'a.quantity_on_hand', 'a.reorder_point', 'a.min_stock',
        'c.name as category_name', 'l.name as location_name',
      )
      .orderByRaw('(a.quantity_on_hand - a.reorder_point) ASC')
      .limit(20);

    res.json({ data: alerts, count: alerts.length });
  } catch (err) { next(err); }
});

// ── GET /api/stock/:id/transactions — History ────────────────────────────────
router.get('/:id/transactions', async (req, res, next) => {
  try {
    const txns = await factoryScope(db('stock_transactions as t').join('assets as a', 't.item_id', 'a.id'), req, 'a')
      .leftJoin('users as u', 't.performed_by', 'u.id')
      .leftJoin('locations as fl', 't.from_location_id', 'fl.id')
      .leftJoin('locations as tl', 't.to_location_id', 'tl.id')
      .where('t.item_id', req.params.id)
      .select(
        't.*',
        'u.name as performed_by_name',
        'fl.name as from_location_name',
        'tl.name as to_location_name',
      )
      .orderBy('t.transaction_date', 'desc')
      .limit(100);
    res.json({ data: txns });
  } catch (err) { next(err); }
});

// ── POST helper: create transaction & update quantity ────────────────────────
async function createTransaction(trx, req, { itemId, type, qty, fromLocationId, toLocationId, referenceNo, reason, userId }) {
  const item = await factoryScope(trx('assets'), req).where('id', itemId).first();
  if (!item) throw new Error('Item not found');

  const qtyBefore = parseFloat(item.quantity_on_hand) || 0;
  let qtyAfter = qtyBefore;

  if (type === 'IN')       qtyAfter = qtyBefore + qty;
  if (type === 'OUT')      qtyAfter = qtyBefore - qty;
  if (type === 'ADJUST')   qtyAfter = qty; // absolute value
  if (type === 'TRANSFER') qtyAfter = qtyBefore; // handled separately

  if (qtyAfter < 0) throw new Error(`Insufficient stock. Available: ${qtyBefore} ${item.unit}`);

  await trx('stock_transactions').insert({
    item_id: itemId,
    transaction_type: type,
    quantity: qty,
    quantity_before: qtyBefore,
    quantity_after: qtyAfter,
    from_location_id: fromLocationId,
    to_location_id: toLocationId,
    reference_no: referenceNo,
    reason,
    performed_by: userId,
    transaction_date: new Date(),
  });

  await trx('assets').where('id', itemId).update({
    quantity_on_hand: qtyAfter,
    updated_at: new Date(),
  });

  return { item, qtyBefore, qtyAfter };
}

// ── POST /api/stock/receive — Stock IN ───────────────────────────────────────
router.post('/receive', async (req, res, next) => {
  const { item_id, quantity, to_location_id, reference_no, reason } = req.body;
  if (!item_id || !quantity) return res.status(400).json({ error: 'item_id and quantity required' });
  try {
    const result = await db.transaction(trx =>
      createTransaction(trx, req, { itemId: item_id, type: 'IN', qty: parseFloat(quantity), toLocationId: to_location_id, referenceNo: reference_no, reason, userId: req.user?.id })
    );
    res.json({ success: true, ...result });
  } catch (err) { next(err); }
});

// ── POST /api/stock/issue — Stock OUT ────────────────────────────────────────
router.post('/issue', async (req, res, next) => {
  const { item_id, quantity, from_location_id, reference_no, reason } = req.body;
  if (!item_id || !quantity) return res.status(400).json({ error: 'item_id and quantity required' });
  try {
    const result = await db.transaction(trx =>
      createTransaction(trx, req, { itemId: item_id, type: 'OUT', qty: parseFloat(quantity), fromLocationId: from_location_id, referenceNo: reference_no, reason, userId: req.user?.id })
    );
    res.json({ success: true, ...result });
  } catch (err) { next(err); }
});

// ── POST /api/stock/adjust — Manual adjustment ───────────────────────────────
router.post('/adjust', async (req, res, next) => {
  const { item_id, new_quantity, reason } = req.body;
  if (!item_id || new_quantity === undefined) return res.status(400).json({ error: 'item_id and new_quantity required' });
  if (req.user?.role !== 'SuperAdmin') return res.status(403).json({ error: 'SuperAdmin only' });
  try {
    const result = await db.transaction(trx =>
      createTransaction(trx, req, { itemId: item_id, type: 'ADJUST', qty: parseFloat(new_quantity), reason, userId: req.user?.id })
    );
    res.json({ success: true, ...result });
  } catch (err) { next(err); }
});

module.exports = router;
