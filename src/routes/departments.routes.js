const router = require('express').Router();
const db = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');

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
    res.json(departments);
  } catch (err) { next(err); }
});

// GET /api/departments/users — list users available as approver (for picker)
router.get('/users', async (req, res, next) => {
  try {
    const users = await db('users')
      .select('id', 'name', 'email', 'role', 'department_id')
      .whereNull('deleted_at')
      .whereIn('role', ['SuperAdmin', 'Admin', 'SuperUser'])
      .orderBy('name');
    res.json(users);
  } catch (err) { next(err); }
});

// POST /api/departments
router.post('/', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    const { name, manager_id } = req.body;
    if (!name) return res.status(400).json({ error: 'Name is required' });
    const targetFactoryId = req.body.factory_id || req.factoryId;
    const [dept] = await db('departments').insert({ name, manager_id, factory_id: targetFactoryId }).returning('*');
    res.status(201).json(dept);
  } catch (err) { next(err); }
});

// PUT /api/departments/:id
router.put('/:id', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    const updates = {};
    ['name', 'manager_id', 'factory_id'].forEach(f => {
      if (req.body[f] !== undefined) updates[f] = req.body[f];
    });
    const [dept] = await factoryScope(db('departments'), req).where({ id: req.params.id }).update(updates).returning('*');
    res.json(dept);
  } catch (err) { next(err); }
});

// PUT /api/departments/:id/approver  — assign or clear department approver
router.put('/:id/approver', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    const { user_id } = req.body; // null = clear approver

    let superuser_name = null;
    let superuser_email = null;

    if (user_id) {
      const u = await db('users').where({ id: user_id }).first();
      if (!u) return res.status(404).json({ error: 'User not found' });
      superuser_name  = u.name;
      superuser_email = u.email;
    }

    const [dept] = await factoryScope(db('departments'), req)
      .where({ id: req.params.id })
      .update({ superuser_id: user_id || null, superuser_email: superuser_email })
      .returning('*');

    res.json({ ...dept, superuser_name, superuser_email });
  } catch (err) { next(err); }
});

// DELETE /api/departments/:id
router.delete('/:id', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    const [{ count }] = await factoryScope(db('assets'), req).where({ department_id: req.params.id }).whereNull('deleted_at').count('id as count');
    if (parseInt(count) > 0) {
      return res.status(400).json({ error: `Cannot delete: ${count} assets belong to this department` });
    }
    await factoryScope(db('departments'), req).where({ id: req.params.id }).del();
    res.json({ message: 'Department deleted' });
  } catch (err) { next(err); }
});

module.exports = router;
