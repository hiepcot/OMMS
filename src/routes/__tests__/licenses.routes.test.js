function makeReq() {
  return {
    params: {},
    query: {},
    body: {},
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
    whereNotNull() { return this; },
    whereNull() { return this; },
    first() {
      if (table === 'asset_categories') return Promise.resolve({ id: 'cat-license' });
      if (table === 'assets') return Promise.resolve(state.existingLicense);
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
      return Promise.resolve([{ id: state.existingLicense?.id || 'license-1', factory_id: 'factory-1', ...this.payload }]);
    },
    then(resolve, reject) {
      if (table === 'staff_roster') {
        return Promise.resolve(state.staff).then(resolve, reject);
      }
      return Promise.resolve([]).then(resolve, reject);
    },
  };
  return query;
}

function loadRoute(state) {
  jest.resetModules();

  const db = jest.fn(table => makeQuery(table, state));
  const logAudit = jest.fn(() => Promise.resolve());

  jest.doMock('../../config/database', () => db);
  jest.doMock('../../utils/helpers', () => ({ logAudit }));
  jest.doMock('../../middleware/auth', () => ({
    authenticate: (_req, _res, next) => next(),
    authorize: () => (_req, _res, next) => next(),
  }));
  jest.doMock('../../middleware/factory', () => ({ factoryScope: query => query }));
  jest.doMock('../../services/sync.service', () => ({ syncAllData: jest.fn(() => Promise.resolve()) }));

  return { router: require('../licenses.routes'), logAudit };
}

function findPostHandler(router, path) {
  const layer = router.stack.find(entry => entry.route?.path === path && entry.route.methods.post);
  return layer.route.stack[layer.route.stack.length - 1].handle;
}

describe('licenses routes', () => {
  afterEach(() => {
    jest.dontMock('../../config/database');
    jest.dontMock('../../utils/helpers');
    jest.dontMock('../../middleware/auth');
    jest.dontMock('../../middleware/factory');
    jest.dontMock('../../services/sync.service');
  });

  test('sync-repair updates license seats and writes audit for the active factory', async () => {
    const state = {
      staff: [
        { id: 'staff-1', factory_id: 'factory-1', email: 'one@example.com' },
        { id: 'staff-2', factory_id: 'factory-1', email: 'two@example.com' },
      ],
      existingLicense: { id: 'license-1', factory_id: 'factory-1', total_seats: 1, quantity_assigned: 1 },
      inserts: [],
      updates: [],
    };
    const { router, logAudit } = loadRoute(state);
    const handler = findPostHandler(router, '/sync-repair');
    const res = makeRes();

    await handler(makeReq(), res, jest.fn());

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual(expect.objectContaining({ success: true, fixed: 1 }));
    expect(state.updates).toEqual(expect.arrayContaining([
      expect.objectContaining({
        table: 'assets',
        payload: expect.objectContaining({ total_seats: 2, quantity_assigned: 2 }),
      }),
    ]));
    expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({
      action: 'UPDATE',
      entityType: 'license',
      entityId: 'license-1',
      factoryId: 'factory-1',
    }));
  });
});
