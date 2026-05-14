const offboardingRequest = {
  id: 'off-1',
  factory_id: 'factory-1',
  type: 'offboarding',
  status: 'Approved',
  offboard_email: 'leaver@example.com',
  offboard_reason: 'Resigned',
  roster_id: 'roster-1',
};

function makeReq(body = {}) {
  return {
    params: { id: offboardingRequest.id },
    body: { status: 'Completed', ...body },
    user: { id: 'admin-1', role: 'Admin' },
    factoryId: 'factory-1',
    ip: '127.0.0.1',
  };
}

function createQuery(table, state) {
  return {
    table,
    where() { return this; },
    whereNull() { return this; },
    whereNot() { return this; },
    whereIn(_column, values) {
      state.whereIn.push({ table, values });
      return this;
    },
    first() {
      if (table === 'staff_roster') {
        return Promise.resolve({
          id: 'roster-1',
          employee_id: 'employee-1',
          user_id: 'user-1',
          personnel_asset_id: 'personnel-asset-1',
        });
      }
      if (table === 'employees') return Promise.resolve({ id: 'employee-1', email: 'leaver@example.com' });
      if (table === 'users') return Promise.resolve({ id: 'user-1', email: 'leaver@example.com' });
      return Promise.resolve(null);
    },
    pluck(column) {
      if (table === 'assets' && column === 'id') return Promise.resolve(['asset-1']);
      if (table === 'asset_assignments' && column === 'asset_id') return Promise.resolve(['asset-1']);
      if (table === 'license_assignments' && column === 'license_id') return Promise.resolve(['license-1']);
      return Promise.resolve([]);
    },
    update(payload) {
      state.updates.push({ table, payload });
      return Promise.resolve(1);
    },
    count() {
      return Promise.resolve([{ count: '0' }]);
    },
  };
}

function loadService(state) {
  jest.resetModules();

  const trx = jest.fn(table => createQuery(table, state));
  trx.raw = jest.fn((sql, values) => ({ sql, values }));

  const db = {
    transaction: jest.fn(async callback => {
      try {
        const result = await callback(trx);
        state.committed = true;
        return result;
      } catch (err) {
        state.rolledBack = true;
        throw err;
      }
    }),
  };

  const repository = {
    db,
    findRequestById: jest.fn(() => Promise.resolve(offboardingRequest)),
    updateRequestById: jest.fn((_conn, id, updates) => Promise.resolve({ id, ...updates })),
  };
  const writeAudit = jest.fn(() => Promise.resolve());

  jest.doMock('../../repositories/employee-requests.repository', () => repository);
  jest.doMock('../audit.service', () => ({ writeAudit }));

  return { service: require('../employee-requests.service'), repository, writeAudit };
}

describe('employee-requests.service offboarding', () => {
  afterEach(() => {
    jest.dontMock('../../repositories/employee-requests.repository');
    jest.dontMock('../audit.service');
  });

  test('revokes access, assignments, licenses, and roster in one transaction', async () => {
    const state = { updates: [], whereIn: [], committed: false, rolledBack: false };
    const { service, repository, writeAudit } = loadService(state);

    const result = await service.update(makeReq());

    expect(result).toEqual({ success: true });
    expect(state.committed).toBe(true);
    expect(state.rolledBack).toBe(false);
    expect(state.updates).toEqual(expect.arrayContaining([
      expect.objectContaining({ table: 'users', payload: expect.objectContaining({ status: 'Inactive' }) }),
      expect.objectContaining({ table: 'asset_assignments', payload: expect.objectContaining({ status: 'Returned' }) }),
      expect.objectContaining({ table: 'license_assignments', payload: expect.objectContaining({ status: 'Revoked' }) }),
      expect.objectContaining({ table: 'employees', payload: expect.objectContaining({ status: 'Terminated' }) }),
      expect.objectContaining({ table: 'staff_roster', payload: expect.objectContaining({ status: 'Terminated' }) }),
    ]));
    expect(repository.updateRequestById).toHaveBeenCalledWith(expect.any(Function), offboardingRequest.id, expect.objectContaining({
      status: 'Completed',
      completed_at: expect.any(Date),
    }));
    expect(writeAudit).toHaveBeenCalledWith(expect.any(Function), expect.objectContaining({
      action: 'OFFBOARDING_COMPLETED',
      entityType: 'employee_request',
    }));
  });

  test('does not rerun offboarding for an already completed request', async () => {
    const state = { updates: [], whereIn: [], committed: false, rolledBack: false };
    const { service, repository } = loadService(state);
    repository.findRequestById.mockResolvedValueOnce({ ...offboardingRequest, status: 'Completed' });

    const result = await service.update(makeReq());

    expect(result).toEqual(expect.objectContaining({ success: true, alreadyCompleted: true }));
    expect(repository.db.transaction).not.toHaveBeenCalled();
    expect(state.updates).toHaveLength(0);
  });
});
