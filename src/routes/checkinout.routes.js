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

const WRITE_ROLES = ['SuperAdmin', 'Admin', 'SuperUser'];

function lifecycleForStatus(status) {
  const lifecycleMap = {
    'In Storage': 'available',
    Active: 'available',
    Maintenance: 'repair',
    Lost: 'lost',
    'Wait Scrap': 'retired',
    Decommissioned: 'disposed',
  };
  return lifecycleMap[status] || 'available';
}

async function loadAssetForUpdate(trx, req, id) {
  return factoryScope(trx('assets'), req)
    .where({ id })
    .whereNull('deleted_at')
    .forUpdate()
    .first();
}

async function loadTargetUser(trx, req, userId) {
  if (!userId) return null;
  return factoryScope(trx('users'), req)
    .where({ id: userId })
    .whereNull('deleted_at')
    .first();
}

async function getActiveAssignment(trx, assetId) {
  return trx('asset_assignments')
    .where({ asset_id: assetId, status: 'Active' })
    .whereNull('returned_at')
    .forUpdate()
    .first();
}

async function createActiveAssignment(trx, req, asset, targetUser, notes, source = 'manual') {
  const [assignment] = await trx('asset_assignments')
    .insert({
      asset_id: asset.id,
      employee_id: targetUser.employee_id || null,
      user_id: targetUser.id,
      assigned_at: new Date(),
      status: 'Active',
      source,
      assigned_by: req.user?.id || null,
      factory_id: asset.factory_id,
      notes: notes || null,
    })
    .returning('*');
  return assignment;
}

async function closeActiveAssignment(trx, assignment, status, notes) {
  if (!assignment) return null;
  const [updated] = await trx('asset_assignments')
    .where({ id: assignment.id })
    .update({
      status,
      returned_at: new Date(),
      notes: notes || assignment.notes || null,
      updated_at: new Date(),
    })
    .returning('*');
  return updated;
}

async function writeAssetTransaction(trx, req, assetId, input) {
  const [txn] = await trx('asset_transactions')
    .insert({
      asset_id: assetId,
      transaction_type: input.transactionType,
      from_user_id: input.fromUserId || null,
      to_user_id: input.toUserId || null,
      performed_by: req.user.id,
      notes: input.notes || null,
      condition: input.condition || null,
      expected_return_date: input.expectedReturnDate || null,
      actual_return_date: input.actualReturnDate || null,
    })
    .returning('*');
  return txn;
}

// ─── CHECKOUT ────────────────────────────────────────────────────────────────
// POST /api/assets/:id/checkout
router.post('/:id/checkout', authorize(...WRITE_ROLES), async (req, res, next) => {
  const trx = await db.transaction();
  try {
    const { id } = req.params;
    const { user_id, expected_return_date, notes } = req.body;

    if (!user_id) {
      await trx.rollback();
      return res.status(400).json({ error: 'user_id is required' });
    }

    // Fetch current asset state
    const asset = await loadAssetForUpdate(trx, req, id);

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
    const targetUser = await loadTargetUser(trx, req, user_id);
    if (!targetUser) {
      await trx.rollback();
      return res.status(404).json({ error: 'User not found in your factory' });
    }

    // Update asset
    const [updatedAsset] = await factoryScope(trx('assets'), req)
      .where({ id })
      .update({
        assigned_user_id: user_id,
        department_id: targetUser.department_id || asset.department_id,
        current_status: 'Active',
        lifecycle_status: 'assigned',
        updated_at: new Date(),
      })
      .returning('*');

    const assignment = await createActiveAssignment(trx, req, asset, targetUser, notes);
    const txn = await writeAssetTransaction(trx, req, id, {
      transactionType: 'checkout',
      toUserId: user_id,
      notes,
      expectedReturnDate: expected_return_date || null,
    });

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

    await logAudit({
      userId: req.user.id,
      action: 'ASSIGN',
      entityType: 'asset_assignment',
      entityId: assignment.id,
      newValues: assignment,
      db: trx,
    });

    await trx.commit();

    res.json({
      message: `Asset checked out to ${targetUser.name}`,
      asset: updatedAsset,
      assignment,
      transaction: { ...txn, to_user_name: targetUser.name },
    });
  } catch (err) {
    await trx.rollback();
    next(err);
  }
});

// ─── CHECKIN ─────────────────────────────────────────────────────────────────
// POST /api/assets/:id/checkin
router.post('/:id/checkin', authorize(...WRITE_ROLES), async (req, res, next) => {
  const trx = await db.transaction();
  try {
    const { id } = req.params;
    const { condition, notes, new_status } = req.body;

    const asset = await loadAssetForUpdate(trx, req, id);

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
    const activeAssignment = await getActiveAssignment(trx, id);

    // Update asset
    const [updatedAsset] = await factoryScope(trx('assets'), req)
      .where({ id })
      .update({
        assigned_user_id: null,
        current_status: resolvedStatus,
        lifecycle_status: lifecycleForStatus(resolvedStatus),
        updated_at: new Date(),
      })
      .returning('*');

    const assignmentStatus = condition === 'Lost' ? 'Lost' : (condition === 'Damaged' || condition === 'Needs Repair' ? 'Damaged' : 'Returned');
    const closedAssignment = await closeActiveAssignment(trx, activeAssignment, assignmentStatus, notes);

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

    const txn = await writeAssetTransaction(trx, req, id, {
      transactionType: 'checkin',
      fromUserId: previousUserId,
      notes,
      condition: condition || 'Good',
      actualReturnDate: new Date(),
    });

    await logAudit({
      userId: req.user.id,
      action: 'CHECKIN',
      entityType: 'asset',
      entityId: id,
      oldValues: { assigned_user_id: previousUserId, current_status: asset.current_status },
      newValues: { assigned_user_id: null, current_status: resolvedStatus },
      db: trx,
    });

    if (closedAssignment) {
      await logAudit({
        userId: req.user.id,
        action: 'UNASSIGN',
        entityType: 'asset_assignment',
        entityId: closedAssignment.id,
        oldValues: activeAssignment,
        newValues: closedAssignment,
        db: trx,
      });
    }

    await trx.commit();

    const prevUser = await factoryScope(db('users'), req).where({ id: previousUserId }).first();
    res.json({
      message: `Asset checked in from ${prevUser?.name || 'user'}. New status: ${resolvedStatus}`,
      asset: updatedAsset,
      assignment: closedAssignment,
      transaction: { ...txn, from_user_name: prevUser?.name },
    });
  } catch (err) {
    await trx.rollback();
    next(err);
  }
});

// POST /api/assets/:id/transfer
router.post('/:id/transfer', authorize(...WRITE_ROLES), async (req, res, next) => {
  const trx = await db.transaction();
  try {
    const { id } = req.params;
    const { to_user_id, notes } = req.body;
    if (!to_user_id) {
      await trx.rollback();
      return res.status(400).json({ error: 'to_user_id is required' });
    }

    const asset = await loadAssetForUpdate(trx, req, id);
    if (!asset) {
      await trx.rollback();
      return res.status(404).json({ error: 'Asset not found' });
    }
    if (!asset.assigned_user_id) {
      await trx.rollback();
      return res.status(409).json({ error: 'Asset is not currently assigned' });
    }

    const targetUser = await loadTargetUser(trx, req, to_user_id);
    if (!targetUser) {
      await trx.rollback();
      return res.status(404).json({ error: 'Target user not found in your factory' });
    }
    if (asset.assigned_user_id === to_user_id) {
      await trx.rollback();
      return res.status(409).json({ error: 'Asset is already assigned to this user' });
    }

    const activeAssignment = await getActiveAssignment(trx, id);
    const closedAssignment = await closeActiveAssignment(trx, activeAssignment, 'Transferred', notes);
    const [updatedAsset] = await factoryScope(trx('assets'), req)
      .where({ id })
      .update({
        assigned_user_id: to_user_id,
        department_id: targetUser.department_id || asset.department_id,
        current_status: 'Active',
        lifecycle_status: 'assigned',
        updated_at: new Date(),
      })
      .returning('*');
    const newAssignment = await createActiveAssignment(trx, req, asset, targetUser, notes);
    const txn = await writeAssetTransaction(trx, req, id, {
      transactionType: 'checkout',
      fromUserId: asset.assigned_user_id,
      toUserId: to_user_id,
      notes: notes || 'Transfer assignment',
    });

    await logAudit({
      userId: req.user.id,
      action: 'TRANSFER',
      entityType: 'asset_assignment',
      entityId: newAssignment.id,
      oldValues: closedAssignment || activeAssignment || { assigned_user_id: asset.assigned_user_id },
      newValues: newAssignment,
      db: trx,
    });

    await trx.commit();
    return res.json({
      message: `Asset transferred to ${targetUser.name}`,
      asset: updatedAsset,
      previous_assignment: closedAssignment,
      assignment: newAssignment,
      transaction: { ...txn, to_user_name: targetUser.name },
    });
  } catch (err) {
    await trx.rollback();
    return next(err);
  }
});

async function closeAssignmentWithStatus(req, res, next, statusConfig) {
  const trx = await db.transaction();
  try {
    const { id } = req.params;
    const { notes } = req.body || {};
    const asset = await loadAssetForUpdate(trx, req, id);
    if (!asset) {
      await trx.rollback();
      return res.status(404).json({ error: 'Asset not found' });
    }
    if (!asset.assigned_user_id) {
      await trx.rollback();
      return res.status(409).json({ error: 'Asset is not currently assigned' });
    }

    const activeAssignment = await getActiveAssignment(trx, id);
    const [updatedAsset] = await factoryScope(trx('assets'), req)
      .where({ id })
      .update({
        assigned_user_id: null,
        current_status: statusConfig.assetStatus,
        lifecycle_status: lifecycleForStatus(statusConfig.assetStatus),
        updated_at: new Date(),
      })
      .returning('*');
    const assignment = await closeActiveAssignment(trx, activeAssignment, statusConfig.assignmentStatus, notes);
    const txn = await writeAssetTransaction(trx, req, id, {
      transactionType: 'checkin',
      fromUserId: asset.assigned_user_id,
      notes,
      condition: statusConfig.condition,
      actualReturnDate: new Date(),
    });

    await logAudit({
      userId: req.user.id,
      action: 'UNASSIGN',
      entityType: 'asset_assignment',
      entityId: assignment?.id || id,
      oldValues: activeAssignment || { assigned_user_id: asset.assigned_user_id },
      newValues: assignment || { status: statusConfig.assignmentStatus },
      db: trx,
    });

    await trx.commit();
    return res.json({
      message: statusConfig.message,
      asset: updatedAsset,
      assignment,
      transaction: txn,
    });
  } catch (err) {
    await trx.rollback();
    return next(err);
  }
}

router.post('/:id/return', authorize(...WRITE_ROLES), (req, res, next) => closeAssignmentWithStatus(req, res, next, {
  assignmentStatus: 'Returned',
  assetStatus: 'In Storage',
  condition: 'Good',
  message: 'Asset returned to storage',
}));

router.post('/:id/lost', authorize(...WRITE_ROLES), (req, res, next) => closeAssignmentWithStatus(req, res, next, {
  assignmentStatus: 'Lost',
  assetStatus: 'Lost',
  condition: 'Lost',
  message: 'Asset marked as lost',
}));

router.post('/:id/damaged', authorize(...WRITE_ROLES), (req, res, next) => closeAssignmentWithStatus(req, res, next, {
  assignmentStatus: 'Damaged',
  assetStatus: 'Maintenance',
  condition: 'Damaged',
  message: 'Asset returned as damaged and moved to maintenance',
}));

router.post('/:id/assignments/:assignmentId/handover', authorize(...WRITE_ROLES), async (req, res, next) => {
  try {
    const { document_url } = req.body || {};
    const assignment = await factoryScope(
      db('asset_assignments as aa').join('assets as a', 'aa.asset_id', 'a.id'),
      req,
      'a',
    )
      .where('aa.id', req.params.assignmentId)
      .where('aa.asset_id', req.params.id)
      .select('aa.*')
      .first();

    if (!assignment) return res.status(404).json({ error: 'Assignment not found' });

    const [updated] = await db('asset_assignments')
      .where({ id: assignment.id })
      .update({
        handover_document_url: document_url || assignment.handover_document_url || null,
        handover_confirmed_at: new Date(),
        handover_confirmed_by: req.user?.id || null,
        updated_at: new Date(),
      })
      .returning('*');

    await logAudit({
      req,
      action: 'UPDATE',
      entityType: 'asset_assignment',
      entityId: updated.id,
      oldValues: assignment,
      newValues: updated,
    });

    return res.json({ success: true, assignment: updated });
  } catch (err) {
    return next(err);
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
