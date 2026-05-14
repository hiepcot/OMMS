const router = require('express').Router();
const db = require('../config/database');
const { logAudit, parsePagination } = require('../utils/helpers');
const { authenticate } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');
const {
  findDeptApprover,
  getForwardStage,
  recordWorkflow,
} = require('../core/workflow');

router.use(authenticate);

// ── Helper: record a workflow event ──────────────────────────────────────────
// ── Helper: find approver for a dept ─────────────────────────────────────────
// ── Stage display labels ──────────────────────────────────────────────────────
const STAGE_LABELS = {
  pending_approval:   'Chờ phê duyệt phòng ban',
  approved:           'Đã phê duyệt',
  forwarded_it:       'Đang xử lý - IT',
  forwarded_maint:    'Đang xử lý - Bảo trì',
  forwarded_admin:    'Đang xử lý - Admin',
  forwarded_external: 'Đang xử lý - Bên ngoài',
  resolved:           'Đã hoàn thành',
  rejected:           'Đã từ chối',
};

async function updateRequestWithWorkflow(req, updateFields, workflowAction, workflowFields) {
  return db.transaction(async trx => {
    const current = await factoryScope(trx('requests'), req)
      .where({ id: req.params.id })
      .forUpdate()
      .first();
    if (!current) return null;

    const [updated] = await factoryScope(trx('requests'), req)
      .where({ id: req.params.id })
      .update(updateFields)
      .returning('*');

    await recordWorkflow(req.params.id, workflowAction, req.user, {
      ...workflowFields,
      fromStage: current.current_stage,
      conn: trx,
    });

    await logAudit({
      req,
      db: trx,
      action: workflowAction.toUpperCase(),
      entityType: 'request',
      entityId: req.params.id,
      oldValues: current,
      newValues: updated,
    });

    return updated;
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/requests
// ─────────────────────────────────────────────────────────────────────────────
router.get('/', async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const { status, type, priority, stage } = req.query;

    let query = factoryScope(db('requests'), req, 'requests')
      .select(
        'requests.*',
        'u1.name as requested_by_name',
        'u1.email as requested_by_email',
        'u2.name as assigned_to_name',
        'u3.name as approver_name',
        'assets.name as asset_name',
        'assets.asset_tag',
        'departments.name as department_name',
      )
      .leftJoin('users as u1',   'requests.requested_by',      'u1.id')
      .leftJoin('users as u2',   'requests.assigned_to',       'u2.id')
      .leftJoin('users as u3',   'requests.forwarded_to_user', 'u3.id')
      .leftJoin('assets',        'requests.asset_id',          'assets.id')
      .leftJoin('departments',   'requests.department_id',     'departments.id');

    // RBAC filtering
    if (req.user.role === 'User') {
      // Users see only their own requests
      query = query.where('requests.requested_by', req.user.id);
    } else if (req.user.role === 'SuperUser') {
      // SuperUser sees requests from their department pending approval
      const deptId = req.user.department_id;
      query = query.where(function () {
        this.where('requests.department_id', deptId)
            .orWhere('requests.forwarded_to_user', req.user.id)
            .orWhere('requests.requested_by', req.user.id);
      });
    }
    // Admin/SuperAdmin/IT roles see all

    if (status) query = query.where('requests.status', status);
    if (type)   query = query.where('requests.type', type);
    if (priority) query = query.where('requests.priority', priority);
    if (stage)  query = query.where('requests.current_stage', stage);

    const [{ count }] = await query.clone().clearSelect().count('requests.id as count');
    const requests = await query.orderBy('requests.created_at', 'desc').limit(limit).offset(offset);

    // Enrich with stage labels
    const enriched = requests.map(r => ({
      ...r,
      stage_label: STAGE_LABELS[r.current_stage] || r.current_stage,
    }));

    const grouped = {
      new:        enriched.filter(r => r.status === 'New'),
      inProgress: enriched.filter(r => r.status === 'In Progress'),
      resolved:   enriched.filter(r => r.status === 'Resolved'),
      rejected:   enriched.filter(r => r.status === 'Rejected'),
      // Workflow-grouped
      pendingApproval:  enriched.filter(r => r.current_stage === 'pending_approval'),
      myQueue:          enriched.filter(r =>
        r.current_stage?.startsWith('forwarded') && r.forwarded_to_user === req.user.id),
    };

    res.json({ data: enriched, grouped, pagination: { page, limit, total: parseInt(count) } });
  } catch (err) { next(err); }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/requests/:id
// ─────────────────────────────────────────────────────────────────────────────
router.get('/:id', async (req, res, next) => {
  try {
    const request = await factoryScope(db('requests'), req, 'requests')
      .select('requests.*',
        'u1.name as requested_by_name', 'u1.email as requested_by_email',
        'departments.name as department_name',
        'approver.name as approver_name', 'approver.email as approver_email',
      )
      .leftJoin('users as u1',     'requests.requested_by',  'u1.id')
      .leftJoin('departments',     'requests.department_id', 'departments.id')
      .leftJoin('users as approver', 'departments.superuser_id', 'approver.id')
      .where('requests.id', req.params.id)
      .first();

    if (!request) return res.status(404).json({ error: 'Not found' });

    // Fetch workflow timeline
    const workflow = await db('request_workflow')
      .where({ request_id: request.id })
      .orderBy('created_at', 'asc');

    res.json({ ...request, stage_label: STAGE_LABELS[request.current_stage], workflow });
  } catch (err) { next(err); }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/requests  — Create with auto-routing
// ─────────────────────────────────────────────────────────────────────────────
router.post('/', async (req, res, next) => {
  try {
    const { asset_id, type, priority, title, description, cc_emails } = req.body;

    // Determine department from logged-in user
    const deptId = req.user?.department_id || null;
    const reqType = type || 'New Equipment';

    // ITIL Best Practice: Repair and Replace bypass Dept Approval and go straight to IT
    const isDirectToIT = ['Repair', 'Replace'].includes(reqType);
    const initialStage = isDirectToIT ? 'forwarded_it' : 'pending_approval';
    const initialStatus = isDirectToIT ? 'In Progress' : 'New';

    const request = await db.transaction(async trx => {
      const [created] = await trx('requests').insert({
      requested_by:  req.user?.id,
      factory_id:    req.factoryId,
      asset_id,
      type:          reqType,
      priority:      priority || 'Medium',
      title,
      description,
      department_id: deptId,
      cc_emails:     cc_emails ? JSON.stringify(cc_emails) : null,
      current_stage: initialStage,
      status:        initialStatus,
      forwarded_to:  isDirectToIT ? 'IT' : null,
      }).returning('*');

    // Record "submitted" workflow event
    await recordWorkflow(created.id, 'submitted', req.user, {
      toStage: initialStage,
      conn: trx,
      note: `Yêu cầu được tạo bởi ${req.user.name}`,
    });

      if (isDirectToIT) {
        await recordWorkflow(created.id, 'forwarded', req.user, {
        fromStage: 'submitted',
        toStage: 'forwarded_it',
        forwardedTo: 'IT',
        conn: trx,
        note: 'Hệ thống tự động chuyển yêu cầu sửa chữa/thay thế đến phòng IT (Bypass Dept Approval)',
        });
      }

      await logAudit({
        req,
        db: trx,
        action: 'CREATE',
        entityType: 'request',
        entityId: created.id,
        newValues: created,
      });

      return created;
    });

    // Look up dept approver
    const approver = await findDeptApprover(deptId);

    res.status(201).json({
      ...request,
      stage_label: STAGE_LABELS[request.current_stage],
      routed_to: (!isDirectToIT && approver) ? { name: approver.name, email: approver.email } : null,
    });
  } catch (err) { next(err); }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/requests/:id/approve  — SuperUser/Admin approves
// ─────────────────────────────────────────────────────────────────────────────
router.post('/:id/approve', async (req, res, next) => {
  try {
    const { note } = req.body;
    const updated = await updateRequestWithWorkflow(req, {
      current_stage: 'approved',
      status:        'In Progress',
      assigned_to:   req.user.id,
    }, 'approved', {
      toStage:   'approved',
      note,
    });
    if (!updated) return res.status(404).json({ error: 'Not found' });

    res.json({ ...updated, stage_label: STAGE_LABELS['approved'] });
  } catch (err) { next(err); }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/requests/:id/reject  — Reject with reason
// ─────────────────────────────────────────────────────────────────────────────
router.post('/:id/reject', async (req, res, next) => {
  try {
    const { reason } = req.body;
    if (!reason) return res.status(400).json({ error: 'Rejection reason is required' });

    const updated = await updateRequestWithWorkflow(req, {
      current_stage:    'rejected',
      status:           'Rejected',
      rejection_reason: reason,
      resolved_at:      new Date(),
    }, 'rejected', {
      toStage:   'rejected',
      note:      reason,
    });
    if (!updated) return res.status(404).json({ error: 'Not found' });

    res.json({ ...updated, stage_label: STAGE_LABELS['rejected'] });
  } catch (err) { next(err); }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/requests/:id/forward  — Forward to team/person
// ─────────────────────────────────────────────────────────────────────────────
router.post('/:id/forward', async (req, res, next) => {
  try {
    const { to_team, to_user_id, note } = req.body;
    // to_team: 'IT' | 'Maintenance' | 'Admin' | 'External'
    if (!to_team) return res.status(400).json({ error: 'to_team is required' });

    const newStage = getForwardStage(to_team);

    const updated = await updateRequestWithWorkflow(req, {
      current_stage:      newStage,
      status:             'In Progress',
      forwarded_to:       to_team,
      forwarded_to_user:  to_user_id || null,
    }, 'forwarded', {
      toStage:     newStage,
      forwardedTo: to_team,
      note,
    });
    if (!updated) return res.status(404).json({ error: 'Not found' });

    res.json({ ...updated, stage_label: STAGE_LABELS[newStage] || `Forwarded to ${to_team}` });
  } catch (err) { next(err); }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/requests/:id/resolve  — Mark as resolved
// ─────────────────────────────────────────────────────────────────────────────
router.post('/:id/resolve', async (req, res, next) => {
  try {
    const { note } = req.body;
    const updated = await updateRequestWithWorkflow(req, {
      current_stage:   'resolved',
      status:          'Resolved',
      resolution_note: note,
      resolved_at:     new Date(),
    }, 'resolved', {
      toStage:   'resolved',
      note,
    });
    if (!updated) return res.status(404).json({ error: 'Not found' });

    res.json({ ...updated, stage_label: STAGE_LABELS['resolved'] });
  } catch (err) { next(err); }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/requests/:id/comment  — Add a comment/note
// ─────────────────────────────────────────────────────────────────────────────
router.post('/:id/comment', async (req, res, next) => {
  try {
    const { note } = req.body;
    if (!note) return res.status(400).json({ error: 'Note is required' });
    const req_ = await factoryScope(db('requests'), req, 'requests')
      .where({ id: req.params.id })
      .first();
    if (!req_) return res.status(404).json({ error: 'Not found' });

    await db.transaction(async trx => {
      await recordWorkflow(req.params.id, 'commented', req.user, {
        fromStage: req_.current_stage,
        toStage:   req_.current_stage,
        note,
        conn: trx,
      });

      await logAudit({
        req,
        db: trx,
        action: 'COMMENT',
        entityType: 'request',
        entityId: req.params.id,
        newValues: { note },
      });
    });

    res.json({ success: true });
  } catch (err) { next(err); }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/requests/:id/workflow  — Fetch workflow timeline
// ─────────────────────────────────────────────────────────────────────────────
router.get('/:id/workflow', async (req, res, next) => {
  try {
    const request = await factoryScope(db('requests'), req, 'requests')
      .where({ id: req.params.id })
      .first('id');
    if (!request) return res.status(404).json({ error: 'Not found' });

    const workflow = await db('request_workflow')
      .where({ request_id: req.params.id })
      .orderBy('created_at', 'asc');

    const labeled = workflow.map(w => ({
      ...w,
      stage_label: STAGE_LABELS[w.to_stage] || w.to_stage,
    }));

    res.json(labeled);
  } catch (err) { next(err); }
});

// ─────────────────────────────────────────────────────────────────────────────
// PUT /api/requests/:id  — Legacy update (kept for compatibility)
// ─────────────────────────────────────────────────────────────────────────────
router.put('/:id', async (req, res, next) => {
  try {
    const updates = {};
    ['status', 'assigned_to', 'priority', 'description'].forEach(f => {
      if (req.body[f] !== undefined) updates[f] = req.body[f];
    });
    if (req.body.status === 'Resolved') updates.resolved_at = new Date();

    const old = await factoryScope(db('requests'), req)
      .where({ id: req.params.id })
      .first();
    if (!old) return res.status(404).json({ error: 'Not found' });

    const [request] = await factoryScope(db('requests'), req)
      .where({ id: req.params.id }).update(updates).returning('*');
    await logAudit({
      req,
      action: 'UPDATE',
      entityType: 'request',
      entityId: req.params.id,
      oldValues: old,
      newValues: request,
    });
    res.json(request);
  } catch (err) { next(err); }
});

module.exports = router;
