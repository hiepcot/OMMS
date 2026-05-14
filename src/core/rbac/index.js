const ROLES = Object.freeze({
  SUPER_ADMIN: 'SuperAdmin',
  ADMIN: 'Admin',
  SUPER_USER: 'SuperUser',
  USER: 'User',
  EMPLOYEE: 'Employee',
  VIEWER: 'Viewer',
});

const ROLE_GROUPS = Object.freeze({
  platformAdmins: [ROLES.SUPER_ADMIN],
  factoryAdmins: [ROLES.SUPER_ADMIN, ROLES.ADMIN],
  operators: [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SUPER_USER],
  authenticated: [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SUPER_USER, ROLES.USER, ROLES.EMPLOYEE, ROLES.VIEWER],
});

const PERMISSION_MATRIX = Object.freeze({
  factoryAggregateView: [ROLES.SUPER_ADMIN],
  dashboard: ROLE_GROUPS.authenticated,
  users: [ROLES.SUPER_ADMIN, ROLES.ADMIN],
  settings: [ROLES.SUPER_ADMIN, ROLES.ADMIN],
  assetsRead: ROLE_GROUPS.authenticated,
  assetsOperate: ROLE_GROUPS.operators,
  requestsRead: ROLE_GROUPS.authenticated,
  requestsApprove: [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SUPER_USER],
  workOrdersOperate: ROLE_GROUPS.operators,
  incidentsOperate: ROLE_GROUPS.operators,
  stockTransactions: ROLE_GROUPS.operators,
  licenseCompliance: [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SUPER_USER, ROLES.VIEWER],
  reports: [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SUPER_USER, ROLES.VIEWER],
  auditLog: [ROLES.SUPER_ADMIN, ROLES.ADMIN],
});

function normalizeRoles(roles) {
  return roles.flat().filter(Boolean);
}

function hasRole(user, roles) {
  if (!user?.role) return false;
  return normalizeRoles(roles).includes(user.role);
}

function requireRoles(...roles) {
  const allowedRoles = normalizeRoles(roles);

  return (req, res, next) => {
    if (!hasRole(req.user, allowedRoles)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    return next();
  };
}

function canSeeFactoryAggregate(user) {
  return user?.role === ROLES.SUPER_ADMIN;
}

function canManageFactoryData(user) {
  return hasRole(user, ROLE_GROUPS.factoryAdmins);
}

function canOperateFactoryData(user) {
  return hasRole(user, ROLE_GROUPS.operators);
}

function getPermissionMatrix() {
  return PERMISSION_MATRIX;
}

function getUserPermissions(user) {
  return Object.fromEntries(
    Object.entries(PERMISSION_MATRIX).map(([permission, roles]) => [permission, hasRole(user, roles)]),
  );
}

function applyAssetOwnershipScope(query, user, tableName = 'assets') {
  if (!user || user.role !== ROLES.USER) return query;
  return query.where(`${tableName}.assigned_user_id`, user.id);
}

function applyRequestOwnershipScope(query, user, tableName = 'requests') {
  if (!user) return query;

  if (user.role === ROLES.USER || user.role === ROLES.EMPLOYEE) {
    return query.where(`${tableName}.requested_by`, user.id);
  }

  if (user.role === ROLES.SUPER_USER) {
    return query.where((builder) => {
      builder
        .where(`${tableName}.department_id`, user.department_id)
        .orWhere(`${tableName}.forwarded_to_user`, user.id)
        .orWhere(`${tableName}.requested_by`, user.id);
    });
  }

  return query;
}

module.exports = {
  ROLE_GROUPS,
  ROLES,
  PERMISSION_MATRIX,
  applyAssetOwnershipScope,
  applyRequestOwnershipScope,
  canManageFactoryData,
  canOperateFactoryData,
  canSeeFactoryAggregate,
  getPermissionMatrix,
  getUserPermissions,
  hasRole,
  requireRoles,
};
