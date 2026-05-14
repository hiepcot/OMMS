const db = require('../config/database');

async function ensureSoftwareCategory(conn) {
  let swCat = await conn('asset_categories').where('name', 'ilike', 'Software License').first();
  if (!swCat) {
    [swCat] = await conn('asset_categories').insert({ name: 'Software License', icon: 'description' }).returning('*');
  }
  return swCat;
}

async function ensureEmployeeForUser(trx, user, now) {
  if (!user?.email || !user?.factory_id) return null;

  let employee = null;
  if (user.employee_id) {
    employee = await trx('employees')
      .where({ id: user.employee_id })
      .whereNull('deleted_at')
      .first();
  }

  if (!employee) {
    employee = await trx('employees')
      .where(trx.raw('LOWER(email) = ?', [String(user.email).trim().toLowerCase()]))
      .where({ factory_id: user.factory_id })
      .whereNull('deleted_at')
      .first();
  }

  if (!employee) {
    [employee] = await trx('employees').insert({
      full_name: user.name || user.email,
      email: String(user.email).trim().toLowerCase(),
      department_id: user.department_id || null,
      factory_id: user.factory_id,
      status: 'Active',
      source: 'user_asset_assignment',
      user_id: user.id,
      created_at: now,
      updated_at: now,
    }).returning('*');
  }

  if (!user.employee_id || String(user.employee_id) !== String(employee.id)) {
    await trx('users').where({ id: user.id }).update({ employee_id: employee.id, updated_at: now });
  }

  return employee;
}

async function ensureEmployeeForStaff(trx, staff, now) {
  const cleanEmail = staff.email ? String(staff.email).trim().toLowerCase() : null;
  if (!cleanEmail || !staff.factory_id) return null;

  let employee = staff.employee_id
    ? await trx('employees').where({ id: staff.employee_id }).whereNull('deleted_at').first()
    : null;

  if (!employee) {
    employee = await trx('employees')
      .where(trx.raw('LOWER(email) = ?', [cleanEmail]))
      .where({ factory_id: staff.factory_id })
      .whereNull('deleted_at')
      .first();
  }

  const employeeData = {
    full_name: staff.full_name,
    email: cleanEmail,
    position: staff.position || null,
    department_name: staff.department_name || null,
    factory_id: staff.factory_id,
    start_date: staff.start_date || null,
    end_date: staff.end_date || null,
    status: staff.status || 'Active',
    source: staff.source || 'staff_roster',
    onboarding_id: staff.onboarding_id || null,
    user_id: staff.user_id || null,
    updated_at: now,
  };

  if (!employee) {
    [employee] = await trx('employees').insert({ ...employeeData, created_by: staff.created_by || null, created_at: now }).returning('*');
  } else {
    [employee] = await trx('employees').where({ id: employee.id }).update(employeeData).returning('*');
  }

  if (!staff.employee_id || String(staff.employee_id) !== String(employee.id)) {
    await trx('staff_roster').where({ id: staff.id }).update({ employee_id: employee.id, updated_at: now });
  }

  return employee;
}

async function syncAllData(req) {
  const factoryId = req.factoryId;

  await db.transaction(async trx => {
    const now = new Date();
    const swCat = await ensureSoftwareCategory(trx);
    let staffQuery = trx('staff_roster')
      .whereNotNull('email')
      .whereNull('deleted_at');

    if (!req.isAllFactories && factoryId) {
      staffQuery = staffQuery.where('factory_id', factoryId);
    }

    const staffRows = await staffQuery;
    for (const staff of staffRows) {
      await ensureEmployeeForStaff(trx, staff, now);
    }

    let onboardingQuery = trx('employee_requests')
      .where({ type: 'onboarding', status: 'Completed' })
      .whereNotNull('full_name')
      .whereNotNull('email');

    if (!req.isAllFactories && factoryId) {
      onboardingQuery = onboardingQuery.where('factory_id', factoryId);
    }

    const onboardings = await onboardingQuery;

    for (const er of onboardings) {
      const cleanEmail = String(er.email || '').trim().toLowerCase();
      const targetFactoryId = er.factory_id || factoryId;
      if (!cleanEmail || !targetFactoryId) continue;

      let employee = await trx('employees')
        .where(trx.raw('LOWER(email) = ?', [cleanEmail]))
        .where({ factory_id: targetFactoryId })
        .whereNull('deleted_at')
        .first();

      if (!employee) {
        [employee] = await trx('employees').insert({
          full_name: er.full_name,
          email: cleanEmail,
          position: er.position,
          department_name: er.department_name,
          factory_id: targetFactoryId,
          start_date: er.start_date || null,
          status: 'Active',
          source: 'onboarding',
          onboarding_id: er.id,
          created_at: now,
          updated_at: now,
        }).returning('*');
      }

      let roster = await trx('staff_roster')
        .where(trx.raw('LOWER(email) = ?', [cleanEmail]))
        .where({ factory_id: targetFactoryId })
        .whereNull('deleted_at')
        .first();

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
        updated_at: now,
      };

      if (!roster) {
        [roster] = await trx('staff_roster').insert({
          ...rosterData,
          created_at: now,
        }).returning('*');
      } else if (!roster.employee_id) {
        await trx('staff_roster').where({ id: roster.id }).update(rosterData);
      }

      if (!er.employee_id || !er.roster_id) {
        await trx('employee_requests').where({ id: er.id }).update({
          employee_id: employee.id,
          roster_id: roster.id,
          updated_at: now,
        });
      }

      let provisionedSoftware = [];
      if (Array.isArray(er.provisioned_software)) {
        provisionedSoftware = er.provisioned_software;
      } else if (er.provisioned_software) {
        try { provisionedSoftware = JSON.parse(er.provisioned_software); } catch { provisionedSoftware = []; }
      }

      for (const softwareName of provisionedSoftware.map(s => String(s).trim()).filter(Boolean)) {
        let license = await trx('assets')
          .where({ name: softwareName, category_id: swCat.id, factory_id: targetFactoryId })
          .whereNull('deleted_at')
          .first();

        if (!license) {
          [license] = await trx('assets').insert({
            asset_tag: `LIC-AUTO-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
            name: softwareName,
            category_id: swCat.id,
            factory_id: targetFactoryId,
            total_seats: 1,
            quantity_assigned: 0,
            current_status: 'Active',
            item_type: 'asset',
            created_at: now,
            updated_at: now,
          }).returning('*');
        }

        const assignment = await trx('license_assignments')
          .where({ license_id: license.id, employee_id: employee.id, status: 'Active' })
          .whereNull('revoked_at')
          .first();

        if (!assignment) {
          await trx('license_assignments').insert({
            license_id: license.id,
            employee_id: employee.id,
            user_id: employee.user_id || null,
            software_name: softwareName,
            assigned_at: now,
            status: 'Active',
            source: 'sync',
            onboarding_id: er.id,
            factory_id: targetFactoryId,
            metadata: JSON.stringify({ repair: true, email: employee.email }),
            created_at: now,
            updated_at: now,
          });
        }
      }
    }

    let assignedAssetsQuery = trx('assets')
      .join('users', 'assets.assigned_user_id', 'users.id')
      .leftJoin('asset_assignments as active_assignments', function joinActiveAssignments() {
        this.on('active_assignments.asset_id', '=', 'assets.id')
          .andOn('active_assignments.status', '=', trx.raw('?', ['Active']))
          .andOnNull('active_assignments.returned_at');
      })
      .whereNotNull('assets.assigned_user_id')
      .whereNull('assets.deleted_at')
      .whereNull('active_assignments.id')
      .whereNot('assets.is_personnel', true)
      .select(
        'assets.id as asset_id',
        'assets.factory_id as asset_factory_id',
        'users.id as user_id',
        'users.name as user_name',
        'users.email as user_email',
        'users.employee_id',
        'users.department_id',
        'users.factory_id as user_factory_id',
      );

    if (!req.isAllFactories && factoryId) {
      assignedAssetsQuery = assignedAssetsQuery.where('assets.factory_id', factoryId);
    }

    const assignedAssets = await assignedAssetsQuery;
    for (const row of assignedAssets) {
      if (!row.user_email || String(row.asset_factory_id) !== String(row.user_factory_id)) continue;
      const employee = await ensureEmployeeForUser(trx, {
        id: row.user_id,
        name: row.user_name,
        email: row.user_email,
        employee_id: row.employee_id,
        department_id: row.department_id,
        factory_id: row.user_factory_id,
      }, now);
      if (!employee) continue;

      await trx('asset_assignments').insert({
        asset_id: row.asset_id,
        employee_id: employee.id,
        user_id: row.user_id,
        assigned_at: now,
        status: 'Active',
        source: 'sync',
        factory_id: row.asset_factory_id,
        notes: 'Backfilled from current asset assignee',
        created_at: now,
        updated_at: now,
      });
    }

    let licenseIdQuery = trx('license_assignments')
      .where({ status: 'Active' })
      .whereNull('revoked_at')
      .distinct('license_id');

    if (!req.isAllFactories && factoryId) {
      licenseIdQuery = licenseIdQuery.where('factory_id', factoryId);
    }

    const licenseIds = await licenseIdQuery.pluck('license_id');

    for (const licenseId of licenseIds) {
      const [{ count }] = await trx('license_assignments')
        .where({ license_id: licenseId, status: 'Active' })
        .whereNull('revoked_at')
        .count('id as count');

      await trx('assets').where({ id: licenseId }).update({
        quantity_assigned: parseInt(count, 10),
        total_seats: trx.raw('GREATEST(COALESCE(total_seats, 0), ?)', [parseInt(count, 10)]),
        updated_at: now,
      });
    }
  });
}

module.exports = { syncAllData };
