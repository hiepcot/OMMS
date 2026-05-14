const express = require('express');

const router = express.Router();
const db = require('../config/database');
const { authenticate } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');
const { mutateStock, recalculateBalances, reverseTransaction } = require('../services/stock.service');

router.use(authenticate);

router.get('/', async (req, res, next) => {
  try {
    const {
      item_type, category_id, location_id, search,
      low_stock_only, page = 1, limit = 50,
    } = req.query;

    let query = factoryScope(db('assets as a'), req, 'a')
      .leftJoin('items as i', 'a.item_id', 'i.id')
      .leftJoin('asset_categories as c', 'a.category_id', 'c.id')
      .leftJoin('locations as l', 'a.location_id', 'l.id')
      .whereNull('a.deleted_at')
      .whereIn('a.item_type', ['consumable', 'spare_part', 'raw_material', 'material', 'tool']);

    if (item_type) query = query.where('a.item_type', item_type);
    if (category_id) query = query.where('a.category_id', category_id);
    if (location_id) query = query.where('a.location_id', location_id);
    if (search) {
      query = query.where((builder) => {
        builder
          .whereILike('a.name', `%${search}%`)
          .orWhereILike('a.asset_tag', `%${search}%`)
          .orWhereILike('i.item_code', `%${search}%`);
      });
    }
    if (low_stock_only === 'true') {
      query = query.whereRaw('a.quantity_on_hand <= COALESCE(a.reorder_point, i.reorder_point, a.min_stock, 0)');
    }

    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
    const offset = (safePage - 1) * safeLimit;
    const [{ count }] = await query.clone().count('a.id as count');
    const data = await query.clone().select(
      'a.id',
      'a.item_id',
      'i.item_code',
      'a.asset_tag',
      'a.name',
      'a.item_type',
      'a.unit',
      'a.quantity_on_hand',
      'a.min_stock',
      'a.max_stock',
      db.raw('COALESCE(a.reorder_point, i.reorder_point) as reorder_point'),
      'a.purchase_cost',
      'a.current_status',
      'c.name as category_name',
      'l.name as location_name',
      'a.updated_at',
    ).orderBy('a.name').limit(safeLimit).offset(offset);

    res.json({
      data,
      pagination: {
        total: parseInt(count, 10),
        page: safePage,
        limit: safeLimit,
        totalPages: Math.ceil(parseInt(count, 10) / safeLimit),
      },
    });
  } catch (err) { next(err); }
});

router.get('/alerts', async (req, res, next) => {
  try {
    const alerts = await factoryScope(db('assets as a'), req, 'a')
      .leftJoin('items as i', 'a.item_id', 'i.id')
      .leftJoin('asset_categories as c', 'a.category_id', 'c.id')
      .leftJoin('locations as l', 'a.location_id', 'l.id')
      .whereNull('a.deleted_at')
      .whereIn('a.item_type', ['consumable', 'spare_part', 'raw_material', 'material', 'tool'])
      .whereRaw('COALESCE(a.reorder_point, i.reorder_point) IS NOT NULL')
      .whereRaw('a.quantity_on_hand <= COALESCE(a.reorder_point, i.reorder_point)')
      .select(
        'a.id',
        'a.asset_tag',
        'i.item_code',
        'a.name',
        'a.unit',
        'a.quantity_on_hand',
        db.raw('COALESCE(a.reorder_point, i.reorder_point) as reorder_point'),
        'a.min_stock',
        'c.name as category_name',
        'l.name as location_name',
      )
      .orderByRaw('(a.quantity_on_hand - COALESCE(a.reorder_point, i.reorder_point)) ASC')
      .limit(20);

    res.json({ data: alerts, count: alerts.length });
  } catch (err) { next(err); }
});

router.get('/reports/low-stock', async (req, res, next) => {
  try {
    const rows = await factoryScope(db('assets as a'), req, 'a')
      .leftJoin('items as i', 'a.item_id', 'i.id')
      .leftJoin('asset_categories as c', 'a.category_id', 'c.id')
      .leftJoin('locations as l', 'a.location_id', 'l.id')
      .whereNull('a.deleted_at')
      .whereIn('a.item_type', ['consumable', 'spare_part', 'raw_material', 'material', 'tool'])
      .whereRaw('COALESCE(a.reorder_point, i.reorder_point, a.min_stock) IS NOT NULL')
      .whereRaw('a.quantity_on_hand <= COALESCE(a.reorder_point, i.reorder_point, a.min_stock)')
      .select(
        'a.id',
        'a.asset_tag',
        'i.item_code',
        'a.name',
        'a.item_type',
        'a.unit',
        'a.quantity_on_hand',
        'a.min_stock',
        db.raw('COALESCE(a.reorder_point, i.reorder_point) as reorder_point'),
        'c.name as category_name',
        'l.name as location_name',
        db.raw('(COALESCE(a.reorder_point, i.reorder_point, a.min_stock, 0) - COALESCE(a.quantity_on_hand, 0)) as shortage_quantity'),
      )
      .orderByRaw('(COALESCE(a.reorder_point, i.reorder_point, a.min_stock, 0) - COALESCE(a.quantity_on_hand, 0)) DESC');

    res.json({ data: rows, count: rows.length });
  } catch (err) { next(err); }
});

router.get('/reports/aging', async (req, res, next) => {
  try {
    const rows = await factoryScope(db('assets as a'), req, 'a')
      .leftJoin('items as i', 'a.item_id', 'i.id')
      .leftJoin('asset_categories as c', 'a.category_id', 'c.id')
      .leftJoin(
        db('stock_transactions')
          .select('item_id')
          .max('transaction_date as last_transaction_date')
          .groupBy('item_id')
          .as('lt'),
        'lt.item_id',
        'a.id',
      )
      .whereNull('a.deleted_at')
      .whereIn('a.item_type', ['consumable', 'spare_part', 'raw_material', 'material', 'tool'])
      .select(
        'a.id',
        'a.asset_tag',
        'i.item_code',
        'a.name',
        'a.item_type',
        'a.unit',
        'a.quantity_on_hand',
        'a.purchase_cost',
        'c.name as category_name',
        'lt.last_transaction_date',
        db.raw("DATE_PART('day', NOW() - COALESCE(lt.last_transaction_date, a.created_at))::int as days_since_movement"),
        db.raw('(COALESCE(a.quantity_on_hand, 0) * COALESCE(a.purchase_cost, 0))::numeric as stock_value'),
      )
      .orderByRaw("DATE_PART('day', NOW() - COALESCE(lt.last_transaction_date, a.created_at)) DESC");

    const buckets = rows.reduce((acc, row) => {
      const days = Number(row.days_since_movement) || 0;
      const key = days >= 180 ? '180_plus' : days >= 90 ? '90_179' : days >= 30 ? '30_89' : '0_29';
      acc[key].count += 1;
      acc[key].quantity += Number(row.quantity_on_hand) || 0;
      acc[key].value += Number(row.stock_value) || 0;
      return acc;
    }, {
      '0_29': { count: 0, quantity: 0, value: 0 },
      '30_89': { count: 0, quantity: 0, value: 0 },
      '90_179': { count: 0, quantity: 0, value: 0 },
      '180_plus': { count: 0, quantity: 0, value: 0 },
    });

    res.json({ data: rows, buckets });
  } catch (err) { next(err); }
});

router.get('/integrity', async (req, res, next) => {
  try {
    const scopedAssets = factoryScope(db('assets as a'), req, 'a')
      .whereNull('a.deleted_at')
      .whereIn('a.item_type', ['consumable', 'spare_part', 'raw_material', 'material', 'tool']);

    const [balanceMismatch] = await db
      .from(scopedAssets.clone().select('a.id', 'a.quantity_on_hand').as('a'))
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

    const [latestTransactionMismatch] = await db
      .with('latest', qb => {
        qb.select(db.raw('DISTINCT ON (item_id) item_id, quantity_after'))
          .from('stock_transactions')
          .orderBy('item_id')
          .orderBy('transaction_date', 'desc')
          .orderBy('created_at', 'desc');
      })
      .from(scopedAssets.clone().select('a.id', 'a.quantity_on_hand').as('a'))
      .join('latest as l', 'l.item_id', 'a.id')
      .whereRaw('COALESCE(a.quantity_on_hand, 0)::numeric <> COALESCE(l.quantity_after, 0)::numeric')
      .count('a.id as count');

    const [missingLedger] = await db
      .from(scopedAssets.clone().select('a.id', 'a.quantity_on_hand').as('a'))
      .whereRaw('COALESCE(a.quantity_on_hand, 0)::numeric <> 0')
      .whereNotExists(function whereNoLedger() {
        this.select(db.raw('1'))
          .from('stock_transactions as st')
          .whereRaw('st.item_id = a.id');
      })
      .count('a.id as count');

    const issues = {
      balance_mismatch: Number(balanceMismatch.count) || 0,
      latest_transaction_mismatch: Number(latestTransactionMismatch.count) || 0,
      missing_ledger: Number(missingLedger.count) || 0,
    };
    const ok = Object.values(issues).every(count => count === 0);
    res.json({ ok, issues });
  } catch (err) { next(err); }
});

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

router.post('/receive', async (req, res, next) => {
  const { item_id, quantity, to_location_id, reference_no, request_id, purchase_order_id, work_order_id, reason } = req.body;
  if (!item_id || !quantity) return res.status(400).json({ error: 'item_id and quantity required' });
  try {
    const result = await mutateStock(req, {
      itemId: item_id,
      type: 'IN',
      quantity,
      toLocationId: to_location_id,
      referenceNo: reference_no,
      requestId: request_id,
      purchaseOrderId: purchase_order_id,
      workOrderId: work_order_id,
      reason,
    });
    return res.json({ success: true, ...result });
  } catch (err) { return next(err); }
});

router.post('/issue', async (req, res, next) => {
  const { item_id, quantity, from_location_id, reference_no, request_id, purchase_order_id, work_order_id, reason } = req.body;
  if (!item_id || !quantity) return res.status(400).json({ error: 'item_id and quantity required' });
  try {
    const result = await mutateStock(req, {
      itemId: item_id,
      type: 'OUT',
      quantity,
      fromLocationId: from_location_id,
      referenceNo: reference_no,
      requestId: request_id,
      purchaseOrderId: purchase_order_id,
      workOrderId: work_order_id,
      reason,
    });
    return res.json({ success: true, ...result });
  } catch (err) { return next(err); }
});

router.post('/return', async (req, res, next) => {
  const { item_id, quantity, to_location_id, reference_no, request_id, work_order_id, reason } = req.body;
  if (!item_id || !quantity) return res.status(400).json({ error: 'item_id and quantity required' });
  try {
    const result = await mutateStock(req, {
      itemId: item_id,
      type: 'RETURN',
      quantity,
      toLocationId: to_location_id,
      referenceNo: reference_no,
      requestId: request_id,
      workOrderId: work_order_id,
      reason,
    });
    return res.json({ success: true, ...result });
  } catch (err) { return next(err); }
});

router.post('/transfer', async (req, res, next) => {
  const { item_id, quantity, from_location_id, to_location_id, reference_no, request_id, work_order_id, reason } = req.body;
  if (!item_id || !quantity || !to_location_id) return res.status(400).json({ error: 'item_id, quantity, and to_location_id required' });
  try {
    const result = await mutateStock(req, {
      itemId: item_id,
      type: 'TRANSFER',
      quantity,
      fromLocationId: from_location_id,
      toLocationId: to_location_id,
      referenceNo: reference_no,
      requestId: request_id,
      workOrderId: work_order_id,
      reason,
    });
    return res.json({ success: true, ...result });
  } catch (err) { return next(err); }
});

router.post('/adjust', async (req, res, next) => {
  const { item_id, new_quantity, reason } = req.body;
  if (!item_id || new_quantity === undefined) return res.status(400).json({ error: 'item_id and new_quantity required' });
  if (req.user?.role !== 'SuperAdmin') return res.status(403).json({ error: 'SuperAdmin only' });
  try {
    const result = await mutateStock(req, {
      itemId: item_id,
      type: 'ADJUST',
      quantity: new_quantity,
      reason,
    });
    return res.json({ success: true, ...result });
  } catch (err) { return next(err); }
});

router.post('/recalculate-balances', async (req, res, next) => {
  if (req.user?.role !== 'SuperAdmin') return res.status(403).json({ error: 'SuperAdmin only' });
  try {
    const result = await recalculateBalances(req);
    return res.json({ success: true, ...result });
  } catch (err) { return next(err); }
});

router.post('/transactions/:id/reverse', async (req, res, next) => {
  if (req.user?.role !== 'SuperAdmin') return res.status(403).json({ error: 'SuperAdmin only' });
  try {
    const result = await reverseTransaction(req, req.params.id, { reason: req.body?.reason });
    return res.json({ success: true, ...result });
  } catch (err) { return next(err); }
});

module.exports = router;
