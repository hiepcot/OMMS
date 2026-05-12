/**
 * Bulk Operations Routes
 * The Kinetic Vault v2.0 — Phase 2 Operations
 *
 * Endpoints:
 *   POST /api/assets/bulk          — Thực hiện bulk action
 *   GET  /api/assets/export        — Export CSV/XLSX
 */

const router = require('express').Router();
const db = require('../config/database');
const { logAudit, parsePagination } = require('../utils/helpers');
const { authenticate, authorize } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');
const XLSX = require('xlsx');

router.use(authenticate);

// ─── BULK OPERATIONS ─────────────────────────────────────────────────────────
// POST /api/assets/bulk
router.post('/bulk', authorize('SuperAdmin', 'Admin', 'SuperUser'), async (req, res, next) => {
  const trx = await db.transaction();
  try {
    const { ids, action, payload = {} } = req.body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      await trx.rollback();
      return res.status(400).json({ error: 'ids must be a non-empty array' });
    }
    if (!action) {
      await trx.rollback();
      return res.status(400).json({ error: 'action is required' });
    }

    // Validate assets exist and user has access
    let query = factoryScope(trx('assets'), req).whereIn('id', ids).whereNull('deleted_at');
    const assets = await query.select('*');

    if (assets.length === 0) {
      await trx.rollback();
      if (action === 'delete') {
        return res.status(404).json({ error: 'You cannot delete the stuff in this stage' });
      }
      return res.status(404).json({ error: 'No accessible assets found for given IDs' });
    }

    const accessibleIds = assets.map(a => a.id);
    let results = { affected: accessibleIds.length, action, errors: [] };

    // ── Status Update ──────────────────────────────────────────────────────
    if (action === 'status_update') {
      const { status } = payload;
      const validStatuses = ['Active', 'Maintenance', 'Wait Scrap', 'In Storage', 'Lost', 'Decommissioned'];
      if (!status || !validStatuses.includes(status)) {
        await trx.rollback();
        return res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
      }

      await trx('assets').whereIn('id', accessibleIds).update({
        current_status: status,
        updated_at: new Date(),
      });

      for (const asset of assets) {
        await logAudit({
          userId: req.user.id,
          action: 'BULK_STATUS_UPDATE',
          entityType: 'asset',
          entityId: asset.id,
          oldValues: { current_status: asset.current_status },
          newValues: { current_status: status },
          db: trx,
        });
      }
    }

    // ── Bulk Assign ────────────────────────────────────────────────────────
    else if (action === 'assign') {
      const { user_id, department_id } = payload;
      const updates = { updated_at: new Date() };

      if (user_id) {
        const targetUser = await trx('users').where({ id: user_id }).whereNull('deleted_at').first();
        if (!targetUser) {
          await trx.rollback();
          return res.status(404).json({ error: 'Target user not found' });
        }
        updates.assigned_user_id = user_id;
        updates.current_status = 'Active';
        if (targetUser.department_id) updates.department_id = targetUser.department_id;
      }
      if (department_id) {
        updates.department_id = department_id;
      }

      await trx('assets').whereIn('id', accessibleIds).update(updates);

      for (const asset of assets) {
        await logAudit({
          userId: req.user.id,
          action: 'BULK_ASSIGN',
          entityType: 'asset',
          entityId: asset.id,
          oldValues: { assigned_user_id: asset.assigned_user_id, department_id: asset.department_id },
          newValues: updates,
          db: trx,
        });
      }
    }

    // ── Soft Delete ────────────────────────────────────────────────────────
    else if (action === 'delete') {
      if (req.user.role !== 'SuperAdmin') {
        await trx.rollback();
        return res.status(403).json({ error: 'Only SuperAdmin can bulk delete assets' });
      }

      // Step 1: Assets NOT in Wait Scrap -> Move to Wait Scrap
      const toScrap = assets.filter(a => a.current_status !== 'Wait Scrap').map(a => a.id);
      if (toScrap.length > 0) {
        await trx('assets').whereIn('id', toScrap).update({
          current_status: 'Wait Scrap',
          assigned_user_id: null,
          updated_at: new Date(),
        });
      }

      // Step 2: Assets ALREADY in Wait Scrap -> Decommissioned
      const toDecommission = assets.filter(a => a.current_status === 'Wait Scrap').map(a => a.id);
      if (toDecommission.length > 0) {
        await trx('assets').whereIn('id', toDecommission).update({
          deleted_at: new Date(),
          current_status: 'Decommissioned',
          assigned_user_id: null,
          updated_at: new Date(),
        });
      }

      for (const asset of assets) {
        const isScraping = asset.current_status !== 'Wait Scrap';
        await logAudit({
          userId: req.user.id,
          action: isScraping ? 'UPDATE' : 'BULK_DELETE',
          entityType: 'asset',
          entityId: asset.id,
          oldValues: { current_status: asset.current_status },
          newValues: isScraping 
            ? { current_status: 'Wait Scrap' } 
            : { deleted_at: new Date(), current_status: 'Decommissioned' },
          db: trx,
        });
      }
    }

    else {
      await trx.rollback();
      return res.status(400).json({ error: `Unknown action: ${action}` });
    }

    await trx.commit();
    res.json({ success: true, ...results });
  } catch (err) {
    await trx.rollback();
    next(err);
  }
});

// ─── EXPORT ───────────────────────────────────────────────────────────────────
// GET /api/assets/export?format=csv|xlsx&ids=...&status=...&category_id=...
router.get('/export', async (req, res, next) => {
  try {
    const { format = 'csv', ids, search, category_id, status, department_id } = req.query;

    // Build query (same RBAC logic as list)
    let query = factoryScope(db('assets'), req, 'assets')
      .select(
        'assets.asset_tag',
        'assets.name',
        'asset_categories.name as category',
        'assets.current_status as status',
        'users.name as assigned_to',
        'departments.name as department',
        'locations.name as location',
        db.raw("TO_CHAR(assets.purchase_cost, 'FM999,999,999') as purchase_cost"),
        db.raw("TO_CHAR(assets.start_using_date, 'YYYY-MM-DD') as start_using_date"),
        db.raw("TO_CHAR(assets.warranty_expires, 'YYYY-MM-DD') as warranty_expires"),
        'assets.notes',
      )
      .leftJoin('asset_categories', 'assets.category_id', 'asset_categories.id')
      .leftJoin('users', 'assets.assigned_user_id', 'users.id')
      .leftJoin('departments', 'assets.department_id', 'departments.id')
      .leftJoin('locations', 'assets.location_id', 'locations.id')
      .whereNull('assets.deleted_at');

    // RBAC
    if (req.user.role === 'User') {
      query = query.where('assets.assigned_user_id', req.user.id);
    }

    // Filters
    if (ids) {
      const idArr = ids.split(',').filter(Boolean);
      if (idArr.length) query = query.whereIn('assets.id', idArr);
    }
    if (search) {
      query = query.where(b => b
        .where('assets.name', 'ilike', `%${search}%`)
        .orWhere('assets.asset_tag', 'ilike', `%${search}%`)
      );
    }
    if (category_id) query = query.where('assets.category_id', category_id);
    if (status) query = query.where('assets.current_status', status);
    if (department_id) query = query.where('assets.department_id', department_id);

    const rows = await query.orderBy('assets.asset_tag', 'asc').limit(10000);

    const timestamp = new Date().toISOString().slice(0, 10);
    const filename = `kinetic-vault-assets-${timestamp}`;

    if (format === 'xlsx') {
      // Build XLSX workbook
      const headers = [
        'Asset Tag', 'Name', 'Category', 'Status', 'Assigned To',
        'Department', 'Location', 'Purchase Cost', 'Start Using', 'Warranty Expires', 'Notes',
      ];
      const data = rows.map(r => [
        r.asset_tag, r.name, r.category, r.status, r.assigned_to,
        r.department, r.location, r.purchase_cost, r.start_using_date, r.warranty_expires, r.notes,
      ]);

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet([headers, ...data]);

      // Style header row
      ws['!cols'] = [10, 30, 20, 15, 25, 20, 20, 15, 15, 18, 30].map(w => ({ wch: w }));
      XLSX.utils.book_append_sheet(wb, ws, 'Assets');

      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

      res.set({
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}.xlsx"`,
        'Content-Length': buf.length,
      });
      return res.send(buf);
    }

    // Default: CSV
    const csvHeaders = [
      'Asset Tag', 'Name', 'Category', 'Status', 'Assigned To',
      'Department', 'Location', 'Purchase Cost', 'Start Using', 'Warranty Expires', 'Notes',
    ];
    const csvRows = rows.map(r => [
      r.asset_tag, r.name, r.category, r.status, r.assigned_to,
      r.department, r.location, r.purchase_cost, r.start_using_date, r.warranty_expires,
      (r.notes || '').replace(/"/g, '""'),
    ].map(v => `"${v ?? ''}"`).join(','));

    const csv = [csvHeaders.join(','), ...csvRows].join('\n');

    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}.csv"`,
    });
    return res.send('\uFEFF' + csv); // BOM for UTF-8 Excel compatibility

  } catch (err) { next(err); }
});

module.exports = router;
