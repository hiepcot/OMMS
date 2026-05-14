const router = require('express').Router();
const db = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');
const { logAudit } = require('../utils/helpers');
const { ok, created, AppError } = require('../shared/errors');

// Require auth for all routes
router.use(authenticate);

// GET /api/departments
router.get('/', async (req, res, next) => {
  try {
    const departments = await factoryScope(db('departments'), req, 'departments')
      .select(
        'departments.*',
        'mgr.name as manager_name',
        'su.id   as superuser_id',
        'su.name as superuser_name',
        'su.email as superuser_email',
      )
      .leftJoin('users as mgr', 'departments.manager_id',  'mgr.id')
      .leftJoin('users as su',  'departments.superuser_id', 'su.id')
      .orderBy('departments.name');
    return ok(res, departments);
  } catch (err) { next(err); }
});

// GET /api/departments/users — list users available as approver (for picker)
router.get('/users', async (req, res, next) => {
  try {
    const users = await factoryScope(db('users'), req, 'users')
      .select('id', 'name', 'email', 'role', 'department_id')
      .whereNull('deleted_at')
      .whereIn('role', ['SuperAdmin', 'Admin', 'SuperUser'])
      .orderBy('name');
    return ok(res, users);
  } catch (err) { next(err); }
});

// POST /api/departments
router.post('/', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    const { name, manager_id } = req.body;
    if (!name) throw AppError.badRequest('Name is required', 'NAME_REQUIRED');
    const targetFactoryId = req.body.factory_id || req.factoryId;
    const [dept] = await db('departments').insert({ name, manager_id, factory_id: targetFactoryId }).returning('*');

    await logAudit({
      req,
      factoryId: targetFactoryId,
      action: 'CREATE',
      entityType: 'department',
      entityId: dept.id,
      newValues: dept,
    });

    return created(res, dept);
  } catch (err) { next(err); }
});

// PUT /api/departments/:id
router.put('/:id', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    const existing = await factoryScope(db('departments'), req).where({ id: req.params.id }).first();
    if (!existing) throw AppError.notFound('Department not found');

    const updates = {};
    ['name', 'manager_id', 'factory_id'].forEach(f => {
      if (req.body[f] !== undefined) updates[f] = req.body[f];
    });
    const [dept] = await factoryScope(db('departments'), req).where({ id: req.params.id }).update(updates).returning('*');

    await logAudit({
      req,
      factoryId: dept.factory_id,
      action: 'UPDATE',
      entityType: 'department',
      entityId: dept.id,
      oldValues: existing,
      newValues: dept,
    });

    return ok(res, dept);
  } catch (err) { next(err); }
});

// PUT /api/departments/:id/approver  — assign or clear department approver
router.put('/:id/approver', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    const { user_id } = req.body; // null = clear approver
    const existing = await factoryScope(db('departments'), req).where({ id: req.params.id }).first();
    if (!existing) throw AppError.notFound('Department not found');

    let superuser_name = null;
    let superuser_email = null;

    if (user_id) {
      const u = await factoryScope(db('users'), req, 'users').where({ id: user_id }).first();
      if (!u) throw AppError.notFound('User not found');
      superuser_name  = u.name;
      superuser_email = u.email;
    }

    const [dept] = await factoryScope(db('departments'), req)
      .where({ id: req.params.id })
      .update({ superuser_id: user_id || null, superuser_email: superuser_email })
      .returning('*');

    await logAudit({
      req,
      factoryId: dept.factory_id,
      action: 'UPDATE',
      entityType: 'department',
      entityId: dept.id,
      oldValues: existing,
      newValues: dept,
    });

    return ok(res, { ...dept, superuser_name, superuser_email });
  } catch (err) { next(err); }
});

// DELETE /api/departments/:id
router.delete('/:id', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    const existing = await factoryScope(db('departments'), req).where({ id: req.params.id }).first();
    if (!existing) throw AppError.notFound('Department not found');

    const [{ count }] = await factoryScope(db('assets'), req).where({ department_id: req.params.id }).whereNull('deleted_at').count('id as count');
    if (parseInt(count) > 0) {
      throw AppError.badRequest(`Cannot delete: ${count} assets belong to this department`, 'DEPT_IN_USE');
    }
    await factoryScope(db('departments'), req).where({ id: req.params.id }).del();

    await logAudit({
      req,
      factoryId: existing.factory_id,
      action: 'DELETE',
      entityType: 'department',
      entityId: existing.id,
      oldValues: existing,
    });

    return ok(res, { message: 'Department deleted' });
  } catch (err) { next(err); }
});

module.exports = router;
