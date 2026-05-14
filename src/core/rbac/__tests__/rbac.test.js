const {
  ROLE_GROUPS,
  ROLES,
  canManageFactoryData,
  getUserPermissions,
  hasRole,
  requireRoles,
} = require('../index');

describe('core/rbac', () => {
  test('checks single and grouped roles', () => {
    expect(hasRole({ role: ROLES.ADMIN }, [ROLES.ADMIN])).toBe(true);
    expect(hasRole({ role: ROLES.SUPER_USER }, ROLE_GROUPS.operators)).toBe(true);
    expect(hasRole({ role: ROLES.USER }, ROLE_GROUPS.factoryAdmins)).toBe(false);
  });

  test('factory data management is admin-only', () => {
    expect(canManageFactoryData({ role: ROLES.SUPER_ADMIN })).toBe(true);
    expect(canManageFactoryData({ role: ROLES.ADMIN })).toBe(true);
    expect(canManageFactoryData({ role: ROLES.SUPER_USER })).toBe(false);
  });

  test('requireRoles blocks unauthorized users', () => {
    const req = { user: { role: ROLES.USER } };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    const next = jest.fn();

    requireRoles(ROLES.ADMIN)(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ error: 'Insufficient permissions' });
    expect(next).not.toHaveBeenCalled();
  });

  test('returns detailed permission map for control panels', () => {
    const adminPermissions = getUserPermissions({ role: ROLES.ADMIN });
    const userPermissions = getUserPermissions({ role: ROLES.USER });

    expect(adminPermissions.users).toBe(true);
    expect(adminPermissions.auditLog).toBe(true);
    expect(userPermissions.users).toBe(false);
    expect(userPermissions.requestsRead).toBe(true);
  });
});
