const router = require('express').Router();
const db = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');
const { logAudit, parsePagination } = require('../utils/helpers');

const WRITE_ROLES = ['SuperAdmin', 'Admin'];
const EMPLOYEE_STATUSES = new Set(['Active', 'Onboarding', 'Transferred', 'Suspended', 'Terminated']);

router.use(authenticate);

function normalizeEmployeePayload(body, { partial = false } = {}) {
  const payload = {};
  const fields = [
    'employee_code',
    'full_name',
    'email',
    'phone',
    'position',
    'department_id',
    'department_name',
    'location_id',
    'location_name',
    'manager_employee_id',
    'start_date',
    'end_date',
    'status',
    'source',
  ];

  fields.forEach((field) => {
    if (body[field] !== undefined) payload[field] = body[field];
  });

  if (payload.employee_code !== undefined) payload.employee_code = payload.employee_code ? String(payload.employee_code).trim().toUpperCase() : null;
  if (payload.full_name !== undefined) payload.full_name = String(payload.full_name || '').trim();
  if (payload.email !== undefined) payload.email = payload.email ? String(payload.email).trim().toLowerCase() : null;
  if (payload.phone !== undefined) payload.phone = payload.phone || null;
  if (payload.position !== undefined) payload.position = payload.position || null;
  if (payload.department_id !== undefined) payload.department_id = payload.department_id || null;
  if (payload.department_name !== undefined) payload.department_name = payload.department_name || null;
  if (payload.location_id !== undefined) payload.location_id = payload.location_id || null;
  if (payload.location_name !== undefined) payload.location_name = payload.location_name || null;
  if (payload.manager_employee_id !== undefined) payload.manager_employee_id = payload.manager_employee_id || null;
  if (payload.start_date !== undefined) payload.start_date = payload.start_date || null;
  if (payload.end_date !== undefined) payload.end_date = payload.end_date || null;
  if (payload.status === undefined && !partial) payload.status = 'Active';
  if (payload.source === undefined && !partial) payload.source = 'manual';

  return payload;
}

function validateEmployeePayload(payload, { partial = false } = {}) {
  if ((!partial || payload.full_name !== undefined) && !payload.full_name) {
    return 'full_name is required';
  }
  if (payload.status !== undefined && !EMPLOYEE_STATUSES.has(payload.status)) {
    return 'status is invalid';
  }
  return null;
}

function selectEmployees(query) {
  return query
    .leftJoin('departments as d', 'employees.department_id', 'd.id')
    .leftJoin('locations as l', 'employees.location_id', 'l.id')
    .leftJoin('users as u', 'employees.user_id', 'u.id')
    .leftJoin('employees as manager', 'employees.manager_employee_id', 'manager.id')
    .select(
      'employees.*',
      'd.name as department_resolved_name',
      'l.name as location_resolved_name',
      'u.name as user_name',
      'u.email as user_email',
      'u.status as user_status',
      'manager.full_name as manager_name',
      'manager.email as manager_email',
    );
}

async function loadScopedEmployee(req, id, conn = db) {
  return selectEmployees(factoryScope(conn('employees'), req, 'employees'))
    .where('employees.id', id)
    .whereNull('employees.deleted_at')
    .first();
}

async function loadLinkableUser(trx, req, userId, factoryId) {
  if (!userId) return null;
  return factoryScope(trx('users'), req)
    .where({ id: userId, factory_id: factoryId })
    .whereNull('deleted_at')
    .first();
}

async function validateManager(trx, req, managerEmployeeId, factoryId, employeeId = null) {
  if (!managerEmployeeId) return null;
  if (employeeId && String(managerEmployeeId) === String(employeeId)) {
    const err = new Error('Employee cannot be their own manager');
    err.statusCode = 400;
    throw err;
  }
  const manager = await factoryScope(trx('employees'), req)
    .where({ id: managerEmployeeId, factory_id: factoryId })
    .whereNull('deleted_at')
    .first();
  if (!manager) {
    const err = new Error('Manager employee not found in this factory');
    err.statusCode = 404;
    throw err;
  }
  return manager;
}

async function validateScopedReference(trx, table, id, factoryId, label) {
  if (!id) return null;
  const row = await trx(table).where({ id, factory_id: factoryId }).first();
  if (!row) {
    const err = new Error(`${label} not found in target factory`);
    err.statusCode = 404;
    throw err;
  }
  return row;
}

router.get('/', async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const { search, status, department_id } = req.query;

    let query = factoryScope(db('employees'), req, 'employees')
      .whereNull('employees.deleted_at');

    if (search) {
      query = query.where((builder) => {
        builder
          .where('employees.full_name', 'ilike', `%${search}%`)
          .orWhere('employees.email', 'ilike', `%${search}%`)
          .orWhere('employees.employee_code', 'ilike', `%${search}%`);
      });
    }
    if (status) query = query.where('employees.status', status);
    if (department_id) query = query.where('employees.department_id', department_id);

    const [{ count }] = await query.clone().count('employees.id as count');
    const employees = await selectEmployees(query.clone())
      .orderBy('employees.full_name')
      .limit(limit)
      .offset(offset);

    return res.json({
      data: employees,
      pagination: {
        page,
        limit,
        total: Number(count),
        totalPages: Math.ceil(Number(count) / limit),
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const employee = await loadScopedEmployee(req, req.params.id);
    if (!employee) return res.status(404).json({ error: 'Employee not found' });

    const [assetAssignments, licenseAssignments] = await Promise.all([
      factoryScope(db('asset_assignments'), req)
        .where({ employee_id: employee.id, status: 'Active' })
        .whereNull('returned_at')
        .count('id as count')
        .first(),
      factoryScope(db('license_assignments'), req)
        .where({ employee_id: employee.id, status: 'Active' })
        .whereNull('revoked_at')
        .count('id as count')
        .first(),
    ]);

    return res.json({
      ...employee,
      active_asset_assignments: Number(assetAssignments?.count || 0),
      active_license_assignments: Number(licenseAssignments?.count || 0),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/', authorize(...WRITE_ROLES), async (req, res, next) => {
  try {
    const targetFactoryId = req.user.role === 'SuperAdmin' ? (req.body.factory_id || req.factoryId) : req.factoryId;
    if (!targetFactoryId) return res.status(400).json({ error: 'factory_id is required' });

    const payload = normalizeEmployeePayload(req.body);
    const validationError = validateEmployeePayload(payload);
    if (validationError) return res.status(400).json({ error: validationError });

    const employee = await db.transaction(async (trx) => {
      const linkUser = await loadLinkableUser(trx, req, req.body.user_id, targetFactoryId);
      if (req.body.user_id && !linkUser) {
        const err = new Error('Linked user not found in this factory');
        err.statusCode = 404;
        throw err;
      }
      await validateManager(trx, req, payload.manager_employee_id, targetFactoryId);

      const [created] = await trx('employees')
        .insert({
          ...payload,
          factory_id: targetFactoryId,
          user_id: linkUser?.id || null,
          created_by: req.user?.id || null,
        })
        .returning('*');

      if (linkUser && String(linkUser.employee_id || '') !== String(created.id)) {
        await trx('users').where({ id: linkUser.id, factory_id: targetFactoryId }).update({ employee_id: created.id, updated_at: new Date() });
      }

      await logAudit({
        req,
        db: trx,
        factoryId: targetFactoryId,
        action: 'CREATE',
        entityType: 'employee',
        entityId: created.id,
        newValues: created,
      });

      return created;
    });

    return res.status(201).json(employee);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Employee email or code already exists for this factory' });
    return next(err);
  }
});

router.put('/:id', authorize(...WRITE_ROLES), async (req, res, next) => {
  try {
    const existing = await loadScopedEmployee(req, req.params.id);
    if (!existing) return res.status(404).json({ error: 'Employee not found' });

    const payload = normalizeEmployeePayload(req.body, { partial: true });
    const validationError = validateEmployeePayload(payload, { partial: true });
    if (validationError) return res.status(400).json({ error: validationError });

    const updated = await db.transaction(async (trx) => {
      const linkUser = req.body.user_id !== undefined
        ? await loadLinkableUser(trx, req, req.body.user_id, existing.factory_id)
        : null;
      if (req.body.user_id && !linkUser) {
        const err = new Error('Linked user not found in this factory');
        err.statusCode = 404;
        throw err;
      }
      await validateManager(trx, req, payload.manager_employee_id, existing.factory_id, existing.id);

      const updates = {
        ...payload,
        ...(req.body.user_id !== undefined ? { user_id: linkUser?.id || null } : {}),
        updated_at: new Date(),
      };

      const [row] = await factoryScope(trx('employees'), req)
        .where({ id: req.params.id })
        .update(updates)
        .returning('*');

      if (req.body.user_id !== undefined) {
        await trx('users').where({ employee_id: row.id, factory_id: row.factory_id }).update({ employee_id: null, updated_at: new Date() });
        if (linkUser) {
          await trx('users').where({ id: linkUser.id, factory_id: row.factory_id }).update({ employee_id: row.id, updated_at: new Date() });
        }
      }

      await logAudit({
        req,
        db: trx,
        factoryId: row.factory_id,
        action: 'UPDATE',
        entityType: 'employee',
        entityId: row.id,
        oldValues: existing,
        newValues: row,
      });

      return row;
    });

    return res.json(updated);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Employee email or code already exists for this factory' });
    return next(err);
  }
});

router.post('/:id/transfer', authorize(...WRITE_ROLES), async (req, res, next) => {
  try {
    const existing = await loadScopedEmployee(req, req.params.id);
    if (!existing) return res.status(404).json({ error: 'Employee not found' });

    const targetFactoryId = req.user.role === 'SuperAdmin'
      ? (req.body.factory_id || existing.factory_id)
      : existing.factory_id;
    if (req.user.role !== 'SuperAdmin' && req.body.factory_id && req.body.factory_id !== existing.factory_id) {
      return res.status(403).json({ error: 'Only SuperAdmin can transfer employees between factories' });
    }

    const targetDepartmentId = req.body.department_id !== undefined ? (req.body.department_id || null) : existing.department_id;
    const targetLocationId = req.body.location_id !== undefined ? (req.body.location_id || null) : existing.location_id;
    const targetDepartmentName = req.body.department_name !== undefined ? (req.body.department_name || null) : existing.department_name;
    const targetLocationName = req.body.location_name !== undefined ? (req.body.location_name || null) : existing.location_name;
    const factoryChanged = String(targetFactoryId) !== String(existing.factory_id);

    if (!factoryChanged
      && String(targetDepartmentId || '') === String(existing.department_id || '')
      && String(targetLocationId || '') === String(existing.location_id || '')
      && targetDepartmentName === existing.department_name
      && targetLocationName === existing.location_name) {
      return res.status(400).json({ error: 'No transfer target changes provided' });
    }

    const transferred = await db.transaction(async (trx) => {
      const [assetAssignmentCount] = await trx('asset_assignments')
        .where({ employee_id: existing.id, status: 'Active', factory_id: existing.factory_id })
        .whereNull('returned_at')
        .count('id as count');
      const [licenseAssignmentCount] = await trx('license_assignments')
        .where({ employee_id: existing.id, status: 'Active', factory_id: existing.factory_id })
        .whereNull('revoked_at')
        .count('id as count');

      if (factoryChanged && (Number(assetAssignmentCount.count) > 0 || Number(licenseAssignmentCount.count) > 0)) {
        const err = new Error('Employee has active asset or license assignments; revoke or return them before factory transfer');
        err.statusCode = 409;
        throw err;
      }

      const department = await validateScopedReference(trx, 'departments', targetDepartmentId, targetFactoryId, 'Department');
      const location = await validateScopedReference(trx, 'locations', targetLocationId, targetFactoryId, 'Location');

      const updates = {
        factory_id: targetFactoryId,
        department_id: targetDepartmentId,
        department_name: department?.name || targetDepartmentName,
        location_id: targetLocationId,
        location_name: location?.name || targetLocationName,
        status: 'Transferred',
        updated_at: new Date(),
      };

      const [row] = await factoryScope(trx('employees'), req)
        .where({ id: existing.id })
        .update(updates)
        .returning('*');

      if (row.user_id) {
        await trx('users')
          .where({ id: row.user_id })
          .update({
            factory_id: targetFactoryId,
            department_id: targetDepartmentId,
            updated_at: new Date(),
          });
      }

      await trx('staff_roster')
        .where({ employee_id: row.id })
        .update({
          factory_id: targetFactoryId,
          department_name: updates.department_name,
          status: 'Active',
          updated_at: new Date(),
        });

      if (row.email) {
        await trx('assets')
          .where({ is_personnel: true, employee_email: row.email, factory_id: existing.factory_id })
          .update({
            factory_id: targetFactoryId,
            department_id: targetDepartmentId,
            location_id: targetLocationId,
            current_status: 'Active',
            updated_at: new Date(),
          });
      }

      await logAudit({
        req,
        db: trx,
        factoryId: targetFactoryId,
        action: 'TRANSFER',
        entityType: 'employee',
        entityId: row.id,
        oldValues: existing,
        newValues: row,
      });

      return row;
    });

    return res.json({ success: true, employee: transferred });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', authorize(...WRITE_ROLES), async (req, res, next) => {
  try {
    const existing = await loadScopedEmployee(req, req.params.id);
    if (!existing) return res.status(404).json({ error: 'Employee not found' });

    const deleted = await db.transaction(async (trx) => {
      const [row] = await factoryScope(trx('employees'), req)
        .where({ id: req.params.id })
        .update({
          status: 'Terminated',
          end_date: req.body?.end_date || new Date().toISOString().slice(0, 10),
          deleted_at: new Date(),
          updated_at: new Date(),
        })
        .returning('*');

      await trx('users').where({ employee_id: row.id, factory_id: row.factory_id }).update({ employee_id: null, updated_at: new Date() });

      await logAudit({
        req,
        db: trx,
        factoryId: row.factory_id,
        action: 'DELETE',
        entityType: 'employee',
        entityId: row.id,
        oldValues: existing,
        newValues: row,
      });

      return row;
    });

    return res.json({ success: true, employee: deleted });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
