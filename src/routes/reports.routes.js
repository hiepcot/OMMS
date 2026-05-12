/**
 * Reports Routes — Advanced Analytics
 * The Kinetic Vault v2.0 — Phase 2 Operations
 *
 * Endpoints:
 *   GET /api/reports/by-department    — Assets per department
 *   GET /api/reports/by-status        — Status distribution
 *   GET /api/reports/by-category      — Category breakdown
 *   GET /api/reports/eol-forecast     — EOL forecast (next 12 months)
 *   GET /api/reports/cost-summary     — Cost by department
 */

const router = require('express').Router();
const db = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');

router.use(authenticate);
router.use(authorize('SuperAdmin', 'Admin', 'SuperUser'));

// Helper: scope query by role (removed, rely on factoryScope)
function applyRbac(query, user) {
  return query;
}

// GET /api/reports/by-department
router.get('/by-department', async (req, res, next) => {
  try {
    let query = factoryScope(db('assets'), req, 'assets')
      .select('departments.name as department', db.raw('COUNT(*) as total'))
      .leftJoin('departments', 'assets.department_id', 'departments.id')
      .whereNull('assets.deleted_at')
      .where('assets.is_personnel', false)
      .groupBy('departments.name')
      .orderBy('total', 'desc');

    query = applyRbac(query, req.user);
    const data = await query;
    res.json({ data });
  } catch (err) { next(err); }
});

// GET /api/reports/by-status
router.get('/by-status', async (req, res, next) => {
  try {
    let query = factoryScope(db('assets'), req)
      .select('current_status as status', db.raw('COUNT(*) as total'))
      .whereNull('deleted_at')
      .where('is_personnel', false)
      .groupBy('current_status')
      .orderBy('total', 'desc');

    const data = await query;
    res.json({ data });
  } catch (err) { next(err); }
});

// GET /api/reports/by-category
router.get('/by-category', async (req, res, next) => {
  try {
    let query = factoryScope(db('assets'), req, 'assets')
      .select(
        'asset_categories.name as category',
        'asset_categories.icon',
        db.raw('COUNT(*) as total'),
        db.raw("SUM(CASE WHEN assets.current_status = 'Active' THEN 1 ELSE 0 END) as active_count"),
        db.raw("SUM(CASE WHEN assets.current_status = 'Maintenance' THEN 1 ELSE 0 END) as maintenance_count"),
      )
      .leftJoin('asset_categories', 'assets.category_id', 'asset_categories.id')
      .whereNull('assets.deleted_at')
      .where('assets.is_personnel', false)
      .groupBy('asset_categories.name', 'asset_categories.icon')
      .orderBy('total', 'desc');

    query = applyRbac(query, req.user);
    const data = await query;
    res.json({ data });
  } catch (err) { next(err); }
});

// GET /api/reports/eol-forecast
// Returns assets reaching EOL in each of the next 12 months
router.get('/eol-forecast', async (req, res, next) => {
  try {
    const now = new Date();
    const forecast = [];

    for (let i = 0; i < 12; i++) {
      const monthStart = new Date(now.getFullYear(), now.getMonth() + i, 1);
      const monthEnd   = new Date(now.getFullYear(), now.getMonth() + i + 1, 0);

      let query = factoryScope(db('assets'), req)
        .whereNull('deleted_at')
        .where('is_personnel', false)
        .where('warranty_expires', '>=', monthStart)
        .where('warranty_expires', '<=', monthEnd);

      const [{ count }] = await query.count('id as count');
      forecast.push({
        month: monthStart.toISOString().slice(0, 7), // YYYY-MM
        count: parseInt(count),
      });
    }

    res.json({ data: forecast });
  } catch (err) { next(err); }
});

// GET /api/reports/cost-summary
router.get('/cost-summary', async (req, res, next) => {
  try {
    let query = factoryScope(db('assets'), req, 'assets')
      .select(
        'departments.name as department',
        db.raw('COUNT(*) as asset_count'),
        db.raw('COALESCE(SUM(assets.purchase_cost), 0) as total_cost'),
        db.raw('COALESCE(AVG(assets.purchase_cost), 0) as avg_cost'),
        db.raw("COALESCE(SUM(CASE WHEN assets.current_status = 'Active' THEN assets.purchase_cost ELSE 0 END), 0) as active_value"),
      )
      .leftJoin('departments', 'assets.department_id', 'departments.id')
      .whereNull('assets.deleted_at')
      .where('assets.is_personnel', false)
      .groupBy('departments.name')
      .orderBy('total_cost', 'desc');

    query = applyRbac(query, req.user);
    const data = await query;

    const formattedData = data.map(row => ({
      ...row,
      total_cost: parseFloat(row.total_cost),
      avg_cost: parseFloat(row.avg_cost),
      active_value: parseFloat(row.active_value),
      asset_count: parseInt(row.asset_count),
    }));

    res.json({ data: formattedData });
  } catch (err) { next(err); }
});

module.exports = router;
