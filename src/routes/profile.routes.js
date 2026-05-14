const router = require('express').Router();
const db = require('../config/database');
const bcrypt = require('bcryptjs');
const { authenticate } = require('../middleware/auth');
const { logAudit } = require('../utils/helpers');
const { ok, AppError } = require('../shared/errors');

// GET /api/profile
router.get('/', authenticate, async (req, res, next) => {
  try {
    const user = await db('users')
      .select('users.id', 'users.name', 'users.email', 'users.role', 'users.department_id',
        'users.status', 'users.avatar_url', 'users.created_at', 'departments.name as department_name', 'users.factory_id', 'factories.name as factory_name')
      .leftJoin('departments', 'users.department_id', 'departments.id')
      .leftJoin('factories', 'users.factory_id', 'factories.id')
      .where({ 'users.id': req.user.id })
      .whereNull('users.deleted_at')
      .first();

    if (!user) throw AppError.notFound('User not found');
    return ok(res, user);
  } catch (err) { next(err); }
});

// PUT /api/profile — Update name, avatar
router.put('/', authenticate, async (req, res, next) => {
  try {
    const existing = await db('users').where({ id: req.user.id }).whereNull('deleted_at').first();
    if (!existing) throw AppError.notFound('User not found');

    const updates = {};
    ['name', 'avatar_url'].forEach(f => {
      if (req.body[f] !== undefined) updates[f] = req.body[f];
    });

    const [updatedUser] = await db('users')
      .where({ id: req.user.id })
      .update(updates)
      .returning(['id', 'name', 'email', 'role', 'avatar_url']);

    await logAudit({
      req,
      action: 'UPDATE',
      entityType: 'user',
      entityId: updatedUser.id,
      oldValues: { name: existing.name, avatar_url: existing.avatar_url },
      newValues: updatedUser,
    });

    return ok(res, updatedUser);
  } catch (err) { next(err); }
});

// PUT /api/profile/password — Change password
router.put('/password', authenticate, async (req, res, next) => {
  try {
    const { old_password, new_password } = req.body;
    if (!old_password || !new_password) throw AppError.badRequest('Old and new password required', 'MISSING_PASSWORDS');
    if (new_password.length < 6) throw AppError.badRequest('Password must be at least 6 characters', 'PASSWORD_TOO_SHORT');

    const user = await db('users').where({ id: req.user.id }).first();
    const match = await bcrypt.compare(old_password, user.password_hash);
    if (!match) throw new AppError('Mật khẩu hiện tại không đúng', 401, 'WRONG_PASSWORD');

    const password_hash = await bcrypt.hash(new_password, 10);
    await db('users').where({ id: req.user.id }).update({ password_hash });

    await logAudit({
      req,
      action: 'UPDATE',
      entityType: 'user',
      entityId: req.user.id,
      oldValues: { password_hash: '[redacted]' },
      newValues: { password_changed: true },
    });

    return ok(res, { message: 'Password updated successfully' });
  } catch (err) { next(err); }
});

module.exports = router;
