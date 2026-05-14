const router = require('express').Router();
const db = require('../config/database');
const bcrypt = require('bcryptjs');
const { authenticate } = require('../middleware/auth');
const { logAudit } = require('../utils/helpers');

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

    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (err) { next(err); }
});

// PUT /api/profile — Update name, avatar
router.put('/', authenticate, async (req, res, next) => {
  try {
    const existing = await db('users')
      .where({ id: req.user.id })
      .whereNull('deleted_at')
      .first();
    if (!existing) return res.status(404).json({ error: 'User not found' });

    const updates = {};
    ['name', 'avatar_url'].forEach(f => {
      if (req.body[f] !== undefined) updates[f] = req.body[f];
    });

    const [user] = await db('users')
      .where({ id: req.user.id })
      .update(updates)
      .returning(['id', 'name', 'email', 'role', 'avatar_url']);

    await logAudit({
      req,
      action: 'UPDATE',
      entityType: 'user',
      entityId: user.id,
      oldValues: { name: existing.name, avatar_url: existing.avatar_url },
      newValues: user,
    });

    res.json(user);
  } catch (err) { next(err); }
});

// PUT /api/profile/password — Change password
router.put('/password', authenticate, async (req, res, next) => {
  try {
    const { old_password, new_password } = req.body;
    if (!old_password || !new_password) {
      return res.status(400).json({ error: 'Old and new password required' });
    }
    if (new_password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const user = await db('users').where({ id: req.user.id }).first();
    const match = await bcrypt.compare(old_password, user.password_hash);
    if (!match) return res.status(401).json({ error: 'Mật khẩu hiện tại không đúng' });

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

    res.json({ message: 'Password updated successfully' });
  } catch (err) { next(err); }
});

module.exports = router;
