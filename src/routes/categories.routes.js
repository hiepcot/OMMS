const router = require('express').Router();
const db = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');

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

    res.json(result);
  } catch (err) { next(err); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const category = await db('asset_categories').where({ id: req.params.id }).first();
    if (!category) return res.status(404).json({ error: 'Category not found' });
    res.json(category);
  } catch (err) { next(err); }
});

// POST /api/categories — Create (SuperAdmin)
router.post('/', authenticate, authorize('SuperAdmin'), async (req, res, next) => {
  try {
    const { name, icon, default_eol_years } = req.body;
    if (!name) return res.status(400).json({ error: 'Name is required' });

    const [cat] = await db('asset_categories')
      .insert({ name, icon: icon || 'devices', default_eol_years: default_eol_years || 5 })
      .returning('*');
    res.status(201).json(cat);
  } catch (err) { next(err); }
});

// PUT /api/categories/:id — Update (SuperAdmin)
router.put('/:id', authenticate, authorize('SuperAdmin'), async (req, res, next) => {
  try {
    const updates = {};
    ['name', 'icon', 'default_eol_years'].forEach(f => {
      if (req.body[f] !== undefined) updates[f] = req.body[f];
    });

    const [cat] = await db('asset_categories').where({ id: req.params.id }).update(updates).returning('*');
    res.json(cat);
  } catch (err) { next(err); }
});

// DELETE /api/categories/:id — Delete (SuperAdmin)
router.delete('/:id', authenticate, authorize('SuperAdmin'), async (req, res, next) => {
  try {
    // Check if any assets use this category
    const [{ count }] = await db('assets').where({ category_id: req.params.id }).whereNull('deleted_at').count('id as count');
    if (parseInt(count) > 0) {
      return res.status(400).json({ error: `Không thể xóa: ${count} tài sản đang sử dụng danh mục này` });
    }

    await db('asset_categories').where({ id: req.params.id }).del();
    res.json({ message: 'Category deleted' });
  } catch (err) { next(err); }
});

module.exports = router;
