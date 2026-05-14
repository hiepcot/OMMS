function createQuery(table, state) {
  const query = {
    table,
    operation: null,
    payload: null,
    where() { return this; },
    whereRaw() { return this; },
    whereNull() { return this; },
    whereIn() { return this; },
    leftJoin() { return this; },
    join() { return this; },
    select() { return this; },
    forUpdate() { return this; },
    orderBy() { return this; },
    first() {
      if (table.startsWith('assets')) return Promise.resolve(state.stockItem);
      if (table === 'inventory_balances') return Promise.resolve(state.existingBalance || null);
      return Promise.resolve(null);
    },
    insert(payload) {
      this.operation = 'insert';
      this.payload = payload;
      state.inserts.push({ table, payload });
      return this;
    },
    update(payload) {
      this.operation = 'update';
      this.payload = payload;
      state.updates.push({ table, payload });
      return this;
    },
    returning() {
      if (table === 'stock_transactions') {
        return Promise.resolve([{ id: 'txn-1', ...this.payload }]);
      }
      return Promise.resolve([{ id: `${table}-1`, ...this.payload }]);
    },
    then(resolve, reject) {
      if (this.operation === 'update' || this.operation === 'insert') {
        return Promise.resolve().then(resolve, reject);
      }
      return Promise.resolve([]).then(resolve, reject);
    },
  };

  return query;
}

function createDbMock(state) {
  const trx = jest.fn(table => createQuery(table, state));
  const db = {
    transaction: jest.fn(async callback => callback(trx)),
  };
  return { db, trx };
}

function loadService(state) {
  jest.resetModules();
  const { db } = createDbMock(state);
  const logAudit = jest.fn(() => Promise.resolve());

  jest.doMock('../../config/database', () => db);
  jest.doMock('../../utils/helpers', () => ({ logAudit }));
  jest.doMock('../../middleware/factory', () => ({ factoryScope: query => query }));

  const service = require('../stock.service');
  return { service, logAudit };
}

describe('stock.service', () => {
  afterEach(() => {
    jest.dontMock('../../config/database');
    jest.dontMock('../../utils/helpers');
    jest.dontMock('../../middleware/factory');
  });

  test('receives stock through transaction, ledger, balance, and audit', async () => {
    const state = {
      stockItem: {
        id: 'item-1',
        factory_id: 'factory-1',
        item_type: 'consumable',
        unit: 'PCS',
        quantity_on_hand: 5,
        location_id: 'loc-1',
      },
      inserts: [],
      updates: [],
    };
    const { service, logAudit } = loadService(state);

    const result = await service.mutateStock(
      { user: { id: 'user-1' }, factoryId: 'factory-1' },
      { itemId: 'item-1', type: 'IN', quantity: 3, toLocationId: 'loc-2', reason: 'receive' },
    );

    expect(result.qtyBefore).toBe(5);
    expect(result.qtyAfter).toBe(8);
    expect(state.inserts).toEqual(expect.arrayContaining([
      expect.objectContaining({
        table: 'stock_transactions',
        payload: expect.objectContaining({
          transaction_type: 'IN',
          quantity: 3,
          quantity_before: 5,
          quantity_after: 8,
        }),
      }),
      expect.objectContaining({
        table: 'inventory_balances',
        payload: expect.objectContaining({
          factory_id: 'factory-1',
          stock_item_id: 'item-1',
          quantity_on_hand: 8,
        }),
      }),
    ]));
    expect(state.updates).toEqual(expect.arrayContaining([
      expect.objectContaining({
        table: 'assets',
        payload: expect.objectContaining({ quantity_on_hand: 8, location_id: 'loc-2' }),
      }),
    ]));
    expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({
      action: 'RECEIVE',
      entityType: 'stock_transaction',
    }));
  });

  test('blocks negative stock before creating ledger rows', async () => {
    const state = {
      stockItem: {
        id: 'item-1',
        factory_id: 'factory-1',
        item_type: 'spare_part',
        unit: 'PCS',
        quantity_on_hand: 2,
      },
      inserts: [],
      updates: [],
    };
    const { service, logAudit } = loadService(state);

    await expect(service.mutateStock(
      { user: { id: 'user-1' }, factoryId: 'factory-1' },
      { itemId: 'item-1', type: 'OUT', quantity: 5 },
    )).rejects.toThrow('Insufficient stock');

    expect(state.inserts).toHaveLength(0);
    expect(logAudit).not.toHaveBeenCalled();
  });
});
