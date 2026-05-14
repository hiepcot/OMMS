const db = require('../config/database');
const { logAudit } = require('../utils/helpers');
const { factoryScope } = require('../middleware/factory');

const STOCK_ITEM_TYPES = ['consumable', 'spare_part', 'raw_material', 'material', 'tool'];
const AUDIT_ACTION_BY_TYPE = {
  IN: 'RECEIVE',
  OUT: 'ISSUE',
  TRANSFER: 'TRANSFER',
  ADJUST: 'ADJUST',
  RETURN: 'RETURN',
};

function httpError(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function positive(quantity, field = 'quantity') {
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty <= 0) throw httpError(`${field} must be greater than zero`);
  return qty;
}

function nonNegative(quantity, field = 'quantity') {
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty < 0) throw httpError(`${field} must be zero or greater`);
  return qty;
}

async function loadStockItem(trx, req, itemId) {
  const item = await factoryScope(trx('assets as a'), req, 'a')
    .leftJoin('items as i', 'a.item_id', 'i.id')
    .where('a.id', itemId)
    .whereNull('a.deleted_at')
    .select('a.*', 'i.metadata as item_metadata')
    .forUpdate()
    .first();

  if (!item) throw httpError('Item not found', 404);
  if (!STOCK_ITEM_TYPES.includes(item.item_type)) throw httpError('Item is not stock-managed');
  return item;
}

function allowsNegativeStock(item) {
  const metadata = item.item_metadata || {};
  const details = item.details || {};
  return metadata.allow_negative_stock === true || details.allow_negative_stock === true;
}

async function upsertBalance(trx, { item, locationId, quantity, transactionId }) {
  await trx('inventory_balances')
    .where({ factory_id: item.factory_id, stock_item_id: item.id })
    .whereRaw('location_id IS DISTINCT FROM ?::uuid', [locationId || null])
    .update({
      quantity_on_hand: 0,
      updated_at: new Date(),
    });

  const existing = await trx('inventory_balances')
    .where({
      factory_id: item.factory_id,
      stock_item_id: item.id,
      location_id: locationId || null,
    })
    .first();

  const payload = {
    catalog_item_id: item.item_id || null,
    quantity_on_hand: quantity,
    last_transaction_id: transactionId || null,
    updated_at: new Date(),
  };

  if (existing) {
    await trx('inventory_balances').where({ id: existing.id }).update(payload);
    return;
  }

  await trx('inventory_balances').insert({
    factory_id: item.factory_id,
    stock_item_id: item.id,
    location_id: locationId || null,
    ...payload,
  });
}

async function insertTransaction(trx, req, item, input) {
  const [transaction] = await trx('stock_transactions')
    .insert({
      factory_id: item.factory_id,
      item_id: item.id,
      transaction_type: input.type,
      quantity: input.quantity,
      quantity_before: input.quantityBefore,
      quantity_after: input.quantityAfter,
      from_location_id: input.fromLocationId || null,
      to_location_id: input.toLocationId || null,
      reference_no: input.referenceNo || null,
      request_id: input.requestId || null,
      work_order_id: input.workOrderId || null,
      maintenance_work_order_id: input.maintenanceWorkOrderId || null,
      purchase_order_id: input.purchaseOrderId || null,
      goods_receipt_id: input.goodsReceiptId || null,
      reason: input.reason || null,
      performed_by: req.user?.id || null,
      transaction_date: new Date(),
    })
    .returning('*');

  await logAudit({
    req,
    db: trx,
    action: AUDIT_ACTION_BY_TYPE[input.type] || input.type,
    entityType: 'stock_transaction',
    entityId: transaction.id,
    newValues: transaction,
  });

  return transaction;
}

async function mutateStockInTransaction(trx, req, input) {
  const item = await loadStockItem(trx, req, input.itemId);
  const qtyBefore = Number(item.quantity_on_hand) || 0;
  const qty = input.type === 'ADJUST'
    ? nonNegative(input.quantity, 'new_quantity')
    : positive(input.quantity);
  let qtyAfter = qtyBefore;

  if (input.type === 'IN' || input.type === 'RETURN') qtyAfter = qtyBefore + qty;
  if (input.type === 'OUT') qtyAfter = qtyBefore - qty;
  if (input.type === 'ADJUST') qtyAfter = qty;
  if (input.type === 'TRANSFER') qtyAfter = qtyBefore;
  if (qtyAfter < 0 && !allowsNegativeStock(item)) {
    throw httpError(`Insufficient stock. Available: ${qtyBefore} ${item.unit}`);
  }

  const transaction = await insertTransaction(trx, req, item, {
    ...input,
    quantity: qty,
    quantityBefore: qtyBefore,
    quantityAfter: qtyAfter,
  });

  const locationId = input.toLocationId || input.fromLocationId || item.location_id || null;
  await trx('assets').where('id', item.id).update({
    quantity_on_hand: qtyAfter,
    location_id: input.toLocationId || item.location_id,
    updated_at: new Date(),
  });
  await upsertBalance(trx, {
    item,
    locationId,
    quantity: qtyAfter,
    transactionId: transaction.id,
  });

  return {
    item: { ...item, quantity_on_hand: qtyAfter },
    transaction,
    qtyBefore,
    qtyAfter,
  };
}

async function mutateStock(req, input, conn = db) {
  return conn.transaction(trx => mutateStockInTransaction(trx, req, input));
}

async function recalculateBalances(req, conn = db) {
  return conn.transaction(async (trx) => {
    const items = await factoryScope(trx('assets'), req)
      .whereNull('deleted_at')
      .whereIn('item_type', STOCK_ITEM_TYPES)
      .select('id', 'factory_id', 'item_id', 'location_id', 'quantity_on_hand');

    for (const item of items) {
      await upsertBalance(trx, {
        item,
        locationId: item.location_id || null,
        quantity: Number(item.quantity_on_hand) || 0,
        transactionId: null,
      });
    }

    return { count: items.length };
  });
}

async function reverseTransaction(req, transactionId, input = {}, conn = db) {
  return conn.transaction(async (trx) => {
    const original = await factoryScope(
      trx('stock_transactions as t').join('assets as a', 't.item_id', 'a.id'),
      req,
      'a',
    )
      .where('t.id', transactionId)
      .select('t.*')
      .first();

    if (!original) throw httpError('Transaction not found', 404);
    if (original.reference_no && original.reference_no.startsWith('REV-')) {
      throw httpError('Reversal transactions cannot be reversed automatically');
    }

    const reason = input.reason || `Reverse transaction ${original.id}`;
    const referenceNo = `REV-${String(original.id).slice(0, 8)}`;

    const reverseTypeByOriginal = {
      IN: 'OUT',
      OUT: 'RETURN',
      RETURN: 'OUT',
      TRANSFER: 'TRANSFER',
      ADJUST: 'ADJUST',
    };

    return mutateStockInTransaction(trx, req, {
      itemId: original.item_id,
      type: reverseTypeByOriginal[original.transaction_type],
      quantity: original.transaction_type === 'ADJUST' ? original.quantity_before : original.quantity,
      fromLocationId: original.to_location_id || original.from_location_id || null,
      toLocationId: original.from_location_id || original.to_location_id || null,
      referenceNo,
      requestId: original.request_id,
      purchaseOrderId: original.purchase_order_id,
      workOrderId: original.work_order_id,
      goodsReceiptId: original.goods_receipt_id,
      reason,
    });
  });
}

module.exports = {
  mutateStock,
  mutateStockInTransaction,
  recalculateBalances,
  reverseTransaction,
};
