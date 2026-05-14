const express = require('express');

const router = express.Router();
const db = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');
const { logAudit, parsePagination } = require('../utils/helpers');

const ITEM_TYPES = new Set(['asset', 'consumable', 'spare_part', 'software', 'service', 'material', 'raw_material', 'tool']);
const STATUSES = new Set(['active', 'inactive', 'draft', 'archived']);
const WRITE_ROLES = ['SuperAdmin', 'Admin', 'SuperUser'];

router.use(authenticate);

function normalizeItemPayload(body) {
  const payload = {};
  const fields = [
    'item_code',
    'name',
    'description',
    'item_type',
    'unit',
    'category_id',
    'default_vendor_id',
    'reorder_point',
    'status',
    'barcode',
    'qr_code',
    'metadata',
  ];

  fields.forEach((field) => {
    if (body[field] !== undefined) payload[field] = body[field];
  });

  if (payload.item_code !== undefined) payload.item_code = String(payload.item_code).trim().toUpperCase();
  if (payload.name !== undefined) payload.name = String(payload.name).trim();
  if (payload.description === '') payload.description = null;
  if (payload.category_id === '') payload.category_id = null;
  if (payload.default_vendor_id === '') payload.default_vendor_id = null;
  if (payload.reorder_point === '') payload.reorder_point = null;
  if (payload.unit !== undefined) payload.unit = String(payload.unit || 'PCS').trim().toUpperCase();
  if (payload.status === undefined) payload.status = 'active';
  if (payload.item_type === undefined) payload.item_type = 'asset';
  if (payload.metadata !== undefined && typeof payload.metadata !== 'object') payload.metadata = {};

  return payload;
}

function validateItemPayload(payload, { partial = false } = {}) {
  if (!partial || payload.item_code !== undefined) {
    if (!payload.item_code) return 'item_code is required';
  }
  if (!partial || payload.name !== undefined) {
    if (!payload.name) return 'name is required';
  }
  if (payload.item_type !== undefined && !ITEM_TYPES.has(payload.item_type)) {
    return 'item_type is invalid';
  }
  if (payload.status !== undefined && !STATUSES.has(payload.status)) {
    return 'status is invalid';
  }
  if (payload.reorder_point !== undefined && payload.reorder_point !== null && Number.isNaN(Number(payload.reorder_point))) {
    return 'reorder_point must be numeric';
  }
  return null;
}

function selectItems(query) {
  return query
    .leftJoin('asset_categories as c', 'items.category_id', 'c.id')
    .leftJoin('vendors as v', 'items.default_vendor_id', 'v.id')
    .select(
      'items.*',
      'c.name as category_name',
      'v.name as default_vendor_name',
    );
}

router.get('/', async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const { search, item_type, status, category_id, default_vendor_id } = req.query;

    let query = factoryScope(db('items'), req, 'items');

    if (search) {
      query = query.where((builder) => {
        builder
          .whereILike('items.item_code', `%${search}%`)
          .orWhereILike('items.name', `%${search}%`)
          .orWhereILike('items.barcode', `%${search}%`);
      });
    }
    if (item_type) query = query.where('items.item_type', item_type);
    if (status) query = query.where('items.status', status);
    if (category_id) query = query.where('items.category_id', category_id);
    if (default_vendor_id) query = query.where('items.default_vendor_id', default_vendor_id);

    const [{ count }] = await query.clone().count('items.id as count');
    const data = await selectItems(query.clone())
      .orderBy('items.name', 'asc')
      .limit(limit)
      .offset(offset);

    res.json({
      data,
      pagination: {
        page,
        limit,
        total: Number(count),
        totalPages: Math.ceil(Number(count) / limit),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const item = await selectItems(factoryScope(db('items'), req, 'items'))
      .where('items.id', req.params.id)
      .first();

    if (!item) return res.status(404).json({ error: 'Item not found' });
    return res.json(item);
  } catch (err) {
    return next(err);
  }
});

router.post('/', authorize(...WRITE_ROLES), async (req, res, next) => {
  try {
    const payload = normalizeItemPayload(req.body);
    const validationError = validateItemPayload(payload);
    if (validationError) return res.status(400).json({ error: validationError });

    const item = await db.transaction(async (trx) => {
      const [created] = await trx('items')
        .insert({
          ...payload,
          factory_id: req.factoryId,
          created_by: req.user?.id || null,
          updated_by: req.user?.id || null,
          metadata: JSON.stringify(payload.metadata || {}),
        })
        .returning('*');

      await logAudit({
        req,
        action: 'CREATE',
        entityType: 'item',
        entityId: created.id,
        newValues: created,
        db: trx,
      });

      return created;
    });

    return res.status(201).json(item);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'item_code already exists for this factory' });
    return next(err);
  }
});

router.put('/:id', authorize(...WRITE_ROLES), async (req, res, next) => {
  try {
    const existing = await factoryScope(db('items'), req, 'items')
      .where('items.id', req.params.id)
      .first();
    if (!existing) return res.status(404).json({ error: 'Item not found' });

    const payload = normalizeItemPayload(req.body);
    const validationError = validateItemPayload(payload, { partial: true });
    if (validationError) return res.status(400).json({ error: validationError });

    const updated = await db.transaction(async (trx) => {
      const [row] = await factoryScope(trx('items'), req, 'items')
        .where({ id: req.params.id })
        .update({
          ...payload,
          updated_by: req.user?.id || null,
          updated_at: new Date(),
          ...(payload.metadata !== undefined ? { metadata: JSON.stringify(payload.metadata || {}) } : {}),
        })
        .returning('*');

      await logAudit({
        req,
        action: 'UPDATE',
        entityType: 'item',
        entityId: row.id,
        oldValues: existing,
        newValues: row,
        db: trx,
      });

      return row;
    });

    return res.json(updated);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'item_code already exists for this factory' });
    return next(err);
  }
});

router.delete('/:id', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    const existing = await factoryScope(db('items'), req, 'items')
      .where('items.id', req.params.id)
      .first();
    if (!existing) return res.status(404).json({ error: 'Item not found' });

    const linkedAsset = await factoryScope(db('assets'), req, 'assets')
      .where('assets.item_id', req.params.id)
      .whereNull('assets.deleted_at')
      .first('assets.id');

    if (linkedAsset) {
      return res.status(409).json({ error: 'Item has linked assets and cannot be archived automatically' });
    }

    const updated = await db.transaction(async (trx) => {
      const [row] = await factoryScope(trx('items'), req, 'items')
        .where({ id: req.params.id })
        .update({ status: 'archived', updated_by: req.user?.id || null, updated_at: new Date() })
        .returning('*');

      await logAudit({
        req,
        action: 'DELETE',
        entityType: 'item',
        entityId: row.id,
        oldValues: existing,
        newValues: row,
        db: trx,
      });

      return row;
    });

    return res.json({ success: true, item: updated });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
