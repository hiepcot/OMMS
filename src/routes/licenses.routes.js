/**
 * License Compliance Routes — The Kinetic Vault
 * Theo dõi license phần mềm và compliance status
 */
const router = require('express').Router();
const db = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');
const { logAudit } = require('../utils/helpers');

const { syncAllData } = require('../services/sync.service');

router.use(authenticate);

function getSeatCount(row) {
  return Math.max(parseInt(row.total_seats || 0, 10), 1);
}

function getAssignedCount(row) {
  return Math.max(parseInt(row.quantity_assigned || 0, 10), row.assigned_user_id ? 1 : 0);
}

function parseDetails(details) {
  if (!details) return {};
  if (typeof details === 'object') return details;
  try { return JSON.parse(details); } catch { return {}; }
}

function normalizeSoftwarePayload(body) {
  return {
    name: String(body.name || '').trim(),
    vendor: body.vendor ? String(body.vendor).trim() : null,
    version: body.version ? String(body.version).trim() : null,
    category: body.category ? String(body.category).trim() : 'Software',
    status: body.status || 'Active',
    metadata: JSON.stringify(body.metadata || {}),
  };
}

function normalizeEntitlementPayload(body) {
  return {
    software_id: body.software_id,
    source_asset_id: body.source_asset_id || null,
    entitlement_code: body.entitlement_code || null,
    purchase_date: body.purchase_date || null,
    seats_purchased: body.seats_purchased !== undefined ? parseInt(body.seats_purchased, 10) : 1,
    expiry_date: body.expiry_date || null,
    contract_number: body.contract_number || null,
    vendor: body.vendor || null,
    cost: body.cost !== undefined ? Number(body.cost) : 0,
    currency: body.currency || 'USD',
    status: body.status || 'Active',
    notes: body.notes || null,
    metadata: JSON.stringify(body.metadata || {}),
  };
}

function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

async function getNormalizedComplianceRows(req) {
  const entitlements = await factoryScope(db('license_entitlements as le'), req, 'le')
    .join('software as s', 'le.software_id', 's.id')
    .leftJoin(
      db('license_assignments as la')
        .where('status', 'Active')
        .whereNull('revoked_at')
        .select('entitlement_id')
        .count('id as assigned_seats')
        .groupBy('entitlement_id')
        .as('assignments'),
      'assignments.entitlement_id',
      'le.id',
    )
    .whereNull('le.deleted_at')
    .whereNull('s.deleted_at')
    .select(
      'le.id',
      'le.factory_id',
      'le.entitlement_code',
      'le.seats_purchased',
      'le.expiry_date',
      'le.contract_number',
      'le.cost',
      'le.currency',
      'le.status',
      's.name as software_name',
      's.vendor',
      's.version',
      's.category',
      db.raw('COALESCE(assignments.assigned_seats, 0)::INTEGER as assigned_seats'),
    )
    .orderBy('le.expiry_date', 'asc');

  const now = new Date();
  return entitlements.map(row => {
    const expiry = row.expiry_date ? new Date(row.expiry_date) : null;
    const daysUntilExpiry = expiry ? Math.ceil((expiry - now) / (1000 * 60 * 60 * 24)) : null;
    const totalSeats = parseInt(row.seats_purchased || 0, 10);
    const assignedSeats = parseInt(row.assigned_seats || 0, 10);
    let complianceStatus = 'compliant';
    if (assignedSeats > totalSeats) complianceStatus = 'over_assigned';
    else if (daysUntilExpiry !== null && daysUntilExpiry < 0) complianceStatus = 'expired';
    else if (daysUntilExpiry !== null && daysUntilExpiry < 30) complianceStatus = 'expiring_soon';
    else if (assignedSeats === 0) complianceStatus = 'unassigned';

    return {
      ...row,
      totalSeats,
      assignedSeats,
      availableSeats: Math.max(totalSeats - assignedSeats, 0),
      daysUntilExpiry,
      complianceStatus,
    };
  });
}

// GET /api/licenses — Danh sách license với compliance info
router.get('/', async (req, res, next) => {
  try {
    const { search, status } = req.query;

    // ─── CENTRALIZED SYNC ───────────────────────────────────
    await syncAllData(req);
    // ────────────────────────────────────────────────────────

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
      .where(b => b
        .where('asset_categories.name', 'ilike', '%license%')
        .orWhere('asset_categories.name', 'ilike', '%phần mềm%')
        .orWhere('asset_categories.name', 'ilike', '%software%')
      )
      .whereNull('assets.deleted_at');

    if (search) {
      query = query.where(b => b
        .where('assets.name', 'ilike', `%${search}%`)
        .orWhere('assets.asset_tag', 'ilike', `%${search}%`)
      );
    }
    if (status) query = query.where('assets.current_status', status);

    const licenses = await query.orderBy('assets.warranty_expires', 'asc');
    const licenseIds = licenses.map(l => l.id);
    const assignmentRows = licenseIds.length > 0
      ? await factoryScope(db('license_assignments as la'), req, 'la')
        .select(
          'la.*',
          'employees.full_name',
          'employees.email',
          'employees.department_name',
          'departments.name as department'
        )
        .join('assets', 'la.license_id', 'assets.id')
        .leftJoin('employees', 'la.employee_id', 'employees.id')
        .leftJoin('departments', 'employees.department_id', 'departments.id')
        .whereIn('la.license_id', licenseIds)
        .where('la.status', 'Active')
        .whereRaw('la.factory_id = assets.factory_id')
        .whereNull('la.revoked_at')
      : [];
    const assignmentsByLicense = assignmentRows.reduce((acc, row) => {
      if (!acc[row.license_id]) acc[row.license_id] = [];
      acc[row.license_id].push(row);
      return acc;
    }, {});

    // Enrich with compliance status
    const now = new Date();
    const enriched = licenses.map(l => {
      const expiry = l.warranty_expires ? new Date(l.warranty_expires) : null;
      const daysUntilExpiry = expiry
        ? Math.ceil((expiry - now) / (1000 * 60 * 60 * 24))
        : null;

      const assignedPeople = assignmentsByLicense[l.id] || [];
      const assignedSeats = assignedPeople.length;
      const totalSeats = Math.max(getSeatCount(l), assignedSeats);

      let complianceStatus = 'compliant';
      if (assignedSeats === 0 && !l.department_id) complianceStatus = 'unassigned';
      else if (daysUntilExpiry !== null && daysUntilExpiry < 0) complianceStatus = 'expired';
      else if (daysUntilExpiry !== null && daysUntilExpiry < 30) complianceStatus = 'expiring_soon';

      return { ...l, assignedPeople, totalSeats, assignedSeats, daysUntilExpiry, complianceStatus };
    });

    // Summary stats
    const totalSeats = enriched.reduce((sum, l) => sum + l.totalSeats, 0);
    const assignedSeats = enriched.reduce((sum, l) => sum + l.assignedSeats, 0);
    const stats = {
      total: totalSeats,
      compliant: assignedSeats,
      expiringSoon: enriched.filter(l => l.complianceStatus === 'expiring_soon').length,
      expired: enriched.filter(l => l.complianceStatus === 'expired').length,
      unassigned: Math.max(totalSeats - assignedSeats, 0),
    };

    res.json({ data: enriched, stats });
  } catch (err) { next(err); }
});

// GET /api/licenses/summary — Compliance summary by department
router.get('/summary', async (req, res, next) => {
  try {
    const base = factoryScope(db('license_assignments as la'), req, 'la')
      .select(
        db.raw('COALESCE(departments.name, employees.department_name, ?) as department', ['Unassigned']),
        'la.id',
        'assets.warranty_expires',
        'assets.purchase_cost'
      )
      .join('assets', 'la.license_id', 'assets.id')
      .leftJoin('employees', 'la.employee_id', 'employees.id')
      .leftJoin('departments', 'employees.department_id', 'departments.id')
      .where('la.status', 'Active')
      .whereRaw('la.factory_id = assets.factory_id')
      .whereNull('la.revoked_at')
      .whereNull('assets.deleted_at')
      .as('x');

    const rows = await db(base)
      .select(
        'department',
        db.raw('COUNT(id) as total_licenses'),
        db.raw('COUNT(id) as assigned'),
        db.raw(`COUNT(CASE WHEN warranty_expires < NOW() THEN 1 END) as expired`),
        db.raw(`COUNT(CASE WHEN warranty_expires BETWEEN NOW() AND NOW() + interval '30 days' THEN 1 END) as expiring_soon`),
        db.raw(`COALESCE(SUM(purchase_cost), 0) as total_cost`),
      )
      .groupBy('department')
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

// GET /api/licenses/software-summary — Summary by software name
router.get('/software-summary', async (req, res, next) => {
  try {
    const licenseRows = await factoryScope(db('assets'), req, 'assets')
      .select(
        'assets.id',
        'assets.name',
        'assets.total_seats',
        'assets.quantity_assigned',
      )
      .join('asset_categories', 'assets.category_id', 'asset_categories.id')
      .where(b => b
        .where('asset_categories.name', 'ilike', '%license%')
        .orWhere('asset_categories.name', 'ilike', '%phần mềm%')
        .orWhere('asset_categories.name', 'ilike', '%software%')
      )
      .whereNull('assets.deleted_at');

    const licenseIds = licenseRows.map(row => row.id);
    const assignmentCounts = licenseIds.length > 0
      ? await factoryScope(db('license_assignments as la'), req, 'la')
        .join('assets', 'la.license_id', 'assets.id')
        .whereIn('la.license_id', licenseIds)
        .where('la.status', 'Active')
        .whereRaw('la.factory_id = assets.factory_id')
        .whereNull('la.revoked_at')
        .whereNull('assets.deleted_at')
        .groupBy('assets.name')
        .select('assets.name')
        .count('la.id as assigned_count')
      : [];

    const assignedByName = assignmentCounts.reduce((acc, row) => {
      acc[row.name] = parseInt(row.assigned_count, 10) || 0;
      return acc;
    }, {});

    const grouped = licenseRows.reduce((acc, row) => {
      if (!acc[row.name]) acc[row.name] = { software_name: row.name, pools: 0, total_seats: 0 };
      acc[row.name].pools += 1;
      acc[row.name].total_seats += parseInt(row.total_seats || 0, 10);
      return acc;
    }, {});

    const summary = Object.values(grouped)
      .map(row => {
        const assigned = assignedByName[row.software_name] || 0;
        const totalSeats = Math.max(row.total_seats, assigned);
        return {
          ...row,
          assigned_seats: assigned,
          available_seats: Math.max(totalSeats - assigned, 0),
        };
      })
      .sort((a, b) => String(a.software_name || '').localeCompare(String(b.software_name || '')));

    res.json(summary);
  } catch (err) { next(err); }
});

// GET /api/licenses/software - normalized software master
router.get('/software', async (req, res, next) => {
  try {
    const { search, status } = req.query;
    let query = factoryScope(db('software'), req, 'software')
      .whereNull('deleted_at');

    if (search) {
      query = query.where(b => b
        .where('name', 'ilike', `%${search}%`)
        .orWhere('vendor', 'ilike', `%${search}%`)
        .orWhere('version', 'ilike', `%${search}%`));
    }
    if (status) query = query.where('status', status);

    const rows = await query.orderBy('name', 'asc').orderBy('version', 'asc');
    res.json({ data: rows });
  } catch (err) { next(err); }
});

// POST /api/licenses/software - create normalized software master record
router.post('/software', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    const payload = normalizeSoftwarePayload(req.body);
    if (!payload.name) return res.status(400).json({ error: 'Software name is required' });

    const [software] = await db('software')
      .insert({
        ...payload,
        factory_id: req.factoryId,
        created_by: req.user?.id || null,
      })
      .returning('*');

    await logAudit({
      req,
      action: 'CREATE',
      entityType: 'software',
      entityId: software.id,
      newValues: software,
      factoryId: software.factory_id,
    });

    res.status(201).json(software);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Software already exists for this factory, vendor, and version' });
    next(err);
  }
});

// GET /api/licenses/entitlements - normalized license entitlements
router.get('/entitlements', async (req, res, next) => {
  try {
    const rows = await factoryScope(db('license_entitlements as le'), req, 'le')
      .join('software as s', 'le.software_id', 's.id')
      .whereNull('le.deleted_at')
      .whereNull('s.deleted_at')
      .select(
        'le.*',
        's.name as software_name',
        's.vendor as software_vendor',
        's.version as software_version',
        's.category as software_category',
      )
      .orderBy('le.expiry_date', 'asc');

    res.json({ data: rows });
  } catch (err) { next(err); }
});

// POST /api/licenses/entitlements - create normalized entitlement record
router.post('/entitlements', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    const payload = normalizeEntitlementPayload(req.body);
    if (!payload.software_id) return res.status(400).json({ error: 'software_id is required' });
    if (Number.isNaN(payload.seats_purchased) || payload.seats_purchased < 0) {
      return res.status(400).json({ error: 'seats_purchased must be zero or greater' });
    }

    const software = await factoryScope(db('software'), req, 'software')
      .where({ id: payload.software_id })
      .whereNull('deleted_at')
      .first();
    if (!software) return res.status(404).json({ error: 'Software not found' });

    const [entitlement] = await db('license_entitlements')
      .insert({
        ...payload,
        factory_id: software.factory_id || req.factoryId,
        created_by: req.user?.id || null,
      })
      .returning('*');

    await logAudit({
      req,
      action: 'CREATE',
      entityType: 'license_entitlement',
      entityId: entitlement.id,
      newValues: entitlement,
      factoryId: entitlement.factory_id,
    });

    res.status(201).json(entitlement);
  } catch (err) { next(err); }
});

// GET /api/licenses/compliance - normalized compliance dashboard data
router.get('/compliance', async (req, res, next) => {
  try {
    const rows = await getNormalizedComplianceRows(req);
    const stats = {
      entitlements: rows.length,
      totalSeats: rows.reduce((sum, row) => sum + row.totalSeats, 0),
      assignedSeats: rows.reduce((sum, row) => sum + row.assignedSeats, 0),
      availableSeats: rows.reduce((sum, row) => sum + row.availableSeats, 0),
      overAssigned: rows.filter(row => row.complianceStatus === 'over_assigned').length,
      expiringSoon: rows.filter(row => row.complianceStatus === 'expiring_soon').length,
      expired: rows.filter(row => row.complianceStatus === 'expired').length,
      unassigned: rows.filter(row => row.complianceStatus === 'unassigned').length,
    };

    res.json({ data: rows, stats });
  } catch (err) { next(err); }
});

// GET /api/licenses/compliance/export - CSV export for normalized compliance
router.get('/compliance/export', async (req, res, next) => {
  try {
    const rows = await getNormalizedComplianceRows(req);
    const headers = [
      'software_name',
      'vendor',
      'version',
      'entitlement_code',
      'total_seats',
      'assigned_seats',
      'available_seats',
      'expiry_date',
      'days_until_expiry',
      'compliance_status',
      'cost',
      'currency',
    ];
    const csvRows = [
      headers.join(','),
      ...rows.map(row => [
        row.software_name,
        row.vendor,
        row.version,
        row.entitlement_code,
        row.totalSeats,
        row.assignedSeats,
        row.availableSeats,
        row.expiry_date,
        row.daysUntilExpiry,
        row.complianceStatus,
        row.cost,
        row.currency,
      ].map(csvEscape).join(',')),
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="license-compliance.csv"');
    res.send(csvRows.join('\n'));
  } catch (err) { next(err); }
});

// POST /api/licenses/sync-repair — Sửa lỗi và đồng bộ dữ liệu License từ Staff Roster
router.post('/sync-repair', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    const staff = await factoryScope(db('staff_roster'), req, 'staff_roster')
      .where({ status: 'Active' })
      .whereNotNull('email')
      .whereNull('deleted_at');

    if (staff.length === 0) return res.json({ message: 'Không có nhân sự nào để đồng bộ', fixed: 0 });

    let swCat = await db('asset_categories').where('name', 'ilike', 'Software License').first();
    if (!swCat) [swCat] = await db('asset_categories').insert({ name: 'Software License', icon: 'description' }).returning('*');

    const factories = [...new Set(staff.map(s => s.factory_id))];
    let fixed = 0;
    const changedLicenses = [];

    for (const fId of factories) {
      const staffInFactory = staff.filter(s => s.factory_id === fId);
      const count = staffInFactory.length;

      let o365 = await db('assets')
        .where({ category_id: swCat.id, factory_id: fId })
        .where('name', 'ilike', 'Office 365')
        .whereNull('deleted_at')
        .first();

      if (o365) {
        const [updated] = await db('assets').where({ id: o365.id, factory_id: fId }).update({
          total_seats: count,
          quantity_assigned: count,
          updated_at: new Date()
        }).returning('*');
        changedLicenses.push({ before: o365, after: updated });
        fixed++;
      } else {
        const autoTag = `LIC-AUTO-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
        const [created] = await db('assets').insert({
          asset_tag: autoTag, name: 'Office 365', category_id: swCat.id, factory_id: fId,
          total_seats: count, quantity_assigned: count, current_status: 'Active', item_type: 'asset',
          notes: `Tạo tự động qua công cụ Repair Data cho ${count} nhân sự.`
        }).returning('*');
        changedLicenses.push({ before: null, after: created });
        fixed++;
      }
    }
    for (const change of changedLicenses) {
      await logAudit({
        req,
        action: change.before ? 'UPDATE' : 'CREATE',
        entityType: 'license',
        entityId: change.after.id,
        oldValues: change.before,
        newValues: change.after,
        factoryId: change.after.factory_id,
      });
    }
    res.json({ success: true, message: `Đã đồng bộ ${fixed} bản ghi License cho ${staff.length} nhân sự.`, fixed });
  } catch (err) { next(err); }
});

module.exports = router;
