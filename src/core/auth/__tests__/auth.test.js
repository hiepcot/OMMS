jest.mock('../../factory-scope', () => ({
  factoryMiddleware: jest.fn((req, res, next) => next()),
}));
jest.mock('../../../config/database', () => jest.fn());

const jwt = require('jsonwebtoken');

describe('core/auth', () => {
  const originalSecret = process.env.JWT_SECRET;

  beforeEach(() => {
    jest.resetModules();
    process.env.JWT_SECRET = 'test-secret';
  });

  afterEach(() => {
    process.env.JWT_SECRET = originalSecret;
  });

  test('generates and verifies a token payload', () => {
    const { generateToken, verifyToken } = require('../index');
    const token = generateToken({
      id: 'user-1',
      email: 'user@example.com',
      role: 'Admin',
      name: 'User',
      department_id: 'dept-1',
      factory_id: 'factory-1',
    });

    const decoded = verifyToken(token);
    expect(decoded).toMatchObject({
      id: 'user-1',
      email: 'user@example.com',
      role: 'Admin',
      factory_id: 'factory-1',
    });
  });

  test('authenticate attaches decoded user and applies factory middleware', () => {
    const db = require('../../../config/database');
    db.mockReturnValue({
      where: jest.fn().mockReturnThis(),
      whereNull: jest.fn().mockReturnThis(),
      first: jest.fn().mockResolvedValue({
        id: 'user-1',
        email: 'user@example.com',
        name: 'User',
        role: 'Admin',
        factory_id: 'factory-1',
      }),
    });

    const { authenticate } = require('../index');
    const token = jwt.sign({ id: 'user-1', role: 'Admin', factory_id: 'factory-1' }, 'test-secret');
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = {};
    const next = jest.fn();

    return authenticate(req, res, next).then(() => {
      expect(req.user).toMatchObject({ id: 'user-1', role: 'Admin', factory_id: 'factory-1' });
      expect(next).toHaveBeenCalled();
    });
  });

  test('authenticate rejects inactive users', async () => {
    const db = require('../../../config/database');
    db.mockReturnValue({
      where: jest.fn().mockReturnThis(),
      whereNull: jest.fn().mockReturnThis(),
      first: jest.fn().mockResolvedValue({ id: 'user-1', status: 'Inactive' }),
    });

    const { authenticate } = require('../index');
    const token = jwt.sign({ id: 'user-1' }, 'test-secret');
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    await authenticate(req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: 'Account is inactive' });
  });
});
