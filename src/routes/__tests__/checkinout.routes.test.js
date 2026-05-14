function makeReq(pathParams = {}, body = {}) {
  return {
    params: { id: 'asset-1', ...pathParams },
    body,
    user: { id: 'admin-1', role: 'Admin' },
    factoryId: 'factory-1',
    isAllFactories: false,
    ip: '127.0.0.1',
  };
}

function makeRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function makeQuery(table, state) {
  const query = {
    table,
    payload: null,
    where() { return this; },
    whereNull() { return this; },
    forUpdate() { return this; },
    orderBy() { return this; },
    first() {
      if (table === 'assets') return Promise.resolve(state.asset);
      if (table === 'users') return Promise.resolve(state.targetUser);
      if (table === 'asset_assignments') return Promise.resolve(state.activeAssignment);
      return Promise.resolve(null);
    },
    insert(payload) {
      this.payload = payload;
      state.inserts.push({ table, payload });
      return this;
    },
    update(payload) {
      this.payload = payload;
      state.updates.push({ table, payload });
      return this;
    },
    returning() {
      if (table === 'assets') return Promise.resolve([{ ...state.asset, ...this.payload }]);
      if (table === 'asset_assignments' && this.payload?.returned_at) {
        return Promise.resolve([{ ...state.activeAssignment, ...this.payload }]);
      }
      if (table === 'asset_assignments') return Promise.resolve([{ id: 'assignment-2', ...this.payload }]);
      if (table === 'asset_transactions') return Promise.resolve([{ id: 'txn-1', ...this.payload }]);
      return Promise.resolve([{ id: `${table}-1`, ...this.payload }]);
    },
  };

  return query;
}

function loadRoute(state) {
  jest.resetModules();

  const trx = jest.fn(table => makeQuery(table, state));
  trx.raw = jest.fn(sql => sql);
  trx.commit = jest.fn(() => Promise.resolve());
  trx.rollback = jest.fn(() => Promise.resolve());

  const db = jest.fn(table => makeQuery(table, state));
  db.transaction = jest.fn(() => Promise.resolve(trx));

  const logAudit = jest.fn(() => Promise.resolve());

  jest.doMock('../../config/database', () => db);
  jest.doMock('../../utils/helpers', () => ({ logAudit }));
  jest.doMock('../../middleware/auth', () => ({
    authenticate: (_req, _res, next) => next(),
    authorize: () => (_req, _res, next) => next(),
  }));
  jest.doMock('../../middleware/factory', () => ({ factoryScope: query => query }));

  const router = require('../checkinout.routes');
  return { router, trx, logAudit };
}

function findPostHandler(router, path) {
  const layer = router.stack.find(entry => entry.route?.path === path && entry.route.methods.post);
  return layer.route.stack[layer.route.stack.length - 1].handle;
}

function defaultState() {
  return {
    asset: {
      id: 'asset-1',
      factory_id: 'factory-1',
      assigned_user_id: 'user-1',
      current_status: 'Active',
      department_id: 'dept-1',
    },
    targetUser: { id: 'user-2', name: 'Target User', factory_id: 'factory-1', department_id: 'dept-2' },
    activeAssignment: {
      id: 'assignment-1',
      asset_id: 'asset-1',
      user_id: 'user-1',
      status: 'Active',
      returned_at: null,
    },
    inserts: [],
    updates: [],
  };
}

describe('checkinout assignment routes', () => {
  afterEach(() => {
    jest.dontMock('../../config/database');
    jest.dontMock('../../utils/helpers');
    jest.dontMock('../../middleware/auth');
    jest.dontMock('../../middleware/factory');
  });

  test('transfers an active assignment to another user', async () => {
    const state = defaultState();
    const { router, trx, logAudit } = loadRoute(state);
    const handler = findPostHandler(router, '/:id/transfer');
    const res = makeRes();

    await handler(makeReq({}, { to_user_id: 'user-2', notes: 'handover' }), res, jest.fn());

    expect(res.statusCode).toBe(200);
    expect(trx.commit).toHaveBeenCalled();
    expect(state.updates).toEqual(expect.arrayContaining([
      expect.objectContaining({ table: 'asset_assignments', payload: expect.objectContaining({ status: 'Transferred' }) }),
      expect.objectContaining({ table: 'assets', payload: expect.objectContaining({ assigned_user_id: 'user-2', lifecycle_status: 'assigned' }) }),
    ]));
    expect(state.inserts).toEqual(expect.arrayContaining([
      expect.objectContaining({ table: 'asset_assignments', payload: expect.objectContaining({ user_id: 'user-2', status: 'Active' }) }),
      expect.objectContaining({ table: 'asset_transactions', payload: expect.objectContaining({ transaction_type: 'checkout', from_user_id: 'user-1', to_user_id: 'user-2' }) }),
    ]));
    expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({ action: 'TRANSFER', entityType: 'asset_assignment' }));
  });

  test.each([
    ['/:id/return', 'Returned', 'In Storage', 'available'],
    ['/:id/lost', 'Lost', 'Lost', 'lost'],
    ['/:id/damaged', 'Damaged', 'Maintenance', 'repair'],
  ])('closes assignment through %s', async (path, assignmentStatus, assetStatus, lifecycleStatus) => {
    const state = defaultState();
    const { router, trx, logAudit } = loadRoute(state);
    const handler = findPostHandler(router, path);
    const res = makeRes();

    await handler(makeReq({}, { notes: 'close assignment' }), res, jest.fn());

    expect(res.statusCode).toBe(200);
    expect(trx.commit).toHaveBeenCalled();
    expect(state.updates).toEqual(expect.arrayContaining([
      expect.objectContaining({ table: 'assets', payload: expect.objectContaining({ assigned_user_id: null, current_status: assetStatus, lifecycle_status: lifecycleStatus }) }),
      expect.objectContaining({ table: 'asset_assignments', payload: expect.objectContaining({ status: assignmentStatus }) }),
    ]));
    expect(state.inserts).toEqual(expect.arrayContaining([
      expect.objectContaining({ table: 'asset_transactions', payload: expect.objectContaining({ transaction_type: 'checkin', from_user_id: 'user-1' }) }),
    ]));
    expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({ action: 'UNASSIGN', entityType: 'asset_assignment' }));
  });
});
