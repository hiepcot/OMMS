const router = require('express').Router();
const bcrypt = require('bcryptjs');
const db = require('../config/database');
const { authenticate, authorize, generateToken, JWT_SECRET } = require('../middleware/auth');
const { getPermissionMatrix, getUserPermissions } = require('../core/rbac');
const { loginLimiter } = require('../middleware/rateLimiter');
const { logAudit } = require('../utils/helpers');

// ── Local login ──────────────────────────────────────────────────────────────
router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    const user = await db('users')
      .select('users.*', 'factories.name as factory_name')
      .leftJoin('factories', 'users.factory_id', 'factories.id')
      .where({ 'users.email': email, 'users.deleted_at': null })
      .first();

    if (!user) return res.status(401).json({ error: 'Invalid credentials' });
    if (user.status === 'Inactive' || user.is_active === false) {
      return res.status(403).json({ error: 'Account is inactive' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Invalid credentials' });

    const token = generateToken(user);

    let department_name = null;
    if (user.department_id) {
      const dept = await db('departments').where({ id: user.department_id }).first();
      department_name = dept?.name || null;
    }

    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, department_id: user.department_id, department_name, factory_id: user.factory_id, factory_name: user.factory_name },
    });
  } catch (err) { next(err); }
});

// ── Domain (LDAP/Active Directory) login ─────────────────────────────────────
router.post('/login/ldap', loginLimiter, async (req, res, next) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password required' });
    }

    const { authenticateLdap, LDAP_CONFIG } = require('../middleware/ldap.auth');
    if (!LDAP_CONFIG.enabled) {
      return res.status(400).json({ error: 'Domain login is not enabled on this server' });
    }

    const { user, token } = await authenticateLdap(username, password);
    res.json({ token, user, source: 'ldap' });
  } catch (err) {
    if (['Invalid credentials', 'User not found in directory'].includes(err.message)) {
      return res.status(401).json({ error: err.message });
    }
    next(err);
  }
});

// ── LDAP connection test (SuperAdmin only) ────────────────────────────────────
router.get('/ldap/status', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'SuperAdmin') return res.status(403).json({ error: 'Forbidden' });
    const { testLdapConnection, LDAP_CONFIG } = require('../middleware/ldap.auth');
    const result = await testLdapConnection();
    res.json({ ...result, config: { url: LDAP_CONFIG.url, baseDN: LDAP_CONFIG.baseDN, enabled: LDAP_CONFIG.enabled } });
  } catch (err) { next(err); }
});

// ── Register (SuperAdmin only) ───────────────────────────────────────────────
router.post('/register', authenticate, authorize('SuperAdmin'), async (req, res, next) => {
  try {
    const { name, email, password, role, department_id } = req.body;
    const password_hash = await bcrypt.hash(password || 'changeme', 10);
    const [user] = await db('users')
      .insert({ name, email, password_hash, role: role || 'Employee', department_id, factory_id: req.factoryId })
      .returning(['id', 'name', 'email', 'role', 'factory_id']);
    await logAudit({ req, action: 'CREATE', entityType: 'user', entityId: user.id, newValues: user });
    res.status(201).json(user);
  } catch (err) { next(err); }
});

// ── Get current user ──────────────────────────────────────────────────────────
router.get('/me', authenticate, async (req, res, next) => {
  try {
    const user = await db('users')
      .select('users.id', 'users.name', 'users.email', 'users.role',
        'users.department_id', 'users.status', 'users.avatar_url',
        'departments.name as department_name', 'users.factory_id', 'factories.name as factory_name')
      .leftJoin('departments', 'users.department_id', 'departments.id')
      .leftJoin('factories', 'users.factory_id', 'factories.id')
      .where({ 'users.id': req.user.id, 'users.deleted_at': null })
      .first();
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (err) { next(err); }
});

// Refresh current JWT using the active account state.
router.post('/refresh', authenticate, async (req, res) => {
  const token = generateToken(req.user);
  res.json({ token, user: req.user });
});

// Permission matrix for admin/settings control panels.
router.get('/permissions', authenticate, authorize('SuperAdmin', 'Admin'), (req, res) => {
  res.json({
    roles: getPermissionMatrix(),
    currentUser: {
      role: req.user.role,
      permissions: getUserPermissions(req.user),
    },
  });
});

module.exports = router;
