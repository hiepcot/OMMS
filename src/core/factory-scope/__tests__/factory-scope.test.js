jest.mock('../../../config/database', () => jest.fn());

describe('core/factory-scope', () => {
  let core;
  let conn;

  beforeEach(() => {
    jest.resetModules();
    conn = jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      select: jest.fn().mockResolvedValue([
        { id: 'factory-1', code: 'F1', name: 'Factory 1' },
        { id: 'factory-2', code: 'F2', name: 'Factory 2' },
      ]),
    }));
    core = require('../index');
    core.clearFactoryCache();
  });

  test('locks regular users to their own factory', async () => {
    const context = await core.resolveFactoryContext({
      user: { role: 'Admin', factory_id: 'factory-1' },
      headerFactoryId: 'factory-2',
      conn,
    });

    expect(context.factoryId).toBe('factory-1');
    expect(context.isAllFactories).toBe(false);
  });

  test('allows SuperAdmin aggregate mode with x-factory-id all', async () => {
    const context = await core.resolveFactoryContext({
      user: { role: 'SuperAdmin', factory_id: 'factory-1' },
      headerFactoryId: 'all',
      conn,
    });

    expect(context.factoryId).toBeNull();
    expect(context.isAllFactories).toBe(true);
  });

  test('rejects invalid SuperAdmin factory selection', async () => {
    await expect(core.resolveFactoryContext({
      user: { role: 'SuperAdmin', factory_id: 'factory-1' },
      headerFactoryId: 'missing-factory',
      conn,
    })).rejects.toMatchObject({ status: 400, message: 'Invalid factory ID' });
  });
});
