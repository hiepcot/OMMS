const repository = require('../repositories/employee-requests.repository');
const { writeAudit } = require('./audit.service');
const {
  db,
  NON_ASSIGNABLE_ASSET_STATUSES,
  findByEmail,
} = repository;

function asArray(value) {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return value.split(',').map(v => v.trim()).filter(Boolean);
    }
  }
  return [];
}

function parseDetails(details) {
  if (!details) return {};
  if (typeof details === 'object') return details;
  try { return JSON.parse(details); } catch { return {}; }
}

async function getAssignableAssets(req) {
  return repository.assignableAssetsQuery(db, req);
}

async function lookup(req) {
  const q = (req.query.q || '').trim();
  if (!q || q.length < 2) return [];
  const pattern = `%${q}%`;

  const staffRows = await repository.lookupStaff(req, pattern);

  const foundEmails = staffRows.map(r => r.email).filter(Boolean);
  const userRows = await repository.lookupUsers(req, pattern, foundEmails);

  return [
    ...staffRows.map(r => ({ ...r, source: 'staff_roster' })),
    ...userRows.map(r => ({ ...r, roster_id: null, status: 'Active', source: 'users' })),
  ];
}

async function getAssetsByEmail(req) {
  const email = (req.query.email || '').trim().toLowerCase();
  if (!email) return { assets: [], personnelAsset: null, userFound: false };

  const rosterRecord = await repository.getRosterByEmail(req, email);

  let sysUser = null;
  if (rosterRecord?.user_id) {
    sysUser = await repository.getUserById(rosterRecord.user_id);
  }
  if (!sysUser) {
    sysUser = await repository.getUserByEmail(req, email);
  }

  let assets = [];
  if (rosterRecord?.employee_id) {
    assets = await repository.getActiveAssetAssignmentsByEmployee(rosterRecord.employee_id);
  } else if (sysUser) {
    assets = await repository.getAssetsAssignedToUser(req, sysUser.id);
  }

  let personnelAsset = null;
  if (rosterRecord?.personnel_asset_id) {
    personnelAsset = await repository.getPersonnelAssetById(rosterRecord.personnel_asset_id);
  }
  if (!personnelAsset) {
    personnelAsset = await repository.findPersonnelAssetByEmail(req, email);
  }

  return { assets, personnelAsset: personnelAsset || null, userFound: !!sysUser, rosterFound: !!rosterRecord };
}

async function list(req) {
  const isHR = ['SuperAdmin', 'Admin'].includes(req.user.role)
    || req.user.department_name?.toLowerCase().includes('hr')
    || req.user.department_name?.toLowerCase().includes('nhan su')
    || req.user.department_name?.toLowerCase().includes('nhân sự');

  return repository.listRequests(req, isHR);
}

async function create(req) {
  const type = req.body.type || 'onboarding';

  if (type === 'offboarding') {
    const { offboard_email, offboard_reason, last_work_date, full_name, department_name, roster_id } = req.body;
    if (!offboard_email && !full_name) {
      const err = new Error('Email or employee name is required');
      err.statusCode = 400;
      throw err;
    }

    const er = await repository.insertEmployeeRequest({
      requested_by: req.user.id,
      factory_id: req.factoryId,
      type: 'offboarding',
      full_name: full_name || offboard_email,
      offboard_email: offboard_email ? offboard_email.trim().toLowerCase() : null,
      offboard_reason,
      last_work_date: last_work_date || null,
      department_name,
      roster_id: roster_id || null,
      status: 'Pending',
    });
    return { statusCode: 201, body: er };
  }

  const {
    full_name, position, department_name, manager_name, manager_email, manager_employee_id,
    mobile_phone, office_phone, start_date, software_requirements, other_requirements,
  } = req.body;
  if (!full_name) {
    const err = new Error('Full name is required');
    err.statusCode = 400;
    throw err;
  }

  const er = await repository.insertEmployeeRequest({
    requested_by: req.user.id,
    factory_id: req.factoryId,
    type: 'onboarding',
    full_name,
    position,
    department_name,
    manager_name,
    manager_email,
    manager_employee_id: manager_employee_id || null,
    mobile_phone,
    office_phone,
    start_date: start_date || null,
    software_requirements: JSON.stringify(software_requirements || []),
    other_requirements,
    status: 'Pending',
  });

  return { statusCode: 201, body: er };
}

async function completeOnboarding(req, er, updates) {
  const email = req.body.email;
  if (!email) {
    const err = new Error('Email is required to complete onboarding');
    err.statusCode = 400;
    throw err;
  }

  return db.transaction(async trx => {
    const now = new Date();
    const cleanEmail = email.trim().toLowerCase();
    const targetFactoryId = er.factory_id || req.factoryId;
    if (!targetFactoryId) throw new Error('Factory is required to complete onboarding');

    const globalUserByEmail = await trx('users')
      .where(trx.raw('LOWER(email) = ?', [cleanEmail]))
      .whereNull('deleted_at')
      .first();

    if (globalUserByEmail && globalUserByEmail.factory_id !== targetFactoryId) {
      const err = new Error(`Email ${cleanEmail} is already used by another user in a different factory. Enter the new employee's own company email.`);
      err.statusCode = 409;
      throw err;
    }

    let deptId = null;
    if (er.department_name) {
      const dept = await trx('departments')
        .where({ factory_id: targetFactoryId })
        .where('name', 'ilike', er.department_name.trim())
        .first();
      if (dept) deptId = dept.id;
    }

    let managerEmployeeId = er.manager_employee_id || req.body.manager_employee_id || null;
    if (!managerEmployeeId && er.manager_email) {
      const manager = await findByEmail(trx, 'employees', er.manager_email.trim().toLowerCase(), targetFactoryId);
      managerEmployeeId = manager?.id || null;
    }
    if (managerEmployeeId) {
      const manager = await trx('employees')
        .where({ id: managerEmployeeId, factory_id: targetFactoryId })
        .whereNull('deleted_at')
        .first('id');
      if (!manager) {
        const err = new Error('Manager employee not found in this factory');
        err.statusCode = 404;
        throw err;
      }
    }

    let employee = await findByEmail(trx, 'employees', cleanEmail, targetFactoryId);
    const employeeData = {
      full_name: er.full_name,
      email: cleanEmail,
      phone: er.mobile_phone || er.office_phone || null,
      position: er.position,
      department_id: deptId,
      department_name: er.department_name,
      manager_employee_id: managerEmployeeId,
      factory_id: targetFactoryId,
      start_date: er.start_date || null,
      status: 'Active',
      source: 'onboarding',
      onboarding_id: er.id,
      created_by: req.user.id,
      updated_at: now,
      deleted_at: null,
    };

    if (!employee) {
      [employee] = await trx('employees').insert({ ...employeeData, created_at: now }).returning('*');
      await writeAudit(trx, {
        req,
        action: 'ONBOARDING_EMPLOYEE_CREATED',
        entityType: 'employee',
        entityId: employee.id,
        newValues: employee,
        factoryId: targetFactoryId,
      });
    } else {
      const oldEmployee = employee;
      [employee] = await trx('employees').where({ id: employee.id }).update(employeeData).returning('*');
      await writeAudit(trx, {
        req,
        action: 'ONBOARDING_EMPLOYEE_UPDATED',
        entityType: 'employee',
        entityId: employee.id,
        oldValues: oldEmployee,
        newValues: employee,
        factoryId: targetFactoryId,
      });
    }

    const provisionUser = req.body.create_user !== false && req.body.create_login !== false;
    let sysUser = null;
    if (provisionUser) {
      sysUser = await trx('users')
        .where(trx.raw('LOWER(email) = ?', [cleanEmail]))
        .where({ factory_id: targetFactoryId })
        .first();

      if (!sysUser) {
        [sysUser] = await trx('users').insert({
          name: er.full_name,
          email: cleanEmail,
          employee_id: employee.id,
          role: 'User',
          factory_id: targetFactoryId,
          department_id: deptId,
          password_hash: '$2b$10$placeholder',
          status: 'Active',
          created_at: now,
          updated_at: now,
        }).returning('*');
      } else {
        if (sysUser.employee_id && String(sysUser.employee_id) !== String(employee.id)) {
          const err = new Error(`Email ${cleanEmail} is already linked to another employee. Enter the new employee's own company email.`);
          err.statusCode = 409;
          throw err;
        }
        [sysUser] = await trx('users').where({ id: sysUser.id }).update({
          name: er.full_name || sysUser.name,
          employee_id: employee.id,
          department_id: deptId || sysUser.department_id,
          status: 'Active',
          deleted_at: null,
          updated_at: now,
        }).returning('*');
      }
    }

    [employee] = await trx('employees').where({ id: employee.id }).update({
      user_id: sysUser?.id || null,
      updated_at: now,
    }).returning('*');

    let personnelCat = await trx('asset_categories')
      .where(b => b.where('name', 'ilike', 'Nhan vien').orWhere('name', 'ilike', 'Nhân viên').orWhere('name', 'ilike', '%personnel%'))
      .first();
    if (!personnelCat) {
      [personnelCat] = await trx('asset_categories').insert({ name: 'Nhân viên', icon: 'badge' }).returning('*');
    }

    let personnelAsset = await trx('assets')
      .where({ is_personnel: true, factory_id: targetFactoryId })
      .where(trx.raw('LOWER(employee_email) = ?', [cleanEmail]))
      .whereNull('deleted_at')
      .first();

    const personnelData = {
      name: er.full_name || cleanEmail,
      category_id: personnelCat.id,
      is_personnel: true,
      assigned_user_id: sysUser?.id || null,
      employee_email: cleanEmail,
      employee_phone: er.mobile_phone || er.office_phone || null,
      employee_position: er.position,
      employee_start_date: er.start_date || null,
      current_status: 'Active',
      department_id: deptId,
      factory_id: targetFactoryId,
      updated_at: now,
    };

    if (!personnelAsset) {
      [personnelAsset] = await trx('assets').insert({
        ...personnelData,
        notes: `Auto-created from onboarding #${er.id}`,
        created_at: now,
      }).returning('*');
    } else {
      [personnelAsset] = await trx('assets').where({ id: personnelAsset.id }).update(personnelData).returning('*');
    }

    let rosterRecord = await findByEmail(trx, 'staff_roster', cleanEmail, targetFactoryId);
    const rosterData = {
      full_name: er.full_name,
      email: cleanEmail,
      department_name: er.department_name,
      position: er.position,
      start_date: er.start_date || null,
      status: 'Active',
      source: 'onboarding',
      onboarding_id: er.id,
      factory_id: targetFactoryId,
      employee_id: employee.id,
      user_id: sysUser?.id || null,
      personnel_asset_id: personnelAsset.id,
      created_by: req.user.id,
      updated_at: now,
    };

    if (!rosterRecord) {
      [rosterRecord] = await trx('staff_roster').insert({ ...rosterData, created_at: now }).returning('*');
      await writeAudit(trx, {
        req,
        action: 'ONBOARDING_ROSTER_CREATED',
        entityType: 'staff_roster',
        newValues: rosterRecord,
        factoryId: targetFactoryId,
      });
    } else {
      const oldRoster = rosterRecord;
      [rosterRecord] = await trx('staff_roster').where({ id: rosterRecord.id }).update(rosterData).returning('*');
      await writeAudit(trx, {
        req,
        action: 'ONBOARDING_ROSTER_UPDATED',
        entityType: 'staff_roster',
        oldValues: oldRoster,
        newValues: rosterRecord,
        factoryId: targetFactoryId,
      });
    }

    const assignedAssets = [];
    const requestedAssetIds = asArray(req.body.assigned_asset_ids || req.body.asset_ids);
    if (requestedAssetIds.length > 0) {
      const assets = await repository.getRequestedAssetsForAssignment(trx, requestedAssetIds, targetFactoryId);

      if (assets.length !== requestedAssetIds.length) {
        throw new Error('One or more requested assets were not found in this factory');
      }

      for (const asset of assets) {
        const isAssignable =
          !asset.deleted_at &&
          !asset.assigned_user_id &&
          asset.is_personnel !== true &&
          asset.item_type === 'asset' &&
          asset.category_name !== 'Software License' &&
          !NON_ASSIGNABLE_ASSET_STATUSES.includes(asset.current_status) &&
          !asset.active_assignment_id;

        if (!isAssignable) {
          throw new Error(`Asset ${asset.asset_tag || asset.name} is not available for onboarding assignment`);
        }

        if (sysUser && asset.assigned_user_id && String(asset.assigned_user_id) !== String(sysUser.id)) {
          throw new Error(`Asset ${asset.asset_tag || asset.name} is already assigned to another user`);
        }

        const activeAssignment = await trx('asset_assignments')
          .where({ asset_id: asset.id, status: 'Active' })
          .whereNull('returned_at')
          .first();

        if (activeAssignment && String(activeAssignment.employee_id) !== String(employee.id)) {
          throw new Error(`Asset ${asset.asset_tag || asset.name} already has an active assignment`);
        }

        const [assigned] = await trx('assets').where({ id: asset.id }).update({
          assigned_user_id: sysUser?.id || null,
          department_id: deptId || asset.department_id,
          current_status: 'Active',
          updated_at: now,
        }).returning('*');
        assignedAssets.push(assigned);

        let assignment = activeAssignment;
        if (!assignment) {
          [assignment] = await trx('asset_assignments').insert({
            asset_id: assigned.id,
            employee_id: employee.id,
            user_id: sysUser?.id || null,
            assigned_at: now,
            status: 'Active',
            source: 'onboarding',
            onboarding_id: er.id,
            assigned_by: req.user.id,
            factory_id: targetFactoryId,
            notes: `Assigned from onboarding #${er.id}`,
            created_at: now,
            updated_at: now,
          }).returning('*');
          await writeAudit(trx, {
            req,
            action: 'ONBOARDING_ASSET_ASSIGNMENT_CREATED',
            entityType: 'asset_assignment',
            entityId: assignment.id,
            newValues: assignment,
            factoryId: targetFactoryId,
          });
        }

        await writeAudit(trx, {
          req,
          action: 'ONBOARDING_ASSET_ASSIGNED',
          entityType: 'asset',
          entityId: assigned.id,
          oldValues: asset,
          newValues: assigned,
          factoryId: targetFactoryId,
        });
      }
    }

    const provisionedLicenses = [];
    const softList = asArray(req.body.provisioned_software).map(s => String(s).trim()).filter(Boolean);
    if (softList.length > 0) {
      let swCat = await trx('asset_categories').where('name', 'ilike', 'Software License').first();
      if (!swCat) [swCat] = await trx('asset_categories').insert({ name: 'Software License', icon: 'description' }).returning('*');

      for (const softName of softList) {
        let license = await trx('assets')
          .where({ category_id: swCat.id, factory_id: targetFactoryId })
          .where('name', 'ilike', softName)
          .whereNull('deleted_at')
          .first();

        const assignment = {
          onboarding_id: er.id,
          employee_id: employee.id,
          user_id: sysUser?.id || null,
          roster_id: rosterRecord.id,
          email: cleanEmail,
          full_name: er.full_name,
          assigned_at: now.toISOString(),
        };

        if (!license) {
          const autoTag = `LIC-AUTO-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
          [license] = await trx('assets').insert({
            asset_tag: autoTag,
            name: softName,
            category_id: swCat.id,
            factory_id: targetFactoryId,
            total_seats: 1,
            quantity_assigned: 0,
            current_status: 'Active',
            item_type: 'asset',
            details: JSON.stringify({ provisioned_to: [assignment] }),
            notes: `Auto-created from onboarding #${er.id}`,
            created_at: now,
            updated_at: now,
          }).returning('*');
        } else {
          const details = parseDetails(license.details);
          const provisionedTo = Array.isArray(details.provisioned_to) ? details.provisioned_to : [];
          if (!provisionedTo.some(p => String(p.email || '').toLowerCase() === cleanEmail)) {
            provisionedTo.push(assignment);
          }
          [license] = await trx('assets').where({ id: license.id }).update({
            details: JSON.stringify({ ...details, provisioned_to: provisionedTo }),
            current_status: 'Active',
            updated_at: now,
          }).returning('*');
        }

        let licenseAssignment = await trx('license_assignments')
          .where({ license_id: license.id, employee_id: employee.id, status: 'Active' })
          .whereNull('revoked_at')
          .first();

        if (!licenseAssignment) {
          [licenseAssignment] = await trx('license_assignments').insert({
            license_id: license.id,
            employee_id: employee.id,
            user_id: sysUser?.id || null,
            software_name: softName,
            assigned_at: now,
            status: 'Active',
            source: 'onboarding',
            onboarding_id: er.id,
            assigned_by: req.user.id,
            factory_id: targetFactoryId,
            metadata: JSON.stringify({ email: cleanEmail, full_name: er.full_name }),
            created_at: now,
            updated_at: now,
          }).returning('*');

          await writeAudit(trx, {
            req,
            action: 'ONBOARDING_LICENSE_ASSIGNMENT_CREATED',
            entityType: 'license_assignment',
            entityId: licenseAssignment.id,
            newValues: licenseAssignment,
            factoryId: targetFactoryId,
          });
        }

        const [{ count }] = await trx('license_assignments')
          .where({ license_id: license.id, status: 'Active' })
          .whereNull('revoked_at')
          .count('id as count');

        [license] = await trx('assets').where({ id: license.id }).update({
          quantity_assigned: parseInt(count, 10),
          total_seats: Math.max(parseInt(license.total_seats || 0, 10), parseInt(count, 10)),
          updated_at: now,
        }).returning('*');

        provisionedLicenses.push(license);
        await writeAudit(trx, {
          req,
          action: 'ONBOARDING_LICENSE_PROVISIONED',
          entityType: 'asset',
          entityId: license.id,
          newValues: { license_id: license.id, software: softName, employee_id: employee.id, onboarding_id: er.id },
          factoryId: targetFactoryId,
        });
      }
    }

    const updatedRequest = await repository.updateRequestById(trx, er.id, {
      ...updates,
      employee_id: employee.id,
      manager_employee_id: managerEmployeeId,
      roster_id: rosterRecord.id,
      system_user_id: sysUser?.id || null,
      completed_at: now,
    });

    await writeAudit(trx, {
      req,
      action: 'ONBOARDING_COMPLETED',
      entityType: 'employee_request',
      newValues: {
        onboarding_id: er.id,
        employee_id: employee.id,
        email: cleanEmail,
        roster_id: rosterRecord.id,
        user_id: sysUser?.id || null,
        personnel_asset_id: personnelAsset.id,
        licenses: provisionedLicenses.map(l => l.id),
        assigned_assets: assignedAssets.map(a => a.id),
      },
      factoryId: targetFactoryId,
    });

    return { success: true, request: updatedRequest, employee, roster: rosterRecord, user: sysUser, personnelAsset, provisionedLicenses, assignedAssets };
  });
}

async function completeOffboarding(req, er, updates) {
  const offDate = new Date().toISOString().slice(0, 10);
  const targetEmail = er.offboard_email ? er.offboard_email.trim().toLowerCase() : null;
  const targetFactoryId = er.factory_id || req.factoryId;

  await db.transaction(async trx => {
    let rosterRecord = er.roster_id ? await trx('staff_roster').where({ id: er.roster_id, factory_id: targetFactoryId }).first() : null;
    if (!rosterRecord && targetEmail) {
      rosterRecord = await trx('staff_roster').where({ factory_id: targetFactoryId }).where(trx.raw('LOWER(email) = ?', [targetEmail])).whereNull('deleted_at').first();
    }

    let employee = null;
    if (rosterRecord?.employee_id) employee = await trx('employees').where({ id: rosterRecord.employee_id, factory_id: targetFactoryId }).whereNull('deleted_at').first();
    if (!employee && targetEmail) employee = await trx('employees').where({ factory_id: targetFactoryId }).where(trx.raw('LOWER(email) = ?', [targetEmail])).whereNull('deleted_at').first();

    let sysUser = null;
    if (rosterRecord?.user_id) sysUser = await trx('users').where({ id: rosterRecord.user_id, factory_id: targetFactoryId }).whereNull('deleted_at').first();
    if (!sysUser && targetEmail) sysUser = await trx('users').where({ factory_id: targetFactoryId }).where(trx.raw('LOWER(email) = ?', [targetEmail])).whereNull('deleted_at').first();

    if (sysUser) {
      const assignedAssetIds = await trx('assets')
        .where({ assigned_user_id: sysUser.id, factory_id: targetFactoryId })
        .whereNull('deleted_at')
        .whereNot('is_personnel', true)
        .pluck('id');

      if (assignedAssetIds.length > 0) {
        await trx('assets').where({ factory_id: targetFactoryId }).whereIn('id', assignedAssetIds).update({
          assigned_user_id: null,
          current_status: 'In Storage',
          notes: trx.raw(`COALESCE(notes,'') || ' [Reclaimed: ${offDate}]'`),
          updated_at: new Date(),
        });
      }

      await trx('users').where({ id: sysUser.id, factory_id: targetFactoryId }).update({
        deleted_at: new Date(),
        status: 'Inactive',
        updated_at: new Date(),
      });
    }

    if (employee) {
      const activeAssetIds = await trx('asset_assignments')
        .where({ employee_id: employee.id, status: 'Active', factory_id: targetFactoryId })
        .whereNull('returned_at')
        .pluck('asset_id');

      if (activeAssetIds.length > 0) {
        await trx('asset_assignments')
          .where({ employee_id: employee.id, status: 'Active', factory_id: targetFactoryId })
          .whereNull('returned_at')
          .update({ status: 'Returned', returned_at: new Date(), updated_at: new Date() });
        await trx('assets').where({ factory_id: targetFactoryId }).whereIn('id', activeAssetIds).update({
          assigned_user_id: null,
          current_status: 'In Storage',
          updated_at: new Date(),
        });
      }

      const activeLicenseIds = await trx('license_assignments')
        .where({ employee_id: employee.id, status: 'Active', factory_id: targetFactoryId })
        .whereNull('revoked_at')
        .pluck('license_id');

      if (activeLicenseIds.length > 0) {
        await trx('license_assignments')
          .where({ employee_id: employee.id, status: 'Active', factory_id: targetFactoryId })
          .whereNull('revoked_at')
          .update({ status: 'Revoked', revoked_at: new Date(), updated_at: new Date() });

        for (const licenseId of [...new Set(activeLicenseIds)]) {
          const [{ count }] = await trx('license_assignments')
            .where({ license_id: licenseId, status: 'Active', factory_id: targetFactoryId })
            .whereNull('revoked_at')
            .count('id as count');
          await trx('assets').where({ id: licenseId, factory_id: targetFactoryId }).update({ quantity_assigned: parseInt(count, 10), updated_at: new Date() });
        }
      }

      await trx('employees').where({ id: employee.id, factory_id: targetFactoryId }).update({
        deleted_at: new Date(),
        status: 'Terminated',
        end_date: offDate,
        updated_at: new Date(),
      });
    }

    if (rosterRecord?.personnel_asset_id) {
      await trx('assets').where({ id: rosterRecord.personnel_asset_id, factory_id: targetFactoryId }).whereNull('deleted_at').update({
        current_status: 'Terminated',
        notes: trx.raw(`COALESCE(notes,'') || ' [Offboarded: ${offDate}]'`),
        updated_at: new Date(),
      });
    }

    const rosterUpdate = {
      deleted_at: new Date(),
      status: 'Terminated',
      end_date: offDate,
      notes: er.offboard_reason ? `[Offboard] ${er.offboard_reason}` : '[Offboard]',
      updated_at: new Date(),
    };

    if (rosterRecord?.id) {
      await trx('staff_roster').where({ id: rosterRecord.id, factory_id: targetFactoryId }).update(rosterUpdate);
    } else if (targetEmail) {
      await trx('staff_roster').where({ factory_id: targetFactoryId }).where(trx.raw('LOWER(email) = ?', [targetEmail])).whereNull('deleted_at').update(rosterUpdate);
    }

    await repository.updateRequestById(trx, er.id, { ...updates, completed_at: new Date() });
    await writeAudit(trx, {
      req,
      action: 'OFFBOARDING_COMPLETED',
      entityType: 'employee_request',
      newValues: { offboarding_id: er.id, employee_id: employee?.id || null, email: targetEmail },
      factoryId: targetFactoryId,
    });
  });

  return { success: true };
}

async function update(req) {
  const { status, it_notes, assigned_to, email, provisioned_software } = req.body;
  const updates = { updated_at: new Date() };

  if (status !== undefined) updates.status = status;
  if (it_notes !== undefined) updates.it_notes = it_notes;
  if (assigned_to !== undefined) updates.assigned_to = assigned_to;
  if (email !== undefined) updates.email = email ? email.trim().toLowerCase() : null;
  if (provisioned_software !== undefined) updates.provisioned_software = JSON.stringify(provisioned_software || []);

  const er = await repository.findRequestById(req.params.id);
  if (!er) {
    const err = new Error('Not found');
    err.statusCode = 404;
    throw err;
  }

  if (status === 'Completed' && er.status === 'Completed') {
    return { success: true, alreadyCompleted: true, request: er };
  }

  if (status === 'Completed' && er.type === 'onboarding') {
    return completeOnboarding(req, er, updates);
  }

  if (status === 'Completed' && er.type === 'offboarding') {
    return completeOffboarding(req, er, updates);
  }

  const updated = await repository.updateRequestById(db, req.params.id, updates);
  return updated;
}

async function remove(req) {
  await repository.deleteRequestById(req.params.id);
  return { success: true };
}

module.exports = {
  lookup,
  getAssetsByEmail,
  getAssignableAssets,
  list,
  create,
  update,
  remove,
};
