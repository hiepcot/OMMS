export const routePermissions = {
  '/dashboard': ['SuperAdmin', 'Admin', 'SuperUser', 'User'],
  '/items': ['SuperAdmin', 'Admin', 'SuperUser'],
  '/inventory': ['SuperAdmin', 'Admin', 'SuperUser'],
  '/stock': ['SuperAdmin', 'Admin', 'SuperUser'],
  '/scan': ['SuperAdmin', 'Admin', 'SuperUser', 'User'],
  '/requests': ['SuperAdmin', 'Admin', 'SuperUser', 'User'],
  '/maintenance': ['SuperAdmin', 'Admin', 'SuperUser'],
  '/documents': ['SuperAdmin', 'Admin', 'SuperUser', 'User'],
  '/reports': ['SuperAdmin', 'Admin', 'SuperUser'],
  '/budget': ['SuperAdmin', 'Admin', 'SuperUser'],
  '/licenses': ['SuperAdmin', 'Admin', 'SuperUser'],
  '/import': ['SuperAdmin', 'Admin', 'SuperUser'],
  '/audit': ['SuperAdmin', 'Admin'],
  '/users': ['SuperAdmin', 'Admin'],
  '/settings': ['SuperAdmin', 'Admin'],
  '/profile': ['SuperAdmin', 'Admin', 'SuperUser', 'User'],
};

export function canAccessRoute(role, path) {
  const roles = routePermissions[path];
  return !roles || roles.includes(role);
}
