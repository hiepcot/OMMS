jest.mock('../../../config/database', () => jest.fn());

const { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES, normalizeAuditInput } = require('../index');

describe('core/audit', () => {
  test('normalizes request-based audit input', () => {
    const row = normalizeAuditInput({
      req: {
        user: { id: 'user-1' },
        factoryId: 'factory-1',
        ip: '127.0.0.1',
      },
      action: 'UPDATE',
      entityType: 'asset',
      entityId: 'asset-1',
      oldValues: { status: 'Available' },
      newValues: { status: 'Assigned' },
    });

    expect(row).toEqual({
      user_id: 'user-1',
      action: 'UPDATE',
      entity_type: 'asset',
      entity_id: 'asset-1',
      old_values: JSON.stringify({ status: 'Available' }),
      new_values: JSON.stringify({ status: 'Assigned' }),
      ip_address: '127.0.0.1',
      factory_id: 'factory-1',
    });
  });

  test('explicit actor and factory override request values', () => {
    const row = normalizeAuditInput({
      req: {
        user: { id: 'request-user' },
        factoryId: 'request-factory',
      },
      userId: 'explicit-user',
      factoryId: 'explicit-factory',
      action: 'CREATE',
      entity_type: 'request',
    });

    expect(row.user_id).toBe('explicit-user');
    expect(row.factory_id).toBe('explicit-factory');
    expect(row.entity_type).toBe('request');
  });

  test('defines standard business audit vocabulary', () => {
    ['CREATE', 'UPDATE', 'DELETE', 'APPROVE', 'REJECT', 'ASSIGN', 'UNASSIGN', 'RECEIVE', 'ISSUE', 'TRANSFER', 'ADJUST']
      .forEach(action => expect(AUDIT_ACTIONS[action]).toBe(action));
    expect(AUDIT_ENTITY_TYPES.ASSET).toBe('asset');
    expect(AUDIT_ENTITY_TYPES.STOCK_TRANSACTION).toBe('stock_transaction');
  });
});
