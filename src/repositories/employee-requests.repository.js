const db = require('../config/database');
const { factoryScope } = require('../middleware/factory');

const NON_ASSIGNABLE_ASSET_STATUSES = ['Decommissioned', 'Wait Scrap', 'Scrapped', 'Disposed', 'Lost'];

async function findByEmail(trx, table, email, factoryId) {
  return trx(table)
    .where(trx.raw('LOWER(email) = ?', [email]))
    .where({ factory_id: factoryId })
    .whereNull('deleted_at')
    .first();
}

function applyAssignableAssetPredicates(query, tableName = 'assets') {
  return query
    .whereNull(`${tableName}.deleted_at`)
    .whereNull(`${tableName}.assigned_user_id`)
    .whereNot(`${tableName}.is_personnel`, true)
    .where(`${tableName}.item_type`, 'asset')
    .whereNotIn(`${tableName}.current_status`, NON_ASSIGNABLE_ASSET_STATUSES)
    .whereNot('asset_categories.name', 'Software License');
}

function assignableAssetsQuery(conn, req) {
  let query = factoryScope(conn('assets'), req, 'assets')
    .leftJoin('asset_categories', 'assets.category_id', 'asset_categories.id')
    .leftJoin('asset_assignments as active_assignments', function joinActiveAssignments() {
      this.on('active_assignments.asset_id', '=', 'assets.id')
        .andOn('active_assignments.status', '=', conn.raw('?', ['Active']))
        .andOnNull('active_assignments.returned_at');
    })
    .whereNull('active_assignments.id')
    .select(
      'assets.id',
      'assets.name',
      'assets.asset_tag',
      'assets.current_status',
      'assets.assigned_user_id',
      'assets.item_type',
      'assets.is_personnel',
      'asset_categories.name as category_name',
      conn.raw(`assets.details->>'serial_number' as serial_number`),
    );

  query = applyAssignableAssetPredicates(query);
  return query.orderBy('assets.name', 'asc').orderBy('assets.asset_tag', 'asc').limit(500);
}

function getRequestedAssetsForAssignment(conn, assetIds, factoryId) {
  return conn('assets')
    .leftJoin('asset_categories', 'assets.category_id', 'asset_categories.id')
    .leftJoin('asset_assignments as active_assignments', function joinActiveAssignments() {
      this.on('active_assignments.asset_id', '=', 'assets.id')
        .andOn('active_assignments.status', '=', conn.raw('?', ['Active']))
        .andOnNull('active_assignments.returned_at');
    })
    .whereIn('assets.id', assetIds)
    .where({ 'assets.factory_id': factoryId })
    .select(
      'assets.*',
      'asset_categories.name as category_name',
      'active_assignments.id as active_assignment_id',
      'active_assignments.employee_id as active_assignment_employee_id',
    );
}

function lookupStaff(req, pattern) {
  let query = db('staff_roster')
    .whereNull('staff_roster.deleted_at')
    .where(b => b.where('staff_roster.full_name', 'ilike', pattern).orWhere('staff_roster.email', 'ilike', pattern))
    .select(
      'staff_roster.id as roster_id',
      'staff_roster.employee_id',
      'staff_roster.full_name',
      'staff_roster.email',
      'staff_roster.department_name',
      'staff_roster.position',
      'staff_roster.status',
      'staff_roster.user_id',
      'staff_roster.personnel_asset_id',
    )
    .limit(10);

  if (req.factoryId) query = query.where('staff_roster.factory_id', req.factoryId);
  return query;
}

function lookupUsers(req, pattern, excludedEmails = []) {
  let query = db('users')
    .leftJoin('departments', 'users.department_id', 'departments.id')
    .whereNull('users.deleted_at')
    .where(b => b.where('users.name', 'ilike', pattern).orWhere('users.email', 'ilike', pattern))
    .select(
      'users.id as user_id',
      'users.employee_id',
      'users.name as full_name',
      'users.email',
      'departments.name as department_name',
      'users.role as position',
    )
    .limit(5);

  if (req.factoryId) query = query.where('users.factory_id', req.factoryId);
  if (excludedEmails.length > 0) query = query.whereNotIn('users.email', excludedEmails);
  return query;
}

function getRosterByEmail(req, email) {
  let query = db('staff_roster')
    .where(db.raw('LOWER(email) = ?', [email]))
    .whereNull('deleted_at')
    .first('id', 'employee_id', 'user_id', 'personnel_asset_id', 'full_name');

  if (req.factoryId) query = query.where('factory_id', req.factoryId);
  return query;
}

function getUserById(id) {
  return db('users')
    .where({ id })
    .whereNull('deleted_at')
    .first('id', 'name', 'email');
}

function getUserByEmail(req, email) {
  let query = db('users')
    .where(db.raw('LOWER(email) = ?', [email]))
    .whereNull('deleted_at')
    .first('id', 'name', 'email');

  if (req.factoryId) query = query.where('factory_id', req.factoryId);
  return query;
}

function getActiveAssetAssignmentsByEmployee(employeeId) {
  return db('asset_assignments as aa')
    .join('assets', 'aa.asset_id', 'assets.id')
    .leftJoin('asset_categories', 'assets.category_id', 'asset_categories.id')
    .where('aa.employee_id', employeeId)
    .where('aa.status', 'Active')
    .whereNull('aa.returned_at')
    .whereNull('assets.deleted_at')
    .select(
      'assets.id',
      'assets.name',
      'assets.asset_tag',
      'assets.current_status',
      db.raw(`assets.details->>'serial_number' as serial_number`),
      'asset_categories.name as category_name',
    );
}

function getAssetsAssignedToUser(req, userId) {
  let query = db('assets')
    .leftJoin('asset_categories', 'assets.category_id', 'asset_categories.id')
    .where('assets.assigned_user_id', userId)
    .whereNull('assets.deleted_at')
    .whereNot('assets.is_personnel', true)
    .select(
      'assets.id',
      'assets.name',
      'assets.asset_tag',
      'assets.current_status',
      db.raw(`assets.details->>'serial_number' as serial_number`),
      'asset_categories.name as category_name',
    );

  if (req.factoryId) query = query.where('assets.factory_id', req.factoryId);
  return query;
}

function getPersonnelAssetById(id) {
  return db('assets')
    .where({ id })
    .whereNull('deleted_at')
    .first('id', 'name', 'current_status');
}

function findPersonnelAssetByEmail(req, email) {
  let query = db('assets')
    .where({ is_personnel: true })
    .whereNull('deleted_at')
    .where(db.raw('LOWER(employee_email) = ?', [email]))
    .first('id', 'name', 'current_status');

  if (req.factoryId) query = query.where('factory_id', req.factoryId);
  return query;
}

function listRequests(req, isHR) {
  let query = factoryScope(db('employee_requests'), req, 'employee_requests')
    .select(
      'employee_requests.*',
      'u1.name as requester_name',
      'u2.name as assigned_to_name',
      'manager.full_name as manager_employee_name',
      'manager.email as manager_employee_email',
    )
    .leftJoin('users as u1', 'employee_requests.requested_by', 'u1.id')
    .leftJoin('users as u2', 'employee_requests.assigned_to', 'u2.id')
    .leftJoin('employees as manager', 'employee_requests.manager_employee_id', 'manager.id')
    .orderBy('employee_requests.created_at', 'desc');

  if (!isHR) query = query.where('employee_requests.requested_by', req.user.id);
  return query;
}

async function insertEmployeeRequest(data) {
  const [row] = await db('employee_requests').insert(data).returning('*');
  return row;
}

function findRequestById(id) {
  return db('employee_requests').where({ id }).first();
}

async function updateRequestById(conn, id, updates) {
  const [row] = await conn('employee_requests').where({ id }).update(updates).returning('*');
  return row;
}

function deleteRequestById(id) {
  return db('employee_requests').where({ id }).del();
}

module.exports = {
  db,
  NON_ASSIGNABLE_ASSET_STATUSES,
  findByEmail,
  applyAssignableAssetPredicates,
  assignableAssetsQuery,
  getRequestedAssetsForAssignment,
  lookupStaff,
  lookupUsers,
  getRosterByEmail,
  getUserById,
  getUserByEmail,
  getActiveAssetAssignmentsByEmployee,
  getAssetsAssignedToUser,
  getPersonnelAssetById,
  findPersonnelAssetByEmail,
  listRequests,
  insertEmployeeRequest,
  findRequestById,
  updateRequestById,
  deleteRequestById,
};
