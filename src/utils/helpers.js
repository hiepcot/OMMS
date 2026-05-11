const db = require('../config/database');

// Log an audit entry
// Accepts optional `db` parameter to support running inside a transaction
async function logAudit({ userId, action, entityType, entityId, oldValues = {}, newValues = {}, ip, db: customDb }) {
  try {
    const conn = customDb || db;
    await conn('audit_logs').insert({
      user_id: userId,
      action,
      entity_type: entityType,
      entity_id: entityId,
      old_values: JSON.stringify(oldValues),
      new_values: JSON.stringify(newValues),
      ip_address: ip || null,
    });
  } catch (err) {
    console.error('Audit log failed:', err.message);
  }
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
