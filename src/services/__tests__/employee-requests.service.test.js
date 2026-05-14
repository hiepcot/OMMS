const onboardingRequest = {
  id: 'req-1',
  factory_id: 'factory-1',
  type: 'onboarding',
  full_name: 'Test Employee',
  position: 'Engineer',
  department_name: 'IT',
  mobile_phone: '123',
  office_phone: null,
  start_date: '2026-05-13',
};

function makeReq(body = {}) {
  return {
    params: { id: onboardingRequest.id },
    body: {
      status: 'Completed',
      email: 'test.employee@example.com',
      provisioned_software: [],
      assigned_asset_ids: [],
      ...body,
    },
    user: { id: 'admin-1', role: 'Admin' },
    factoryId: onboardingRequest.factory_id,
    ip: '127.0.0.1',
  };
}

function createFakeQuery(table, state) {
  const query = {
    table,
    operation: null,
    insertData: null,
    updateData: null,
    where() { return this; },
    whereNull() { return this; },
    whereNot() { return this; },
    whereNotIn() { return this; },
    whereIn(_column, values) {
      state.whereIn[table] = values;
      return this;
    },
    leftJoin() { return this; },
    select() {
      this.operation = 'select';
      return this;
    },
    insert(data) {
      this.operation = 'insert';
      this.insertData = data;
      state.inserts.push({ table, data });
      return this;
    },
    update(data) {
      this.operation = 'update';
      this.updateData = data;
      state.updates.push({ table, data });
      return this;
    },
    first() {
      state.firstCalls[table] = (state.firstCalls[table] || 0) + 1;

      if (table === 'departments') return Promise.resolve({ id: 'dept-1', name: 'IT' });
      if (table === 'asset_categories') return Promise.resolve({ id: 'cat-1', name: 'Software License' });
      if (table === 'users') return Promise.resolve(null);
      if (table === 'assets') {
        if (state.firstCalls.assets === 1) return Promise.resolve(null);
        return Promise.resolve(state.licensePool || null);
      }
      if (table === 'license_assignments') return Promise.resolve(null);
      if (table === 'asset_assignments') return Promise.resolve(null);
      return Promise.resolve(null);
    },
    returning() {
      if (state.failLicenseAssignmentInsert && table === 'license_assignments' && this.operation === 'insert') {
        return Promise.reject(new Error('license assignment insert failed'));
      }

      const rows = {
        employees: [{ id: 'emp-1', email: 'test.employee@example.com', user_id: 'user-1' }],
        users: [{ id: 'user-1', employee_id: 'emp-1', email: 'test.employee@example.com' }],
        assets: this.operation === 'insert'
          ? [{ id: 'personnel-asset-1', name: 'Test Employee' }]
          : [{ ...(state.licensePool || { id: 'license-1', total_seats: 1 }), quantity_assigned: 1 }],
        staff_roster: [{ id: 'roster-1', employee_id: 'emp-1', user_id: 'user-1' }],
        license_assignments: [{ id: 'license-assignment-1', license_id: 'license-1' }],
      };

      return Promise.resolve(rows[table] || [{ id: `${table}-1` }]);
    },
    count() {
      return Promise.resolve([{ count: '1' }]);
    },
    then(resolve, reject) {
      if (table === 'assets' && this.operation === 'select') {
        return Promise.resolve(state.selectedAssets || []).then(resolve, reject);
      }
      return Promise.resolve([]).then(resolve, reject);
    },
  };

  return query;
}

function createRepositoryMock(options = {}) {
  const state = {
    committed: false,
    rolledBack: false,
    inserts: [],
    updates: [],
    firstCalls: {},
    whereIn: {},
    selectedAssets: options.selectedAssets || [],
    licensePool: options.licensePool || {
      id: 'license-1',
      name: 'Microsoft 365',
      total_seats: 1,
      details: JSON.stringify({ provisioned_to: [] }),
    },
    failLicenseAssignmentInsert: options.failLicenseAssignmentInsert || false,
  };

  const trx = jest.fn((table) => createFakeQuery(table, state));
  trx.raw = jest.fn((sql) => sql);

  const db = {
    transaction: jest.fn(async (callback) => {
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

  return {
    state,
    mock: {
      db,
      NON_ASSIGNABLE_ASSET_STATUSES: ['Decommissioned', 'Wait Scrap', 'Scrapped', 'Disposed', 'Lost'],
      findRequestById: jest.fn(() => Promise.resolve(onboardingRequest)),
      updateRequestById: jest.fn((_conn, _id, updates) => Promise.resolve({ id: onboardingRequest.id, ...updates })),
      findByEmail: jest.fn(() => Promise.resolve(null)),
      getRequestedAssetsForAssignment: jest.fn((_conn, assetIds) => {
        state.whereIn.assets = assetIds;
        return Promise.resolve(state.selectedAssets);
      }),
    },
  };
}

function loadServiceWithRepository(repositoryMock) {
  jest.resetModules();
  jest.doMock('../../repositories/employee-requests.repository', () => repositoryMock);
  jest.doMock('../audit.service', () => ({ writeAudit: jest.fn(() => Promise.resolve()) }));
  return require('../employee-requests.service');
}

describe('employee-requests.service onboarding transactions', () => {
  afterEach(() => {
    jest.dontMock('../../repositories/employee-requests.repository');
    jest.dontMock('../audit.service');
  });

  test('commits employee-only onboarding completion', async () => {
    const { state, mock } = createRepositoryMock();
    const service = loadServiceWithRepository(mock);

    const result = await service.update(makeReq());

    expect(result.success).toBe(true);
    expect(state.committed).toBe(true);
    expect(state.rolledBack).toBe(false);
    expect(mock.updateRequestById).toHaveBeenCalledWith(expect.any(Function), onboardingRequest.id, expect.objectContaining({
      status: 'Completed',
      employee_id: 'emp-1',
      roster_id: 'roster-1',
      system_user_id: 'user-1',
    }));
  });

  test('does not rerun completion for an already completed request', async () => {
    const { state, mock } = createRepositoryMock();
    mock.findRequestById = jest.fn(() => Promise.resolve({ ...onboardingRequest, status: 'Completed' }));
    const service = loadServiceWithRepository(mock);

    const result = await service.update(makeReq());

    expect(result).toEqual(expect.objectContaining({ success: true, alreadyCompleted: true }));
    expect(mock.db.transaction).not.toHaveBeenCalled();
    expect(state.inserts).toHaveLength(0);
    expect(state.updates).toHaveLength(0);
  });

  test('does not rerun completed offboarding requests', async () => {
    const { state, mock } = createRepositoryMock();
    mock.findRequestById = jest.fn(() => Promise.resolve({
      ...onboardingRequest,
      type: 'offboarding',
      status: 'Completed',
      offboard_email: 'test.employee@example.com',
    }));
    const service = loadServiceWithRepository(mock);

    const result = await service.update(makeReq());

    expect(result).toEqual(expect.objectContaining({ success: true, alreadyCompleted: true }));
    expect(mock.db.transaction).not.toHaveBeenCalled();
    expect(state.inserts).toHaveLength(0);
    expect(state.updates).toHaveLength(0);
  });

  test('creates license assignment during onboarding completion', async () => {
    const { state, mock } = createRepositoryMock();
    const service = loadServiceWithRepository(mock);

    const result = await service.update(makeReq({ provisioned_software: ['Microsoft 365'] }));

    expect(result.success).toBe(true);
    expect(state.inserts).toEqual(expect.arrayContaining([
      expect.objectContaining({
        table: 'license_assignments',
        data: expect.objectContaining({
          license_id: 'license-1',
          employee_id: 'emp-1',
          user_id: 'user-1',
          software_name: 'Microsoft 365',
          status: 'Active',
          source: 'onboarding',
        }),
      }),
    ]));
  });

  test('creates asset assignment during onboarding completion', async () => {
    const { state, mock } = createRepositoryMock({
      selectedAssets: [{
        id: 'asset-1',
        asset_tag: 'LT-001',
        name: 'Laptop 001',
        item_type: 'asset',
        category_name: 'Laptop',
        current_status: 'In Storage',
        assigned_user_id: null,
        active_assignment_id: null,
        department_id: null,
        deleted_at: null,
      }],
    });
    const service = loadServiceWithRepository(mock);

    const result = await service.update(makeReq({ assigned_asset_ids: ['asset-1'] }));

    expect(result.success).toBe(true);
    expect(mock.getRequestedAssetsForAssignment).toHaveBeenCalledWith(expect.any(Function), ['asset-1'], 'factory-1');
    expect(state.inserts).toEqual(expect.arrayContaining([
      expect.objectContaining({
        table: 'asset_assignments',
        data: expect.objectContaining({
          asset_id: expect.any(String),
          employee_id: 'emp-1',
          user_id: 'user-1',
          status: 'Active',
          source: 'onboarding',
          factory_id: 'factory-1',
        }),
      }),
    ]));
  });

  test('rolls back when selected asset is missing from the request factory', async () => {
    const { state, mock } = createRepositoryMock({ selectedAssets: [] });
    const service = loadServiceWithRepository(mock);

    await expect(service.update(makeReq({ assigned_asset_ids: ['missing-asset'] })))
      .rejects.toThrow('One or more requested assets were not found in this factory');

    expect(state.committed).toBe(false);
    expect(state.rolledBack).toBe(true);
    expect(mock.updateRequestById).not.toHaveBeenCalled();
  });

  test('rolls back when license assignment insert fails', async () => {
    const { state, mock } = createRepositoryMock({ failLicenseAssignmentInsert: true });
    const service = loadServiceWithRepository(mock);

    await expect(service.update(makeReq({ provisioned_software: ['Microsoft 365'] })))
      .rejects.toThrow('license assignment insert failed');

    expect(state.committed).toBe(false);
    expect(state.rolledBack).toBe(true);
    expect(mock.updateRequestById).not.toHaveBeenCalled();
  });
});
