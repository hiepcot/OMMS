/**
 * Check-in / Check-out Routes
 * The Kinetic Vault v2.0 — Phase 2 Operations
 *
 * Endpoints:
 *   POST /api/assets/:id/checkout       — Giao thiết bị cho user
 *   POST /api/assets/:id/checkin        — Thu hồi thiết bị từ user
 *   GET  /api/assets/:id/transactions   — Lịch sử giao nhận của 1 asset
 *   GET  /api/transactions              — Lịch sử toàn hệ thống (SuperAdmin)
 */

const router = require('express').Router();
const db = require('../config/database');
const { logAudit } = require('../utils/helpers');
const { authenticate, authorize } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');

router.use(authenticate);

// ─── CHECKOUT ────────────────────────────────────────────────────────────────
// POST /api/assets/:id/checkout
router.post('/:id/checkout', authorize('SuperAdmin', 'Admin', 'SuperUser'), async (req, res, next) => {
  const trx = await db.transaction();
  try {
    const { id } = req.params;
    const { user_id, expected_return_date, notes } = req.body;

    if (!user_id) {
      await trx.rollback();
      return res.status(400).json({ error: 'user_id is required' });
    }

    // Fetch current asset state
    const asset = await factoryScope(trx('assets'), req)
      .where({ id })
      .whereNull('deleted_at')
      .first();

    if (!asset) {
      await trx.rollback();
      return res.status(404).json({ error: 'Asset not found' });
    }

    // Validate asset is available for checkout
    const allowedStatuses = ['In Storage', 'Active'];
    if (!allowedStatuses.includes(asset.current_status)) {
      await trx.rollback();
      return res.status(409).json({
        error: `Asset cannot be checked out. Current status: ${asset.current_status}`,
      });
    }
    if (asset.assigned_user_id) {
      await trx.rollback();
      return res.status(409).json({ error: 'Asset is already assigned to a user' });
    }

    // Validate target user exists (factoryScope ensures they are in same factory)
    const targetUser = await factoryScope(trx('users'), req).where({ id: user_id }).whereNull('deleted_at').first();
    if (!targetUser) {
      await trx.rollback();
      return res.status(404).json({ error: 'User not found in your factory' });
    }

    // Update asset
    const [updatedAsset] = await trx('assets')
      .where({ id })
      .update({
        assigned_user_id: user_id,
        department_id: targetUser.department_id || asset.department_id,
        current_status: 'Active',
        updated_at: new Date(),
      })
      .returning('*');

    // Create transaction record
    const [txn] = await trx('asset_transactions')
      .insert({
        asset_id: id,
        transaction_type: 'checkout',
        from_user_id: null,
        to_user_id: user_id,
        performed_by: req.user.id,
        notes: notes || null,
        expected_return_date: expected_return_date || null,
      })
      .returning('*');

    // Audit log
    await logAudit({
      userId: req.user.id,
      action: 'CHECKOUT',
      entityType: 'asset',
      entityId: id,
      oldValues: { assigned_user_id: asset.assigned_user_id, current_status: asset.current_status },
      newValues: { assigned_user_id: user_id, current_status: 'Active' },
      db: trx,
    });

    await trx.commit();

    res.json({
      message: `Asset checked out to ${targetUser.name}`,
      asset: updatedAsset,
      transaction: { ...txn, to_user_name: targetUser.name },
    });
  } catch (err) {
    await trx.rollback();
    next(err);
  }
});

// ─── CHECKIN ─────────────────────────────────────────────────────────────────
// POST /api/assets/:id/checkin
router.post('/:id/checkin', authorize('SuperAdmin', 'Admin', 'SuperUser'), async (req, res, next) => {
  const trx = await db.transaction();
  try {
    const { id } = req.params;
    const { condition, notes, new_status } = req.body;

    const asset = await factoryScope(trx('assets'), req)
      .where({ id })
      .whereNull('deleted_at')
      .first();

    if (!asset) {
      await trx.rollback();
      return res.status(404).json({ error: 'Asset not found' });
    }

    if (!asset.assigned_user_id) {
      await trx.rollback();
      return res.status(409).json({ error: 'Asset is not currently assigned to anyone' });
    }

    // Determine new status based on condition
    const statusMap = {
      Good: new_status || 'In Storage',
      Damaged: 'Maintenance',
      'Needs Repair': 'Maintenance',
      Lost: 'Lost',
    };
    const resolvedStatus = condition ? (statusMap[condition] || 'In Storage') : (new_status || 'In Storage');

    const previousUserId = asset.assigned_user_id;

    // Update asset
    const [updatedAsset] = await trx('assets')
      .where({ id })
      .update({
        assigned_user_id: null,
        current_status: resolvedStatus,
        updated_at: new Date(),
      })
      .returning('*');

    // Find the matching outstanding checkout transaction
    const lastCheckout = await trx('asset_transactions')
      .where({ asset_id: id, transaction_type: 'checkout' })
      .whereNull('actual_return_date')
      .orderBy('created_at', 'desc')
      .first();

    if (lastCheckout) {
      await trx('asset_transactions')
        .where({ id: lastCheckout.id })
        .update({ actual_return_date: new Date() });
    }

    // Create checkin transaction record
    const [txn] = await trx('asset_transactions')
      .insert({
        asset_id: id,
        transaction_type: 'checkin',
        from_user_id: previousUserId,
        to_user_id: null,
        performed_by: req.user.id,
        notes: notes || null,
        condition: condition || 'Good',
        actual_return_date: new Date(),
      })
      .returning('*');

    await logAudit({
      userId: req.user.id,
      action: 'CHECKIN',
      entityType: 'asset',
      entityId: id,
      oldValues: { assigned_user_id: previousUserId, current_status: asset.current_status },
      newValues: { assigned_user_id: null, current_status: resolvedStatus },
      db: trx,
    });

    await trx.commit();

    const prevUser = await db('users').where({ id: previousUserId }).first();
    res.json({
      message: `Asset checked in from ${prevUser?.name || 'user'}. New status: ${resolvedStatus}`,
      asset: updatedAsset,
      transaction: { ...txn, from_user_name: prevUser?.name },
    });
  } catch (err) {
    await trx.rollback();
    next(err);
  }
});

// ─── TRANSACTION HISTORY (per asset) ─────────────────────────────────────────
// GET /api/assets/:id/transactions
router.get('/:id/transactions', async (req, res, next) => {
  try {
    const { id } = req.params;

    const transactions = await factoryScope(db('asset_transactions as t').join('assets as a', 't.asset_id', 'a.id'), req, 'a')
      .select(
        't.*',
        db.raw("from_u.name as from_user_name"),
        db.raw("to_u.name as to_user_name"),
        db.raw("perf_u.name as performed_by_name"),
      )
      .leftJoin('users as from_u', 't.from_user_id', 'from_u.id')
      .leftJoin('users as to_u',   't.to_user_id',   'to_u.id')
      .leftJoin('users as perf_u', 't.performed_by',  'perf_u.id')
      .where('t.asset_id', id)
      .orderBy('t.created_at', 'desc')
      .limit(50);

    res.json({ data: transactions });
  } catch (err) { next(err); }
});

module.exports = router;
