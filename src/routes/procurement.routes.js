const router = require('express').Router();
const db = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');
const { logAudit, parsePagination } = require('../utils/helpers');
const { mutateStockInTransaction } = require('../services/stock.service');
const { AppError, created, ok, paginationMeta } = require('../shared/errors');

const WRITE_ROLES = ['SuperAdmin', 'Admin', 'SuperUser'];

router.use(authenticate);

function asLines(value) {
  return Array.isArray(value) ? value : [];
}

function money(value) {
  const amount = Number(value || 0);
  return Number.isFinite(amount) ? amount : 0;
}

function lineTotal(line, qtyField = 'quantity', costField = 'estimated_unit_cost') {
  return money(line[qtyField]) * money(line[costField]);
}

function makeCode(prefix) {
  const stamp = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${stamp}-${suffix}`;
}

async function loadPurchaseOrder(req, id, conn = db) {
  return factoryScope(conn('purchase_orders'), req, 'purchase_orders')
    .where({ id })
    .whereNull('deleted_at')
    .first();
}

router.get('/vendors', async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const { search, status } = req.query;
    let query = factoryScope(db('vendors'), req, 'vendors');
    if (search) {
      query = query.where(b => b
        .where('name', 'ilike', `%${search}%`)
        .orWhere('code', 'ilike', `%${search}%`)
        .orWhere('email', 'ilike', `%${search}%`));
    }
    if (status) query = query.where('status', status);
    const [{ count }] = await query.clone().count('id as count');
    const rows = await query.orderBy('name').limit(limit).offset(offset);
    return ok(res, rows, paginationMeta(count, page, limit));
  } catch (err) { return next(err); }
});

router.post('/vendors', authorize(...WRITE_ROLES), async (req, res, next) => {
  try {
    const payload = {
      code: String(req.body.code || '').trim().toUpperCase(),
      name: String(req.body.name || '').trim(),
      contact_name: req.body.contact_name || null,
      phone: req.body.phone || null,
      email: req.body.email || null,
      address: req.body.address || null,
      country: req.body.country || 'VN',
      lead_time_days: req.body.lead_time_days || 7,
      payment_terms: req.body.payment_terms || null,
      tax_id: req.body.tax_id || null,
      website: req.body.website || null,
      status: req.body.status || 'Active',
      is_active: req.body.is_active !== false,
      notes: req.body.notes || null,
      factory_id: req.factoryId,
      created_by: req.user?.id || null,
    };
    if (!payload.code || !payload.name) throw AppError.badRequest('code and name are required');

    const [vendor] = await db('vendors').insert(payload).returning('*');
    await logAudit({ req, action: 'CREATE', entityType: 'vendor', entityId: vendor.id, newValues: vendor, factoryId: vendor.factory_id });
    return created(res, vendor);
  } catch (err) {
    if (err.code === '23505') return next(AppError.conflict('Vendor code already exists'));
    return next(err);
  }
});

router.get('/cost-centers', async (req, res, next) => {
  try {
    const rows = await factoryScope(db('cost_centers'), req, 'cost_centers')
      .whereNull('deleted_at')
      .orderBy('code');
    return ok(res, rows);
  } catch (err) { return next(err); }
});

router.post('/cost-centers', authorize(...WRITE_ROLES), async (req, res, next) => {
  try {
    const payload = {
      factory_id: req.factoryId,
      code: String(req.body.code || '').trim().toUpperCase(),
      name: String(req.body.name || '').trim(),
      department_id: req.body.department_id || null,
      budget_owner_id: req.body.budget_owner_id || null,
      annual_budget: money(req.body.annual_budget),
      currency: req.body.currency || 'USD',
      status: req.body.status || 'Active',
      notes: req.body.notes || null,
      created_by: req.user?.id || null,
    };
    if (!payload.code || !payload.name) throw AppError.badRequest('code and name are required');
    const [row] = await db('cost_centers').insert(payload).returning('*');
    await logAudit({ req, action: 'CREATE', entityType: 'cost_center', entityId: row.id, newValues: row, factoryId: row.factory_id });
    return created(res, row);
  } catch (err) {
    if (err.code === '23505') return next(AppError.conflict('Cost center code already exists in this factory'));
    return next(err);
  }
});

router.get('/purchase-requests', async (req, res, next) => {
  try {
    const { status } = req.query;
    let query = factoryScope(db('purchase_requests as pr'), req, 'pr')
      .leftJoin('vendors as v', 'pr.vendor_id', 'v.id')
      .leftJoin('cost_centers as cc', 'pr.cost_center_id', 'cc.id')
      .whereNull('pr.deleted_at')
      .select('pr.*', 'v.name as vendor_name', 'cc.code as cost_center_code', 'cc.name as cost_center_name')
      .orderBy('pr.created_at', 'desc');
    if (status) query = query.where('pr.status', status);
    return ok(res, await query);
  } catch (err) { return next(err); }
});

router.post('/purchase-requests', authorize(...WRITE_ROLES), async (req, res, next) => {
  try {
    const lines = asLines(req.body.lines);
    if (!req.body.title || lines.length === 0) throw AppError.badRequest('title and at least one line are required');

    const result = await db.transaction(async trx => {
      const estimatedTotal = lines.reduce((sum, line) => sum + lineTotal(line), 0);
      const [request] = await trx('requests').insert({
        requested_by: req.user?.id || null,
        factory_id: req.factoryId,
        type: 'Purchase',
        priority: req.body.priority || 'Medium',
        title: req.body.title,
        description: req.body.description || null,
        department_id: req.user?.department_id || null,
        current_stage: 'pending_approval',
        status: 'New',
        cost_center_id: req.body.cost_center_id || null,
        budget_code: req.body.budget_code || null,
        estimated_cost: estimatedTotal,
      }).returning('*');

      const [purchaseRequest] = await trx('purchase_requests').insert({
        request_id: request.id,
        factory_id: req.factoryId,
        requested_by: req.user?.id || null,
        vendor_id: req.body.vendor_id || null,
        cost_center_id: req.body.cost_center_id || null,
        title: req.body.title,
        description: req.body.description || null,
        priority: req.body.priority || 'Medium',
        status: 'Pending',
        needed_by: req.body.needed_by || null,
        estimated_total: estimatedTotal,
        currency: req.body.currency || 'USD',
        budget_code: req.body.budget_code || null,
      }).returning('*');

      const lineRows = lines.map(line => ({
        purchase_request_id: purchaseRequest.id,
        item_id: line.item_id || null,
        catalog_item_id: line.catalog_item_id || null,
        description: line.description || line.name || 'Purchase item',
        quantity: line.quantity,
        unit: line.unit || 'PCS',
        estimated_unit_cost: money(line.estimated_unit_cost),
        estimated_total: lineTotal(line),
      }));
      const insertedLines = await trx('purchase_request_lines').insert(lineRows).returning('*');

      await trx('requests').where({ id: request.id }).update({ purchase_request_id: purchaseRequest.id });
      await logAudit({ req, db: trx, action: 'CREATE', entityType: 'purchase_request', entityId: purchaseRequest.id, newValues: { purchaseRequest, lines: insertedLines }, factoryId: req.factoryId });

      return { request, purchaseRequest, lines: insertedLines };
    });

    return created(res, result);
  } catch (err) { return next(err); }
});

router.post('/purchase-requests/:id/approve', authorize(...WRITE_ROLES), async (req, res, next) => {
  try {
    const existing = await factoryScope(db('purchase_requests'), req, 'purchase_requests')
      .where({ id: req.params.id })
      .whereNull('deleted_at')
      .first();
    if (!existing) throw AppError.notFound('Purchase request not found');

    const [updated] = await db('purchase_requests').where({ id: existing.id }).update({
      status: 'Approved',
      approval_note: req.body.note || null,
      approved_by: req.user?.id || null,
      approved_at: new Date(),
      updated_at: new Date(),
    }).returning('*');
    await db('requests').where({ id: existing.request_id }).update({ status: 'In Progress', current_stage: 'approved' });
    await logAudit({ req, action: 'APPROVE', entityType: 'purchase_request', entityId: updated.id, oldValues: existing, newValues: updated, factoryId: updated.factory_id });
    return ok(res, updated);
  } catch (err) { return next(err); }
});

router.get('/purchase-orders', async (req, res, next) => {
  try {
    const rows = await factoryScope(db('purchase_orders as po'), req, 'po')
      .leftJoin('vendors as v', 'po.vendor_id', 'v.id')
      .whereNull('po.deleted_at')
      .select('po.*', 'v.name as vendor_name')
      .orderBy('po.created_at', 'desc');
    return ok(res, rows);
  } catch (err) { return next(err); }
});

router.post('/purchase-orders', authorize(...WRITE_ROLES), async (req, res, next) => {
  try {
    const result = await db.transaction(async trx => {
      let purchaseRequest = null;
      let sourceLines = asLines(req.body.lines);
      if (req.body.purchase_request_id) {
        purchaseRequest = await factoryScope(trx('purchase_requests'), req, 'purchase_requests')
          .where({ id: req.body.purchase_request_id })
          .whereNull('deleted_at')
          .first();
        if (!purchaseRequest) throw AppError.notFound('Purchase request not found');
        sourceLines = await trx('purchase_request_lines').where({ purchase_request_id: purchaseRequest.id });
      }
      if (sourceLines.length === 0) throw AppError.badRequest('at least one PO line is required');

      const subtotal = sourceLines.reduce((sum, line) => sum + (line.estimated_total !== undefined
        ? money(line.estimated_total)
        : money(line.quantity || line.ordered_quantity) * money(line.unit_cost || line.estimated_unit_cost)), 0);

      const [po] = await trx('purchase_orders').insert({
        po_number: req.body.po_number || makeCode('PO'),
        purchase_request_id: purchaseRequest?.id || null,
        request_id: purchaseRequest?.request_id || req.body.request_id || null,
        factory_id: req.factoryId,
        vendor_id: req.body.vendor_id || purchaseRequest?.vendor_id || null,
        cost_center_id: req.body.cost_center_id || purchaseRequest?.cost_center_id || null,
        status: req.body.status || 'Issued',
        order_date: req.body.order_date || new Date().toISOString().slice(0, 10),
        expected_date: req.body.expected_date || null,
        currency: req.body.currency || purchaseRequest?.currency || 'USD',
        subtotal,
        total_amount: req.body.total_amount !== undefined ? money(req.body.total_amount) : subtotal,
        notes: req.body.notes || null,
        created_by: req.user?.id || null,
        issued_by: req.user?.id || null,
        issued_at: new Date(),
      }).returning('*');

      const poLines = sourceLines.map(line => {
        const quantity = line.quantity || line.ordered_quantity;
        const unitCost = line.unit_cost !== undefined ? line.unit_cost : line.estimated_unit_cost;
        return {
          purchase_order_id: po.id,
          purchase_request_line_id: line.id || null,
          item_id: line.item_id || null,
          catalog_item_id: line.catalog_item_id || null,
          description: line.description || 'Purchase item',
          ordered_quantity: quantity,
          unit: line.unit || 'PCS',
          unit_cost: money(unitCost),
          line_total: money(quantity) * money(unitCost),
        };
      });
      const insertedLines = await trx('purchase_order_lines').insert(poLines).returning('*');
      if (purchaseRequest) {
        await trx('purchase_requests').where({ id: purchaseRequest.id }).update({ status: 'Converted', updated_at: new Date() });
      }
      await logAudit({ req, db: trx, action: 'CREATE', entityType: 'purchase_order', entityId: po.id, newValues: { po, lines: insertedLines }, factoryId: po.factory_id });
      return { purchaseOrder: po, lines: insertedLines };
    });
    return created(res, result);
  } catch (err) {
    if (err.code === '23505') return next(AppError.conflict('PO number already exists'));
    return next(err);
  }
});

router.post('/purchase-orders/:id/receipts', authorize(...WRITE_ROLES), async (req, res, next) => {
  try {
    const po = await loadPurchaseOrder(req, req.params.id);
    if (!po) throw AppError.notFound('Purchase order not found');
    const lines = asLines(req.body.lines);
    if (lines.length === 0) throw AppError.badRequest('at least one receipt line is required');

    const result = await db.transaction(async trx => {
      const [receipt] = await trx('goods_receipts').insert({
        receipt_number: req.body.receipt_number || makeCode('GR'),
        purchase_order_id: po.id,
        request_id: po.request_id || null,
        factory_id: po.factory_id,
        vendor_id: po.vendor_id || null,
        received_by: req.user?.id || null,
        received_at: req.body.received_at || new Date(),
        status: 'Received',
        notes: req.body.notes || null,
      }).returning('*');

      const receiptLines = [];
      for (const line of lines) {
        const poLine = await trx('purchase_order_lines')
          .where({ id: line.purchase_order_line_id, purchase_order_id: po.id })
          .first();
        if (!poLine) throw AppError.notFound('Purchase order line not found');
        const itemId = line.item_id || poLine.item_id;
        if (!itemId) throw AppError.badRequest('Receipt line requires stock item_id');

        const stockResult = await mutateStockInTransaction(trx, req, {
          itemId,
          type: 'IN',
          quantity: line.quantity_received,
          toLocationId: line.to_location_id || req.body.to_location_id || null,
          referenceNo: receipt.receipt_number,
          requestId: po.request_id || null,
          purchaseOrderId: po.id,
          goodsReceiptId: receipt.id,
          reason: `Goods receipt ${receipt.receipt_number}`,
        });

        const [receiptLine] = await trx('goods_receipt_lines').insert({
          goods_receipt_id: receipt.id,
          purchase_order_line_id: poLine.id,
          item_id: itemId,
          quantity_received: line.quantity_received,
          to_location_id: line.to_location_id || req.body.to_location_id || null,
          stock_transaction_id: stockResult.transaction.id,
        }).returning('*');
        receiptLines.push({ ...receiptLine, stock_transaction: stockResult.transaction });

        await trx('purchase_order_lines').where({ id: poLine.id }).update({
          received_quantity: trx.raw('COALESCE(received_quantity, 0) + ?', [line.quantity_received]),
        });
      }

      const remaining = await trx('purchase_order_lines')
        .where({ purchase_order_id: po.id })
        .whereRaw('COALESCE(received_quantity, 0) < ordered_quantity')
        .first('id');
      const [updatedPo] = await trx('purchase_orders').where({ id: po.id }).update({
        status: remaining ? 'Partially Received' : 'Received',
        updated_at: new Date(),
      }).returning('*');

      await logAudit({ req, db: trx, action: 'RECEIVE', entityType: 'goods_receipt', entityId: receipt.id, newValues: { receipt, lines: receiptLines }, factoryId: receipt.factory_id });
      return { receipt, lines: receiptLines, purchaseOrder: updatedPo };
    });

    return created(res, result);
  } catch (err) {
    if (err.code === '23505') return next(AppError.conflict('Receipt number already exists'));
    return next(err);
  }
});

module.exports = router;
