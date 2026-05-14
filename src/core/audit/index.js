const db = require('../../config/database');

const AUDIT_ACTIONS = Object.freeze({
  CREATE: 'CREATE',
  UPDATE: 'UPDATE',
  DELETE: 'DELETE',
  APPROVE: 'APPROVE',
  REJECT: 'REJECT',
  ASSIGN: 'ASSIGN',
  UNASSIGN: 'UNASSIGN',
  RECEIVE: 'RECEIVE',
  ISSUE: 'ISSUE',
  TRANSFER: 'TRANSFER',
  ADJUST: 'ADJUST',
  LOGIN: 'LOGIN',
  LOGOUT: 'LOGOUT',
  SYNC: 'SYNC',
});

const AUDIT_ENTITY_TYPES = Object.freeze({
  ASSET: 'asset',
  ASSET_ASSIGNMENT: 'asset_assignment',
  EMPLOYEE: 'employee',
  USER: 'user',
  REQUEST: 'request',
  WORK_ORDER: 'work_order',
  INCIDENT: 'incident',
  STOCK_TRANSACTION: 'stock_transaction',
  LICENSE: 'license',
  LICENSE_ASSIGNMENT: 'license_assignment',
  NOTIFICATION: 'notification',
  SETTINGS: 'settings',
});

function stringifyAuditValue(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}

function normalizeAuditInput(input) {
  const req = input.req || {};
  const actorId = input.userId || input.actorId || req.user?.id || null;
  const factoryId = input.factoryId !== undefined
    ? input.factoryId
    : (req.factoryId !== undefined ? req.factoryId : null);

  return {
    user_id: actorId,
    action: input.action,
    entity_type: input.entityType || input.entity_type,
    entity_id: input.entityId || input.entity_id || null,
    old_values: stringifyAuditValue(input.oldValues || input.old_values || {}),
    new_values: stringifyAuditValue(input.newValues || input.new_values || {}),
    ip_address: input.ip || req.ip || null,
    factory_id: factoryId,
  };
}

async function writeAudit(conn, input) {
  const row = normalizeAuditInput(input);
  await conn('audit_logs').insert(row);
}

async function logAudit(input) {
  try {
    const conn = input.db || input.conn || db;
    await writeAudit(conn, input);
  } catch (err) {
    console.error('Audit log failed:', err.message);
  }
}

module.exports = {
  AUDIT_ACTIONS,
  AUDIT_ENTITY_TYPES,
  logAudit,
  normalizeAuditInput,
  writeAudit,
};
