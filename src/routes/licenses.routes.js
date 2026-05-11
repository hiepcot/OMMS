/**
 * License Compliance Routes — The Kinetic Vault
 * Theo dõi license phần mềm và compliance status
 */
const router = require('express').Router();
const db = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');

router.use(authenticate);

// GET /api/licenses — Danh sách license với compliance info
router.get('/', async (req, res, next) => {
  try {
    const { search, status } = req.query;

    let query = factoryScope(db('assets'), req, 'assets')
      .select(
        'assets.*',
        'asset_categories.name as category_name',
        'departments.name as department_name',
        'users.name as assigned_user_name',
      )
      .join('asset_categories', 'assets.category_id', 'asset_categories.id')
      .leftJoin('departments', 'assets.department_id', 'departments.id')
      .leftJoin('users', 'assets.assigned_user_id', 'users.id')
      .where('asset_categories.name', 'ilike', '%license%')
      .whereNull('assets.deleted_at');

    if (search) {
      query = query.where(b => b
        .where('assets.name', 'ilike', `%${search}%`)
        .orWhere('assets.asset_tag', 'ilike', `%${search}%`)
      );
    }
    if (status) query = query.where('assets.current_status', status);

    const licenses = await query.orderBy('assets.warranty_expires', 'asc');

    // Enrich with compliance status
    const now = new Date();
    const enriched = licenses.map(l => {
      const expiry = l.warranty_expires ? new Date(l.warranty_expires) : null;
      const daysUntilExpiry = expiry
        ? Math.ceil((expiry - now) / (1000 * 60 * 60 * 24))
        : null;

      let complianceStatus = 'compliant';
      if (!l.assigned_user_id && !l.department_id) complianceStatus = 'unassigned';
      else if (daysUntilExpiry !== null && daysUntilExpiry < 0) complianceStatus = 'expired';
      else if (daysUntilExpiry !== null && daysUntilExpiry < 30) complianceStatus = 'expiring_soon';

      return { ...l, daysUntilExpiry, complianceStatus };
    });

    // Summary stats
    const stats = {
      total: enriched.length,
      compliant: enriched.filter(l => l.complianceStatus === 'compliant').length,
      expiringSoon: enriched.filter(l => l.complianceStatus === 'expiring_soon').length,
      expired: enriched.filter(l => l.complianceStatus === 'expired').length,
      unassigned: enriched.filter(l => l.complianceStatus === 'unassigned').length,
    };

    res.json({ data: enriched, stats });
  } catch (err) { next(err); }
});

// GET /api/licenses/summary — Compliance summary by department
router.get('/summary', async (req, res, next) => {
  try {
    const rows = await factoryScope(db('assets'), req, 'assets')
      .select(
        'departments.name as department',
        db.raw('COUNT(assets.id) as total_licenses'),
        db.raw(`COUNT(CASE WHEN assets.assigned_user_id IS NOT NULL THEN 1 END) as assigned`),
        db.raw(`COUNT(CASE WHEN assets.warranty_expires < NOW() THEN 1 END) as expired`),
        db.raw(`COUNT(CASE WHEN assets.warranty_expires BETWEEN NOW() AND NOW() + interval '30 days' THEN 1 END) as expiring_soon`),
        db.raw(`SUM(assets.purchase_cost) as total_cost`),
      )
      .join('asset_categories', 'assets.category_id', 'asset_categories.id')
      .leftJoin('departments', 'assets.department_id', 'departments.id')
      .where('asset_categories.name', 'ilike', '%license%')
      .whereNull('assets.deleted_at')
      .groupBy('departments.name')
      .orderBy('total_licenses', 'desc');

    res.json(rows.map(r => ({
      ...r,
      total_licenses: parseInt(r.total_licenses),
      assigned: parseInt(r.assigned),
      expired: parseInt(r.expired),
      expiring_soon: parseInt(r.expiring_soon),
      utilization: r.total_licenses > 0
        ? ((parseInt(r.assigned) / parseInt(r.total_licenses)) * 100).toFixed(0)
        : 0,
    })));
  } catch (err) { next(err); }
});

module.exports = router;
