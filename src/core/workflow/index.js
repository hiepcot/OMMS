const db = require('../../config/database');

const REQUEST_STAGES = Object.freeze({
  PENDING_APPROVAL: 'pending_approval',
  APPROVED: 'approved',
  FORWARDED_IT: 'forwarded_it',
  FORWARDED_MAINTENANCE: 'forwarded_maint',
  FORWARDED_ADMIN: 'forwarded_admin',
  FORWARDED_EXTERNAL: 'forwarded_external',
  RESOLVED: 'resolved',
  REJECTED: 'rejected',
});

const REQUEST_STAGE_LABELS = Object.freeze({
  [REQUEST_STAGES.PENDING_APPROVAL]: 'Cho phe duyet phong ban',
  [REQUEST_STAGES.APPROVED]: 'Da phe duyet',
  [REQUEST_STAGES.FORWARDED_IT]: 'Dang xu ly - IT',
  [REQUEST_STAGES.FORWARDED_MAINTENANCE]: 'Dang xu ly - Bao tri',
  [REQUEST_STAGES.FORWARDED_ADMIN]: 'Dang xu ly - Admin',
  [REQUEST_STAGES.FORWARDED_EXTERNAL]: 'Dang xu ly - Ben ngoai',
  [REQUEST_STAGES.RESOLVED]: 'Da hoan thanh',
  [REQUEST_STAGES.REJECTED]: 'Da tu choi',
});

const FORWARD_STAGE_BY_TEAM = Object.freeze({
  IT: REQUEST_STAGES.FORWARDED_IT,
  Maintenance: REQUEST_STAGES.FORWARDED_MAINTENANCE,
  Admin: REQUEST_STAGES.FORWARDED_ADMIN,
  External: REQUEST_STAGES.FORWARDED_EXTERNAL,
});

function getStageLabel(stage) {
  return REQUEST_STAGE_LABELS[stage] || stage;
}

function getForwardStage(team) {
  return FORWARD_STAGE_BY_TEAM[team] || `forwarded_${String(team || '').toLowerCase()}`;
}

async function recordWorkflow(requestId, action, actor, { fromStage, toStage, forwardedTo, note, conn = db } = {}) {
  await conn('request_workflow').insert({
    request_id: requestId,
    action,
    actor_id: actor?.id || null,
    actor_name: actor?.name || null,
    actor_role: actor?.role || null,
    from_stage: fromStage || null,
    to_stage: toStage || null,
    forwarded_to: forwardedTo || null,
    note: note || null,
  });
}

async function findDeptApprover(departmentId, conn = db) {
  if (!departmentId) return null;

  const dept = await conn('departments')
    .select('departments.*', 'users.id as su_id', 'users.name as su_name', 'users.email as su_email')
    .leftJoin('users', 'departments.superuser_id', 'users.id')
    .where('departments.id', departmentId)
    .first();

  return dept?.su_id ? { id: dept.su_id, name: dept.su_name, email: dept.su_email } : null;
}

module.exports = {
  FORWARD_STAGE_BY_TEAM,
  REQUEST_STAGE_LABELS,
  REQUEST_STAGES,
  findDeptApprover,
  getForwardStage,
  getStageLabel,
  recordWorkflow,
};
