const db = require('../../config/database');

const CACHE_TTL = 5 * 60 * 1000;

let factoryCache = null;
let factoryCacheTime = 0;

async function getFactories(conn = db) {
  if (factoryCache && Date.now() - factoryCacheTime < CACHE_TTL) {
    return factoryCache;
  }

  factoryCache = await conn('factories')
    .where({ is_active: true })
    .select('id', 'code', 'name');
  factoryCacheTime = Date.now();
  return factoryCache;
}

function clearFactoryCache() {
  factoryCache = null;
  factoryCacheTime = 0;
}

async function resolveFactoryContext({ user, headerFactoryId, conn = db }) {
  if (!user) {
    return {
      factoryId: null,
      isAllFactories: false,
      factories: [],
    };
  }

  const factories = await getFactories(conn);

  if (user.role === 'SuperAdmin') {
    if (headerFactoryId === 'all') {
      return {
        factoryId: null,
        isAllFactories: true,
        factories,
      };
    }

    if (headerFactoryId) {
      const valid = factories.find(factory => String(factory.id) === String(headerFactoryId));
      if (!valid) {
        const err = new Error('Invalid factory ID');
        err.status = 400;
        throw err;
      }

      return {
        factoryId: headerFactoryId,
        isAllFactories: false,
        factories,
      };
    }

    return {
      factoryId: user.factory_id || factories[0]?.id || null,
      isAllFactories: false,
      factories,
    };
  }

  if (!user.factory_id) {
    const err = new Error('User not assigned to any factory');
    err.status = 403;
    throw err;
  }

  return {
    factoryId: user.factory_id,
    isAllFactories: false,
    factories,
  };
}

async function factoryMiddleware(req, res, next) {
  try {
    if (!req.user) return next();

    const context = await resolveFactoryContext({
      user: req.user,
      headerFactoryId: req.headers['x-factory-id'],
    });

    req.factoryId = context.factoryId;
    req.isAllFactories = context.isAllFactories;
    req.factories = context.factories;

    return next();
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    return next(err);
  }
}

function factoryScope(query, req, tableName = null) {
  if (req.isAllFactories) return query;
  const col = tableName ? `${tableName}.factory_id` : 'factory_id';
  return query.where(col, req.factoryId);
}

module.exports = {
  clearFactoryCache,
  factoryMiddleware,
  factoryScope,
  getFactories,
  resolveFactoryContext,
};
