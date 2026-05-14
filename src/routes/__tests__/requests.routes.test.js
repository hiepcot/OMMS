// ── Tests: requests.routes.js ─────────────────────────────────────────────────
// All database calls are mocked. No real PostgreSQL connection required.

function makeReq(overrides = {}) {
  return {
    params: { id: 'req-1' },
    query: {},
    body: {},
    user: { id: 'admin-1', name: 'Admin User', role: 'Admin', department_id: 'dept-1' },
    factoryId: 'factory-1',
    isAllFactories: false,
    ip: '127.0.0.1',
    ...overrides,
  };
}

function makeRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
  };
}

// ── DB query builder mock ─────────────────────────────────────────────────────
function makeQuery(table, state) {
  const q = {
    table,
    _payload: null,
    _filters: {},
    where(f) { Object.assign(this._filters, typeof f === 'function' ? {} : f); return this; },
    whereNull() { return this; },
    whereNotNull() { return this; },
    forUpdate() { return this; },
    orderBy() { return this; },
    limit() { return this; },
    offset() { return this; },
    leftJoin() { return this; },
    select() { return this; },
    clearSelect() { return this; },
    clone() { return this; },
    count(alias) {
      // return an array-like result for count queries
      return Promise.resolve([{ count: String(state.totalCount ?? 1) }]);
    },
    first() {
      if (table === 'requests') return Promise.resolve(state.request);
      if (table === 'request_workflow') return Promise.resolve(null);
      if (table === 'users') return Promise.resolve(state.approver);
      if (table === 'departments') return Promise.resolve(state.department);
      return Promise.resolve(null);
    },
    insert(payload) { this._payload = payload; state.inserts.push({ table, payload }); return this; },
    update(payload) { this._payload = payload; state.updates.push({ table, payload }); return this; },
    returning() {
      return Promise.resolve([{ ...state.request, ...this._payload }]);
    },
    then(resolve, reject) {
      // SELECT queries (list) resolved here
      if (table === 'request_workflow') return Promise.resolve(state.workflow ?? []).then(resolve, reject);
      if (table === 'requests') return Promise.resolve(state.requestList ?? [state.request]).then(resolve, reject);
      return Promise.resolve([]).then(resolve, reject);
    },
  };
  return q;
}

// ── Route loader ──────────────────────────────────────────────────────────────
function loadRoute(state) {
  jest.resetModules();

  const trxQ = (table) => makeQuery(table, state);
  const trx = jest.fn(trxQ);
  trx.commit = jest.fn(() => Promise.resolve());
  trx.rollback = jest.fn(() => Promise.resolve());

  const db = jest.fn((table) => makeQuery(table, state));
  db.transaction = jest.fn((cb) => cb(trx));

  const logAudit = jest.fn(() => Promise.resolve());
  const parsePagination = jest.fn(() => ({ page: 1, limit: 20, offset: 0 }));
  const paginationMeta = jest.fn((count, page, limit) => ({ total: count, page, limit, totalPages: 1 }));

  const recordWorkflow = jest.fn(() => Promise.resolve());
  const findDeptApprover = jest.fn(() => Promise.resolve(state.approver ?? null));
  const getForwardStage = jest.fn((team) => `forwarded_${team.toLowerCase()}`);

  jest.doMock('../../config/database', () => db);
  jest.doMock('../../utils/helpers', () => ({ logAudit, parsePagination, paginationMeta }));
  jest.doMock('../../middleware/auth', () => ({
    authenticate: (_req, _res, next) => next(),
    authorize: (..._roles) => (_req, _res, next) => next(),
  }));
  jest.doMock('../../middleware/factory', () => ({
    factoryScope: (query) => query,
  }));
  jest.doMock('../../core/workflow', () => ({
    recordWorkflow,
    findDeptApprover,
    getForwardStage,
  }));
  jest.doMock('../../shared/errors', () => ({
    ok: (res, data) => res.json({ success: true, data }),
    created: (res, data) => res.status(201).json({ success: true, data }),
    paginationMeta,
    AppError: {
      notFound: (msg) => Object.assign(new Error(msg), { status: 404 }),
      badRequest: (msg, code) => Object.assign(new Error(msg), { status: 400, code }),
    },
  }));

  const router = require('../requests.routes');
  return { router, db, logAudit, recordWorkflow, findDeptApprover };
}

function findHandler(router, method, path) {
  const layer = router.stack.find(
    (e) => e.route?.path === path && e.route.methods[method.toLowerCase()],
  );
  if (!layer) throw new Error(`No ${method} handler found for ${path}`);
  return layer.route.stack[layer.route.stack.length - 1].handle;
}

// ── Default state factory ─────────────────────────────────────────────────────
function defaultState() {
  return {
    request: {
      id: 'req-1',
      factory_id: 'factory-1',
      requested_by: 'user-1',
      department_id: 'dept-1',
      current_stage: 'pending_approval',
      status: 'New',
      type: 'New Equipment',
      priority: 'Medium',
      title: 'Need a new laptop',
      description: 'My laptop died',
    },
    approver: { id: 'sup-1', name: 'Super User', email: 'sup@example.com' },
    department: { id: 'dept-1', name: 'IT', superuser_id: 'sup-1' },
    workflow: [],
    requestList: [],
    totalCount: 0,
    inserts: [],
    updates: [],
  };
}

// ═════════════════════════════════════════════════════════════════════════════
describe('requests.routes — GET /', () => {
  afterEach(() => {
    jest.dontMock('../../config/database');
    jest.dontMock('../../utils/helpers');
    jest.dontMock('../../middleware/auth');
    jest.dontMock('../../middleware/factory');
    jest.dontMock('../../core/workflow');
    jest.dontMock('../../shared/errors');
  });

  test('Admin sees all requests — returns success with data array', async () => {
    const state = defaultState();
    state.requestList = [state.request];
    state.totalCount = 1;
    const { router } = loadRoute(state);
    const handler = findHandler(router, 'get', '/');
    const res = makeRes();

    await handler(makeReq(), res, jest.fn());

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  test('User role sees only own requests (RBAC: where requested_by = user.id)', async () => {
    const state = defaultState();
    state.requestList = [];
    state.totalCount = 0;
    const { router } = loadRoute(state);
    const handler = findHandler(router, 'get', '/');
    const res = makeRes();

    await handler(makeReq({ user: { id: 'user-2', role: 'User', department_id: 'dept-1' } }), res, jest.fn());

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('requests.routes — GET /:id', () => {
  afterEach(() => {
    jest.dontMock('../../config/database');
    jest.dontMock('../../utils/helpers');
    jest.dontMock('../../middleware/auth');
    jest.dontMock('../../middleware/factory');
    jest.dontMock('../../core/workflow');
    jest.dontMock('../../shared/errors');
  });

  test('returns request with stage_label and workflow timeline', async () => {
    const state = defaultState();
    state.workflow = [{ id: 'wf-1', request_id: 'req-1', action: 'submitted', to_stage: 'pending_approval', created_at: new Date() }];
    const { router } = loadRoute(state);
    const handler = findHandler(router, 'get', '/:id');
    const res = makeRes();

    await handler(makeReq(), res, jest.fn());

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveProperty('stage_label');
    expect(res.body.data).toHaveProperty('workflow');
  });

  test('returns 404 when request not found', async () => {
    const state = { ...defaultState(), request: null };
    const { router } = loadRoute(state);
    const handler = findHandler(router, 'get', '/:id');
    const res = makeRes();
    const next = jest.fn();

    await handler(makeReq(), res, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 404 }));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('requests.routes — POST / (create)', () => {
  afterEach(() => {
    jest.dontMock('../../config/database');
    jest.dontMock('../../utils/helpers');
    jest.dontMock('../../middleware/auth');
    jest.dontMock('../../middleware/factory');
    jest.dontMock('../../core/workflow');
    jest.dontMock('../../shared/errors');
  });

  test('creates New Equipment request at pending_approval stage', async () => {
    const state = defaultState();
    const { router, recordWorkflow } = loadRoute(state);
    const handler = findHandler(router, 'post', '/');
    const res = makeRes();

    await handler(makeReq({ body: { type: 'New Equipment', priority: 'High', title: 'Laptop needed', description: 'details' } }), res, jest.fn());

    expect(res.statusCode).toBe(201);
    expect(res.body.success).toBe(true);
    // Should record "submitted" workflow event
    expect(recordWorkflow).toHaveBeenCalledWith(expect.anything(), 'submitted', expect.anything(), expect.objectContaining({ toStage: 'pending_approval' }));
  });

  test('Repair/Replace requests bypass dept approval — go straight to forwarded_it', async () => {
    const state = defaultState();
    state.request = { ...state.request, current_stage: 'forwarded_it', status: 'In Progress' };
    const { router, recordWorkflow } = loadRoute(state);
    const handler = findHandler(router, 'post', '/');
    const res = makeRes();

    await handler(makeReq({ body: { type: 'Repair', priority: 'Medium', title: 'Fix keyboard', description: 'broken' } }), res, jest.fn());

    expect(res.statusCode).toBe(201);
    // Should record both "submitted" + "forwarded" events
    expect(recordWorkflow).toHaveBeenCalledTimes(2);
    expect(recordWorkflow).toHaveBeenCalledWith(expect.anything(), 'forwarded', expect.anything(), expect.objectContaining({ toStage: 'forwarded_it', forwardedTo: 'IT' }));
  });

  test('writes audit log entry on create', async () => {
    const state = defaultState();
    const { router, logAudit } = loadRoute(state);
    const handler = findHandler(router, 'post', '/');
    const res = makeRes();

    await handler(makeReq({ body: { type: 'New Equipment', title: 'Test', description: 'Test' } }), res, jest.fn());

    expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({ action: 'CREATE', entityType: 'request' }));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('requests.routes — POST /:id/approve', () => {
  afterEach(() => {
    jest.dontMock('../../config/database');
    jest.dontMock('../../utils/helpers');
    jest.dontMock('../../middleware/auth');
    jest.dontMock('../../middleware/factory');
    jest.dontMock('../../core/workflow');
    jest.dontMock('../../shared/errors');
  });

  test('moves request to approved stage, sets status In Progress', async () => {
    const state = defaultState();
    const { router, recordWorkflow, logAudit } = loadRoute(state);
    const handler = findHandler(router, 'post', '/:id/approve');
    const res = makeRes();

    await handler(makeReq({ body: { note: 'Looks good' } }), res, jest.fn());

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(state.updates).toEqual(expect.arrayContaining([
      expect.objectContaining({ table: 'requests', payload: expect.objectContaining({ current_stage: 'approved', status: 'In Progress' }) }),
    ]));
    expect(recordWorkflow).toHaveBeenCalledWith(expect.anything(), 'approved', expect.anything(), expect.objectContaining({ toStage: 'approved' }));
    expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({ action: 'APPROVED', entityType: 'request' }));
  });

  test('returns 404 when request not found', async () => {
    const state = { ...defaultState(), request: null };
    const { router } = loadRoute(state);
    const handler = findHandler(router, 'post', '/:id/approve');
    const res = makeRes();
    const next = jest.fn();

    await handler(makeReq({ body: { note: 'ok' } }), res, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 404 }));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('requests.routes — POST /:id/reject', () => {
  afterEach(() => {
    jest.dontMock('../../config/database');
    jest.dontMock('../../utils/helpers');
    jest.dontMock('../../middleware/auth');
    jest.dontMock('../../middleware/factory');
    jest.dontMock('../../core/workflow');
    jest.dontMock('../../shared/errors');
  });

  test('requires rejection reason — returns 400 if missing', async () => {
    const state = defaultState();
    const { router } = loadRoute(state);
    const handler = findHandler(router, 'post', '/:id/reject');
    const next = jest.fn();

    await handler(makeReq({ body: {} }), makeRes(), next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 400 }));
  });

  test('moves request to rejected stage with reason', async () => {
    const state = defaultState();
    const { router, recordWorkflow } = loadRoute(state);
    const handler = findHandler(router, 'post', '/:id/reject');
    const res = makeRes();

    await handler(makeReq({ body: { reason: 'Budget not available' } }), res, jest.fn());

    expect(res.statusCode).toBe(200);
    expect(state.updates).toEqual(expect.arrayContaining([
      expect.objectContaining({ table: 'requests', payload: expect.objectContaining({ current_stage: 'rejected', status: 'Rejected', rejection_reason: 'Budget not available' }) }),
    ]));
    expect(recordWorkflow).toHaveBeenCalledWith(expect.anything(), 'rejected', expect.anything(), expect.objectContaining({ note: 'Budget not available' }));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('requests.routes — POST /:id/forward', () => {
  afterEach(() => {
    jest.dontMock('../../config/database');
    jest.dontMock('../../utils/helpers');
    jest.dontMock('../../middleware/auth');
    jest.dontMock('../../middleware/factory');
    jest.dontMock('../../core/workflow');
    jest.dontMock('../../shared/errors');
  });

  test('requires to_team — returns 400 if missing', async () => {
    const state = defaultState();
    const { router } = loadRoute(state);
    const handler = findHandler(router, 'post', '/:id/forward');
    const next = jest.fn();

    await handler(makeReq({ body: {} }), makeRes(), next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 400 }));
  });

  test('forwards to IT team and records workflow event', async () => {
    const state = defaultState();
    const { router, recordWorkflow } = loadRoute(state);
    const handler = findHandler(router, 'post', '/:id/forward');
    const res = makeRes();

    await handler(makeReq({ body: { to_team: 'IT', note: 'Sending to IT' } }), res, jest.fn());

    expect(res.statusCode).toBe(200);
    expect(recordWorkflow).toHaveBeenCalledWith(expect.anything(), 'forwarded', expect.anything(), expect.objectContaining({ forwardedTo: 'IT' }));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('requests.routes — POST /:id/resolve', () => {
  afterEach(() => {
    jest.dontMock('../../config/database');
    jest.dontMock('../../utils/helpers');
    jest.dontMock('../../middleware/auth');
    jest.dontMock('../../middleware/factory');
    jest.dontMock('../../core/workflow');
    jest.dontMock('../../shared/errors');
  });

  test('marks request resolved with note and timestamp', async () => {
    const state = defaultState();
    const { router, recordWorkflow } = loadRoute(state);
    const handler = findHandler(router, 'post', '/:id/resolve');
    const res = makeRes();

    await handler(makeReq({ body: { note: 'Laptop delivered' } }), res, jest.fn());

    expect(res.statusCode).toBe(200);
    expect(state.updates).toEqual(expect.arrayContaining([
      expect.objectContaining({ table: 'requests', payload: expect.objectContaining({ current_stage: 'resolved', status: 'Resolved' }) }),
    ]));
    expect(recordWorkflow).toHaveBeenCalledWith(expect.anything(), 'resolved', expect.anything(), expect.objectContaining({ toStage: 'resolved', note: 'Laptop delivered' }));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('requests.routes — POST /:id/comment', () => {
  afterEach(() => {
    jest.dontMock('../../config/database');
    jest.dontMock('../../utils/helpers');
    jest.dontMock('../../middleware/auth');
    jest.dontMock('../../middleware/factory');
    jest.dontMock('../../core/workflow');
    jest.dontMock('../../shared/errors');
  });

  test('requires note — returns 400 if missing', async () => {
    const state = defaultState();
    const { router } = loadRoute(state);
    const handler = findHandler(router, 'post', '/:id/comment');
    const next = jest.fn();

    await handler(makeReq({ body: {} }), makeRes(), next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 400 }));
  });

  test('adds comment without changing request stage', async () => {
    const state = defaultState();
    const { router, recordWorkflow, logAudit } = loadRoute(state);
    const handler = findHandler(router, 'post', '/:id/comment');
    const res = makeRes();

    await handler(makeReq({ body: { note: 'Working on it' } }), res, jest.fn());

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toEqual(expect.objectContaining({ commented: true }));
    expect(recordWorkflow).toHaveBeenCalledWith(expect.anything(), 'commented', expect.anything(), expect.objectContaining({
      fromStage: state.request.current_stage,
      toStage: state.request.current_stage,
      note: 'Working on it',
    }));
    expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({ action: 'COMMENT', entityType: 'request' }));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('requests.routes — GET /:id/workflow', () => {
  afterEach(() => {
    jest.dontMock('../../config/database');
    jest.dontMock('../../utils/helpers');
    jest.dontMock('../../middleware/auth');
    jest.dontMock('../../middleware/factory');
    jest.dontMock('../../core/workflow');
    jest.dontMock('../../shared/errors');
  });

  test('returns timeline with stage_label for each event', async () => {
    const state = defaultState();
    state.workflow = [
      { id: 'wf-1', request_id: 'req-1', action: 'submitted', to_stage: 'pending_approval', created_at: new Date() },
      { id: 'wf-2', request_id: 'req-1', action: 'approved', to_stage: 'approved', created_at: new Date() },
    ];
    const { router } = loadRoute(state);
    const handler = findHandler(router, 'get', '/:id/workflow');
    const res = makeRes();

    await handler(makeReq(), res, jest.fn());

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data[0]).toHaveProperty('stage_label');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('requests.routes — POST /:id/work-order', () => {
  afterEach(() => {
    jest.dontMock('../../config/database');
    jest.dontMock('../../utils/helpers');
    jest.dontMock('../../middleware/auth');
    jest.dontMock('../../middleware/factory');
    jest.dontMock('../../core/workflow');
    jest.dontMock('../../shared/errors');
  });

  test('creates linked work order and updates request status', async () => {
    const state = defaultState();
    const { router, recordWorkflow, logAudit } = loadRoute(state);
    const handler = findHandler(router, 'post', '/:id/work-order');
    const res = makeRes();

    await handler(makeReq({ body: { title: 'WO for laptop', type: 'Repair', priority: 'High' } }), res, jest.fn());

    expect(res.statusCode).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveProperty('workOrder');
    expect(res.body.data).toHaveProperty('request');
    expect(state.inserts).toEqual(expect.arrayContaining([
      expect.objectContaining({ table: 'work_orders' }),
    ]));
    expect(recordWorkflow).toHaveBeenCalledWith(expect.anything(), 'work_order_created', expect.anything(), expect.objectContaining({ fromStage: state.request.current_stage }));
    expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({ action: 'CREATE', entityType: 'work_order' }));
  });

  test('returns 404 when request not found', async () => {
    const state = { ...defaultState(), request: null };
    const { router } = loadRoute(state);
    const handler = findHandler(router, 'post', '/:id/work-order');
    const next = jest.fn();

    await handler(makeReq({ body: { title: 'WO' } }), makeRes(), next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 404 }));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('requests.routes — PUT /:id (legacy update)', () => {
  afterEach(() => {
    jest.dontMock('../../config/database');
    jest.dontMock('../../utils/helpers');
    jest.dontMock('../../middleware/auth');
    jest.dontMock('../../middleware/factory');
    jest.dontMock('../../core/workflow');
    jest.dontMock('../../shared/errors');
  });

  test('updates allowed fields and writes audit log', async () => {
    const state = defaultState();
    const { router, logAudit } = loadRoute(state);
    const handler = findHandler(router, 'put', '/:id');
    const res = makeRes();

    await handler(makeReq({ body: { status: 'In Progress', priority: 'High' } }), res, jest.fn());

    expect(res.statusCode).toBe(200);
    expect(state.updates).toEqual(expect.arrayContaining([
      expect.objectContaining({ table: 'requests', payload: expect.objectContaining({ status: 'In Progress', priority: 'High' }) }),
    ]));
    expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({ action: 'UPDATE', entityType: 'request' }));
  });

  test('sets resolved_at when status is Resolved', async () => {
    const state = defaultState();
    const { router } = loadRoute(state);
    const handler = findHandler(router, 'put', '/:id');
    const res = makeRes();

    await handler(makeReq({ body: { status: 'Resolved' } }), res, jest.fn());

    expect(state.updates).toEqual(expect.arrayContaining([
      expect.objectContaining({ payload: expect.objectContaining({ resolved_at: expect.any(Date) }) }),
    ]));
  });

  test('returns 404 when request not found', async () => {
    const state = { ...defaultState(), request: null };
    const { router } = loadRoute(state);
    const handler = findHandler(router, 'put', '/:id');
    const next = jest.fn();

    await handler(makeReq({ body: { status: 'In Progress' } }), makeRes(), next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 404 }));
  });
});
