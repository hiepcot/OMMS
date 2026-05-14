const router = require('express').Router();
const db = require('../config/database');
const { logAudit, parsePagination } = require('../utils/helpers');
const { authenticate, authorize } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');
const { ok, created, AppError, paginationMeta } = require('../shared/errors');

// Auth required for all user routes
// Auth required for all user routes
router.use(authenticate);
router.use(authorize('SuperAdmin', 'Admin'));

// GET /api/users
router.get('/', async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const { search, role, department_id } = req.query;

    let query = factoryScope(db('users'), req, 'users')
      .select('users.id', 'users.name', 'users.email', 'users.role', 'users.status',
        'users.avatar_url', 'users.created_at', 'users.department_id', 'departments.name as department_name', 'users.factory_id')
      .leftJoin('departments', 'users.department_id', 'departments.id')
      .whereNull('users.deleted_at');

    if (search) query = query.where((b) => b.where('users.name', 'ilike', `%${search}%`).orWhere('users.email', 'ilike', `%${search}%`));
    if (role) query = query.where('users.role', role);
    if (department_id) query = query.where('users.department_id', department_id);

    const [{ count }] = await query.clone().clearSelect().count('users.id as count');
    const users = await query.orderBy('users.name').limit(limit).offset(offset);

    return ok(res, users, paginationMeta(count, page, limit));
  } catch (err) { next(err); }
});

// GET /api/users/:id
router.get('/:id', async (req, res, next) => {
  try {
    const user = await factoryScope(db('users'), req, 'users')
      .select('users.*', 'departments.name as department_name')
      .leftJoin('departments', 'users.department_id', 'departments.id')
      .where('users.id', req.params.id)
      .whereNull('users.deleted_at')
      .first();
    if (!user) throw AppError.notFound('User not found');

    const [{ count: assetCount }] = await factoryScope(db('assets'), req, 'assets').where({ assigned_user_id: req.params.id }).whereNull('deleted_at').count('id as count');
    return ok(res, { ...user, assigned_assets: parseInt(assetCount) });
  } catch (err) { next(err); }
});

// POST /api/users
router.post('/', async (req, res, next) => {
  try {
    const { name, email, role, department_id, status, factory_id } = req.body;
    const bcrypt = require('bcryptjs');
    const password_hash = await bcrypt.hash('changeme', 10);

    const targetFactoryId = req.user.role === 'SuperAdmin' ? (factory_id || req.factoryId) : req.factoryId;
    if (!targetFactoryId) throw AppError.badRequest('factory_id is required', 'FACTORY_REQUIRED');

    const [newUser] = await db('users')
      .insert({ name, email, password_hash, role: role || 'User', department_id: department_id || null, status: status || 'Active', factory_id: targetFactoryId })
      .returning(['id', 'name', 'email', 'role', 'status', 'factory_id']);

    await logAudit({
      req,
      factoryId: targetFactoryId,
      action: 'CREATE',
      entityType: 'user',
      entityId: newUser.id,
      newValues: newUser,
    });

    return created(res, newUser);
  } catch (err) { next(err); }
});

// PUT /api/users/:id
router.put('/:id', async (req, res, next) => {
  try {
    const existing = await factoryScope(db('users'), req).where({ id: req.params.id }).whereNull('deleted_at').first();
    if (!existing) throw AppError.notFound('User not found');

    const updates = {};
    ['name', 'email', 'role', 'department_id', 'status', 'avatar_url', 'factory_id'].forEach((f) => {
      if (req.body[f] !== undefined) updates[f] = req.body[f] || null;
    });

    if (req.user.role !== 'SuperAdmin') {
      delete updates.factory_id;
      // Also prevent Admin from elevating users to SuperAdmin
      if (updates.role === 'SuperAdmin') delete updates.role;
    }

    const [updatedUser] = await factoryScope(db('users'), req).where({ id: req.params.id }).update(updates).returning('*');

    await logAudit({
      req,
      factoryId: updatedUser.factory_id,
      action: 'UPDATE',
      entityType: 'user',
      entityId: updatedUser.id,
      oldValues: existing,
      newValues: updatedUser,
    });

    return ok(res, updatedUser);
  } catch (err) { next(err); }
});

// PUT /api/users/:id/reset-password
router.put('/:id/reset-password', async (req, res, next) => {
  try {
    const bcrypt = require('bcryptjs');
    const password_hash = await bcrypt.hash('changeme', 10);
    const existing = await factoryScope(db('users'), req).where({ id: req.params.id }).whereNull('deleted_at').first();
    if (!existing) throw AppError.notFound('User not found');

    await factoryScope(db('users'), req).where({ id: req.params.id }).update({ password_hash });

    await logAudit({
      req,
      factoryId: existing.factory_id,
      action: 'UPDATE',
      entityType: 'user',
      entityId: existing.id,
      oldValues: { password_hash: '[redacted]' },
      newValues: { password_reset: true },
    });

    return ok(res, { message: 'Password reset to "changeme"' });
  } catch (err) { next(err); }
});

// DELETE /api/users/:id — OFFBOARDING ONLY
// ⚠️ Must be called via the Offboarding workflow (requires X-Offboarding-Confirm header)
// Direct deletion without the header is blocked to prevent accidental data loss
router.delete('/:id', async (req, res, next) => {
  const trx = await db.transaction();
  try {
    const userId = req.params.id;

    // ── Guard: Only allow via Offboarding modal (not direct API call) ─────────
    if (req.headers['x-offboarding-confirm'] !== 'true') {
      await trx.rollback();
      throw AppError.forbidden(
        'Không thể xóa user trực tiếp. Vui lòng sử dụng quy trình Offboarding để thu hồi tài sản và vô hiệu hóa tài khoản.',
        'USE_OFFBOARDING_FLOW',
      );
    }

    // Prevent self-deletion
    if (userId === req.user.id) {
      await trx.rollback();
      throw AppError.badRequest('Không thể offboard chính mình', 'SELF_OFFBOARD');
    }

    const existingUser = await factoryScope(db('users').transacting(trx), req)
      .where({ id: userId })
      .whereNull('deleted_at')
      .first();
    if (!existingUser) {
      await trx.rollback();
      throw AppError.notFound('User not found');
    }

    // 1. Get all assigned assets
    const assets = await factoryScope(db('assets').transacting(trx), req)
      .where({ assigned_user_id: userId })
      .whereNull('deleted_at');

    // 2. Unassign and move to In Storage
    if (assets.length > 0) {
      await factoryScope(db('assets').transacting(trx), req)
        .where({ assigned_user_id: userId })
        .update({ assigned_user_id: null, current_status: 'In Storage' });

      // Create audit logs for each asset
      const auditLogs = assets.map(a => ({
        user_id: req.user.id,
        action: 'CHECKIN',
        entity_type: 'asset',
        entity_id: a.id,
        old_values: JSON.stringify({ assigned_user_id: userId, current_status: a.current_status }),
        new_values: JSON.stringify({ assigned_user_id: null, current_status: 'In Storage' }),
        factory_id: req.factoryId
      }));
      await db('audit_logs').transacting(trx).insert(auditLogs);
    }

    // 3. Update user to Inactive and set deleted_at
    const [updatedUser] = await factoryScope(db('users').transacting(trx), req)
      .where({ id: userId })
      .update({ deleted_at: new Date(), status: 'Inactive' })
      .returning('*');

    if (updatedUser) {
      await logAudit({
        req,
        db: trx,
        factoryId: updatedUser.factory_id,
        action: 'DELETE',
        entityType: 'user',
        entityId: updatedUser.id,
        oldValues: existingUser,
        newValues: { id: updatedUser.id, status: 'Inactive', deleted_at: updatedUser.deleted_at },
      });
    }

    await trx.commit();
    return ok(res, { message: 'User offboarded successfully', assets_recovered: assets.length });
  } catch (err) {
    await trx.rollback();
    next(err);
  }
});

module.exports = router;
