const db = require('../config/database');
const { logAudit: coreLogAudit } = require('../core/audit');

// Log an audit entry
// Accepts optional `db` parameter to support running inside a transaction
async function logAudit({ userId, action, entityType, entityId, oldValues = {}, newValues = {}, ip, factoryId, req, db: customDb }) {
  await coreLogAudit({
    req,
    userId,
    action,
    entityType,
    entityId,
    oldValues,
    newValues,
    ip,
    factoryId,
    db: customDb || db,
  });
}

// Generate asset tag: e.g., LT-2024-042
function generateAssetTag(prefix, sequence) {
  const year = new Date().getFullYear();
  const seq = String(sequence).padStart(3, '0');
  return `${prefix}-${year}-${seq}`;
}

// Parse pagination params
function parsePagination(query) {
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 20));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

module.exports = { logAudit, generateAssetTag, parsePagination };
