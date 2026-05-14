const router = require('express').Router();
const db = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');
const { logAudit } = require('../utils/helpers');
const { ok, created, AppError } = require('../shared/errors');

// Require auth for all routes
router.use(authenticate);

// GET /api/locations
router.get('/', async (req, res, next) => {
  try {
    const locations = await factoryScope(db('locations'), req).orderBy('name');
    return ok(res, locations);
  } catch (err) { next(err); }
});

// POST /api/locations
router.post('/', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    const { name, building, floor } = req.body;
    if (!name) throw AppError.badRequest('Name is required', 'NAME_REQUIRED');

    const targetFactoryId = req.body.factory_id || req.factoryId;
    const [loc] = await db('locations').insert({ name, building, floor, factory_id: targetFactoryId }).returning('*');

    await logAudit({
      req,
      factoryId: targetFactoryId,
      action: 'CREATE',
      entityType: 'location',
      entityId: loc.id,
      newValues: loc,
    });

    return created(res, loc);
  } catch (err) { next(err); }
});

// PUT /api/locations/:id
router.put('/:id', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    const existing = await factoryScope(db('locations'), req).where({ id: req.params.id }).first();
    if (!existing) throw AppError.notFound('Location not found');

    const updates = {};
    ['name', 'building', 'floor', 'factory_id'].forEach(f => {
      if (req.body[f] !== undefined) updates[f] = req.body[f];
    });

    const [loc] = await factoryScope(db('locations'), req).where({ id: req.params.id }).update(updates).returning('*');

    await logAudit({
      req,
      factoryId: loc.factory_id,
      action: 'UPDATE',
      entityType: 'location',
      entityId: loc.id,
      oldValues: existing,
      newValues: loc,
    });

    return ok(res, loc);
  } catch (err) { next(err); }
});

// DELETE /api/locations/:id
router.delete('/:id', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    const existing = await factoryScope(db('locations'), req).where({ id: req.params.id }).first();
    if (!existing) throw AppError.notFound('Location not found');

    const [{ count }] = await factoryScope(db('assets'), req).where({ location_id: req.params.id }).whereNull('deleted_at').count('id as count');
    if (parseInt(count) > 0) {
      throw AppError.badRequest(`Không thể xóa: ${count} tài sản đang ở vị trí này`, 'LOCATION_IN_USE');
    }

    await factoryScope(db('locations'), req).where({ id: req.params.id }).del();

    await logAudit({
      req,
      factoryId: existing.factory_id,
      action: 'DELETE',
      entityType: 'location',
      entityId: existing.id,
      oldValues: existing,
    });

    return ok(res, { message: 'Location deleted' });
  } catch (err) { next(err); }
});

module.exports = router;
