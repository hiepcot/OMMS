const jwt = require('jsonwebtoken');
const db = require('../../config/database');
const { factoryMiddleware } = require('../factory-scope');
const { requireRoles } = require('../rbac');

const JWT_SECRET = process.env.JWT_SECRET;

function assertJwtSecret() {
  if (!JWT_SECRET) {
    console.error('FATAL: JWT_SECRET environment variable is required. Set it in .env');
    process.exit(1);
  }
}

function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

function getBearerToken(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return authHeader.split(' ')[1];
}

async function authenticate(req, res, next) {
  const token = getBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    const decoded = verifyToken(token);
    const user = await db('users')
      .where({ id: decoded.id })
      .whereNull('deleted_at')
      .first();

    if (!user || user.status === 'Inactive' || user.is_active === false) {
      return res.status(401).json({ error: 'Account is inactive' });
    }

    req.user = {
      ...decoded,
      role: user.role,
      name: user.name,
      email: user.email,
      department_id: user.department_id,
      factory_id: user.factory_id,
      employee_id: user.employee_id || decoded.employee_id || null,
    };
    return factoryMiddleware(req, res, next);
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function optionalAuth(req, res, next) {
  const token = getBearerToken(req);
  if (token) {
    try {
      req.user = verifyToken(token);
    } catch {
      // Optional auth deliberately ignores invalid tokens.
    }
  }
  return next();
}

function generateToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
      department_id: user.department_id,
      factory_id: user.factory_id,
    },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' },
  );
}

module.exports = {
  JWT_SECRET,
  assertJwtSecret,
  authenticate,
  authorize: requireRoles,
  generateToken,
  getBearerToken,
  optionalAuth,
  verifyToken,
};
