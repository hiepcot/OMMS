/**
 * Factory Middleware — Multi-Factory Tenant Isolation
 * The Kinetic Vault v2.0
 *
 * Injects req.factoryId into every request:
 * - SuperAdmin: reads from X-Factory-Id header (can switch factories)
 * - Admin/SuperUser/User: locked to their user.factory_id
 *
 * Also provides req.isAllFactories flag for SuperAdmin aggregate views.
 */

const db = require('../config/database');

// Cache factory list (refreshed every 5 minutes)
let factoryCache = null;
let factoryCacheTime = 0;
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

async function getFactories() {
  if (factoryCache && Date.now() - factoryCacheTime < CACHE_TTL) {
    return factoryCache;
  }
  factoryCache = await db('factories').where({ is_active: true }).select('id', 'code', 'name');
  factoryCacheTime = Date.now();
  return factoryCache;
}

async function factoryMiddleware(req, res, next) {
  try {
    // Skip for unauthenticated routes
    if (!req.user) return next();

    const factories = await getFactories();

    if (req.user.role === 'SuperAdmin') {
      // SuperAdmin can specify factory via header
      const headerFactoryId = req.headers['x-factory-id'];

      if (headerFactoryId === 'all') {
        // Aggregate mode — see all factories
        req.factoryId = null;
        req.isAllFactories = true;
      } else if (headerFactoryId) {
        // Specific factory selected
        const valid = factories.find(f => f.id === headerFactoryId);
        if (!valid) {
          return res.status(400).json({ error: 'Invalid factory ID' });
        }
        req.factoryId = headerFactoryId;
        req.isAllFactories = false;
      } else {
        // Default: use user's factory_id, or first factory
        req.factoryId = req.user.factory_id || factories[0]?.id;
        req.isAllFactories = false;
      }
    } else {
      // Admin / SuperUser / User — locked to their factory
      if (!req.user.factory_id) {
        return res.status(403).json({ error: 'User not assigned to any factory' });
      }
      req.factoryId = req.user.factory_id;
      req.isAllFactories = false;
    }

    // Attach factory list for convenience
    req.factories = factories;

    next();
  } catch (err) {
    console.error('Factory middleware error:', err.message);
    next(err);
  }
}

// Helper: build a factory-scoped query
// Usage: factoryScope(db('assets'), req) → adds .where('factory_id', req.factoryId)
function factoryScope(query, req, tableName = null) {
  if (req.isAllFactories) return query; // SuperAdmin aggregate mode
  const col = tableName ? `${tableName}.factory_id` : 'factory_id';
  return query.where(col, req.factoryId);
}

module.exports = { factoryMiddleware, factoryScope, getFactories };
