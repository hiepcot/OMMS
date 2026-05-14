const router = require('express').Router();
const db = require('../config/database');
const { authenticate } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');

// Apply authentication to all dashboard routes
router.use(authenticate);

// Helper: apply RBAC department filter to a knex query on the assets table
function applyRbacFilter(query, user, assetTableAlias = 'assets') {
  if (user.role === 'User') {
    return query.where('assigned_user_id', user.id);
  }
  return query; // SuperAdmin, Admin, SuperUser see all in factory
}

// GET /api/dashboard/stats
router.get('/stats', async (req, res, next) => {
  try {
    const [totalAssets] = await applyRbacFilter(factoryScope(db('assets'), req).where({ is_personnel: false }).whereNull('deleted_at'), req.user).count('id as count');
    const [totalValue] = await applyRbacFilter(factoryScope(db('assets'), req).where({ is_personnel: false }).whereNull('deleted_at'), req.user).sum('purchase_cost as total');
    const [activeDevices] = await applyRbacFilter(factoryScope(db('assets'), req).where({ current_status: 'Active', is_personnel: false }).whereNull('deleted_at'), req.user).count('id as count');
    const [toReplace] = await applyRbacFilter(factoryScope(db('assets'), req).where({ current_status: 'Wait Scrap', is_personnel: false }).whereNull('deleted_at'), req.user).count('id as count');
    const [activeEmployees] = await factoryScope(db('employees'), req, 'employees')
      .where({ status: 'Active' })
      .whereNull('deleted_at')
      .count('id as count');
    const [officeSeats] = await factoryScope(db('license_assignments as la'), req, 'la')
      .where('la.status', 'Active')
      .whereNull('la.revoked_at')
      .count('la.id as count');

    const total = parseInt(totalAssets.count);
    const active = parseInt(activeDevices.count);

    res.json({
      totalAssets: total,
      totalValue: parseFloat(totalValue.total) || 0,
      activePercentage: total > 0 ? ((active / total) * 100).toFixed(1) : 0,
      assetsToReplace: parseInt(toReplace.count),
      totalEmployees: parseInt(activeEmployees.count),
      officeLicenseDemand: parseInt(officeSeats.count),
    });
  } catch (err) { next(err); }
});

// GET /api/dashboard/distribution
router.get('/distribution', async (req, res, next) => {
  try {
    let query = factoryScope(db('assets'), req, 'assets')
      .select('departments.name as department', 'departments.id as department_id')
      .count('assets.id as count')
      .leftJoin('departments', 'assets.department_id', 'departments.id')
      .whereNull('assets.deleted_at')
      .where('assets.is_personnel', false)
      .groupBy('departments.name', 'departments.id')
      .orderBy('count', 'desc');

    query = applyRbacFilter(query, req.user);
    const data = await query;

    const total = data.reduce((sum, d) => sum + parseInt(d.count), 0);
    const distribution = data.map((d) => ({
      department_id: d.department_id || null,
      department: d.department || 'Unassigned',
      count: parseInt(d.count),
      percentage: total > 0 ? ((parseInt(d.count) / total) * 100).toFixed(0) : 0,
    }));

    res.json(distribution);
  } catch (err) { next(err); }
});

// GET /api/dashboard/alerts — AI Predictive Alerts
router.get('/alerts', async (req, res, next) => {
  try {
    // End-of-Life alerts
    const eolAssets = await factoryScope(db('assets'), req, 'assets')
      .select('assets.*', 'asset_categories.name as category_name', 'asset_categories.default_eol_years')
      .join('asset_categories', 'assets.category_id', 'asset_categories.id')
      .whereNull('assets.deleted_at')
      .where('assets.is_personnel', false)
      .whereRaw(`assets.start_using_date + (asset_categories.default_eol_years || ' years')::interval < NOW() + interval '30 days'`)
      .where('assets.current_status', '!=', 'Decommissioned')
      .limit(10);

    // Maintenance alerts
    const maintenanceAssets = await factoryScope(db('assets'), req, 'assets')
      .select('assets.name', 'assets.asset_tag', 'assets.details')
      .where({ current_status: 'Maintenance', is_personnel: false })
      .whereNull('deleted_at')
      .limit(5);

    // Unused license detection
    const unusedLicenses = await factoryScope(db('assets'), req, 'assets')
      .select('assets.name', 'departments.name as dept_name')
      .join('asset_categories', 'assets.category_id', 'asset_categories.id')
      .leftJoin('departments', 'assets.department_id', 'departments.id')
      .where('asset_categories.name', 'Software License')
      .whereNull('assets.assigned_user_id')
      .whereNull('assets.deleted_at')
      .limit(5);

    const alerts = [];

    if (eolAssets.length > 0) {
      alerts.push({
        type: 'warning',
        icon: 'schedule',
        message: `${eolAssets.length} device(s) reaching End-of-Life cycle next month.`,
        items: eolAssets.map(a => a.name),
      });
    }

    maintenanceAssets.forEach(a => {
      alerts.push({
        type: 'info',
        icon: 'build',
        message: `${a.name} (${a.asset_tag}) requires maintenance. Firmware update available.`,
      });
    });

    if (unusedLicenses.length > 0) {
      const depts = [...new Set(unusedLicenses.map(l => l.dept_name).filter(Boolean))];
      alerts.push({
        type: 'info',
        icon: 'description',
        message: `${unusedLicenses.length} unused software licenses detected in ${depts.join(', ')} department.`,
      });
    }

    res.json(alerts);
  } catch (err) { next(err); }
});

// GET /api/dashboard/recent-allocations
router.get('/recent-allocations', async (req, res, next) => {
  try {
    const recent = await factoryScope(db('audit_logs'), req, 'audit_logs')
      .select(
        'audit_logs.*',
        'users.name as user_name',
        'users.avatar_url'
      )
      .leftJoin('users', 'audit_logs.user_id', 'users.id')
      .where('audit_logs.entity_type', 'asset')
      .whereIn('audit_logs.action', ['CREATE', 'ASSIGN', 'UPDATE'])
      .orderBy('audit_logs.created_at', 'desc')
      .limit(10);

    res.json(recent);
  } catch (err) { next(err); }
});

// GET /api/dashboard/category-stats
router.get('/category-stats', async (req, res, next) => {
  try {
    const stats = await factoryScope(db('assets'), req, 'assets')
      .select('asset_categories.name as category', 'asset_categories.id as category_id', 'asset_categories.icon')
      .count('assets.id as count')
      .sum('assets.purchase_cost as total_value')
      .join('asset_categories', 'assets.category_id', 'asset_categories.id')
      .whereNull('assets.deleted_at')
      .where('assets.is_personnel', false)
      .groupBy('asset_categories.name', 'asset_categories.id', 'asset_categories.icon')
      .orderBy('count', 'desc');

    res.json(stats);
  } catch (err) { next(err); }
});

module.exports = router;
