const router = require('express').Router();
const db = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { logAudit } = require('../utils/helpers');
const { ok, created, AppError } = require('../shared/errors');

// GET /api/categories
router.get('/', async (req, res, next) => {
  try {
    const categories = await db('asset_categories').orderBy('name');
    // Add asset count per category
    const counts = await db('assets')
      .select('category_id')
      .count('id as count')
      .whereNull('deleted_at')
      .groupBy('category_id');
    
    const countMap = {};
    counts.forEach(c => { countMap[c.category_id] = parseInt(c.count); });

    const result = categories.map(cat => ({
      ...cat,
      asset_count: countMap[cat.id] || 0,
    }));

    return ok(res, result);
  } catch (err) { next(err); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const category = await db('asset_categories').where({ id: req.params.id }).first();
    if (!category) throw AppError.notFound('Category not found');
    return ok(res, category);
  } catch (err) { next(err); }
});

// POST /api/categories — Create (SuperAdmin)
router.post('/', authenticate, authorize('SuperAdmin'), async (req, res, next) => {
  try {
    const { name, icon, default_eol_years } = req.body;
    if (!name) throw AppError.badRequest('Name is required', 'NAME_REQUIRED');

    const [cat] = await db('asset_categories')
      .insert({ name, icon: icon || 'devices', default_eol_years: default_eol_years || 5 })
      .returning('*');

    await logAudit({
      req,
      action: 'CREATE',
      entityType: 'asset_category',
      entityId: cat.id,
      newValues: cat,
    });

    return created(res, cat);
  } catch (err) { next(err); }
});

// PUT /api/categories/:id — Update (SuperAdmin)
router.put('/:id', authenticate, authorize('SuperAdmin'), async (req, res, next) => {
  try {
    const existing = await db('asset_categories').where({ id: req.params.id }).first();
    if (!existing) throw AppError.notFound('Category not found');

    const updates = {};
    ['name', 'icon', 'default_eol_years'].forEach(f => {
      if (req.body[f] !== undefined) updates[f] = req.body[f];
    });

    const [cat] = await db('asset_categories').where({ id: req.params.id }).update(updates).returning('*');

    await logAudit({
      req,
      action: 'UPDATE',
      entityType: 'asset_category',
      entityId: cat.id,
      oldValues: existing,
      newValues: cat,
    });

    return ok(res, cat);
  } catch (err) { next(err); }
});

// DELETE /api/categories/:id — Delete (SuperAdmin)
router.delete('/:id', authenticate, authorize('SuperAdmin'), async (req, res, next) => {
  try {
    const existing = await db('asset_categories').where({ id: req.params.id }).first();
    if (!existing) throw AppError.notFound('Category not found');

    // Check if any assets use this category
    const [{ count }] = await db('assets').where({ category_id: req.params.id }).whereNull('deleted_at').count('id as count');
    if (parseInt(count) > 0) {
      throw AppError.badRequest(`Không thể xóa: ${count} tài sản đang sử dụng danh mục này`, 'CATEGORY_IN_USE');
    }

    await db('asset_categories').where({ id: req.params.id }).del();

    await logAudit({
      req,
      action: 'DELETE',
      entityType: 'asset_category',
      entityId: existing.id,
      oldValues: existing,
    });

    return ok(res, { message: 'Category deleted' });
  } catch (err) { next(err); }
});

module.exports = router;
