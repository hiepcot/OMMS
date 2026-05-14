/**
 * Factories Routes — Multi-Factory Management
 * GET  /api/factories       — List all factories
 * GET  /api/factories/:id   — Get factory details
 * PUT  /api/factories/:id   — Update factory (SuperAdmin)
 */

const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { logAudit } = require('../utils/helpers');

// GET /api/factories — List all active factories
router.get('/', authenticate, async (req, res, next) => {
  try {
    const factories = await db('factories')
      .where({ is_active: true })
      .select('id', 'code', 'name', 'address', 'is_active', 'created_at')
      .orderBy('code');

    // Add asset count per factory
    const counts = await db('assets')
      .select('factory_id')
      .count('* as count')
      .whereNull('deleted_at')
      .groupBy('factory_id');

    const countMap = {};
    counts.forEach(c => { countMap[c.factory_id] = parseInt(c.count); });

    const result = factories.map(f => ({
      ...f,
      asset_count: countMap[f.id] || 0,
    }));

    res.json(result);
  } catch (err) { next(err); }
});

// GET /api/factories/:id — Factory detail
router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const factory = await db('factories').where({ id: req.params.id }).first();
    if (!factory) return res.status(404).json({ error: 'Factory not found' });

    // Get stats
    const [assetCount] = await db('assets').where({ factory_id: factory.id }).whereNull('deleted_at').count('* as count');
    const [userCount] = await db('users').where({ factory_id: factory.id }).count('* as count');
    const [deptCount] = await db('departments').where({ factory_id: factory.id }).count('* as count');

    res.json({
      ...factory,
      stats: {
        assets: parseInt(assetCount.count),
        users: parseInt(userCount.count),
        departments: parseInt(deptCount.count),
      },
    });
  } catch (err) { next(err); }
});

// PUT /api/factories/:id — Update factory (SuperAdmin only)
router.put('/:id', authenticate, authorize('SuperAdmin'), async (req, res, next) => {
  try {
    const { name, address, is_active } = req.body;
    const old = await db('factories').where({ id: req.params.id }).first();
    if (!old) return res.status(404).json({ error: 'Factory not found' });

    const updated = await db('factories')
      .where({ id: req.params.id })
      .update({ name, address, is_active })
      .returning('*');

    await logAudit({ req, action: 'UPDATE', entityType: 'factory', entityId: req.params.id, oldValues: old, newValues: updated[0] });
    res.json(updated[0]);
  } catch (err) { next(err); }
});

module.exports = router;
