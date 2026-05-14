const router = require('express').Router();
const db     = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');
const { logAudit } = require('../utils/helpers');

router.use(authenticate);

// ─── Dashboard Stats ─────────────────────────────────────────────────────────
router.get('/stats', async (req, res, next) => {
  try {
    const [woStats] = await factoryScope(db('work_orders'), req, 'work_orders')
      .select(
        db.raw("COUNT(*) as total"),
        db.raw("COUNT(*) FILTER (WHERE status='Pending') as pending"),
        db.raw("COUNT(*) FILTER (WHERE status='In Progress') as in_progress"),
        db.raw("COUNT(*) FILTER (WHERE status='Completed') as completed"),
        db.raw("COUNT(*) FILTER (WHERE priority='Critical' AND status NOT IN ('Completed','Cancelled')) as critical"),
        db.raw("COALESCE(SUM(cost),0) as total_cost")
      );
    const [schedStats] = await factoryScope(db('maintenance_schedules'), req, 'maintenance_schedules')
      .where({ is_active: true })
      .select(
        db.raw("COUNT(*) as total"),
        db.raw("COUNT(*) FILTER (WHERE next_run_date <= CURRENT_DATE) as overdue")
      );
    
    // Incidents stats (safe if table doesn't exist yet)
    let incidentStats = { total: 0, open: 0 };
    try {
      const [is] = await factoryScope(db('incidents'), req, 'incidents')
        .select(
          db.raw("COUNT(*) as total"),
          db.raw("COUNT(*) FILTER (WHERE status='Open') as open")
        );
      incidentStats = is;
    } catch(e) { /* table may not exist */ }

    res.json({ workOrders: woStats, schedules: schedStats, incidents: incidentStats });
  } catch (err) { next(err); }
});

// ─── Work Orders ─────────────────────────────────────────────────────────────

router.get('/work-orders', async (req, res, next) => {
  try {
    const { status, asset_id, priority, type, search } = req.query;
    let q = factoryScope(db('work_orders'), req, 'work_orders')
      .select('work_orders.*', 
              'assets.name as asset_name', 'assets.asset_tag as asset_tag',
              'users.name as assigned_to_name',
              'creator.name as created_by_name')
      .leftJoin('assets', 'work_orders.asset_id', 'assets.id')
      .leftJoin('users', 'work_orders.assigned_to', 'users.id')
      .leftJoin('users as creator', 'work_orders.created_by', 'creator.id')
      .orderBy('work_orders.created_at', 'desc');
    
    if (status)   q = q.where('work_orders.status', status);
    if (priority) q = q.where('work_orders.priority', priority);
    if (type)     q = q.where('work_orders.type', type);
    if (asset_id) q = q.where('work_orders.asset_id', asset_id);
    if (search)   q = q.where(function() {
      this.whereRaw('work_orders.title ILIKE ?', [`%${search}%`])
          .orWhereRaw('assets.name ILIKE ?', [`%${search}%`])
          .orWhereRaw('assets.asset_tag ILIKE ?', [`%${search}%`]);
    });
    
    res.json(await q);
  } catch (err) { next(err); }
});

router.post('/work-orders', authorize('SuperAdmin','Admin','SuperUser'), async (req, res, next) => {
  try {
    const { asset_id, title, description, type, priority, assigned_to, scheduled_date, schedule_id } = req.body;
    if (!title || !asset_id) return res.status(400).json({ error: 'Title and Asset ID are required' });

    const [wo] = await db('work_orders').insert({
      asset_id, title, description,
      type: type || 'Repair',
      priority: priority || 'Medium',
      status: 'Pending',
      assigned_to: assigned_to || null,
      scheduled_date: scheduled_date || null,
      schedule_id: schedule_id || null,
      factory_id: req.factoryId,
      created_by: req.user.id
    }).returning('*');

    await logAudit({ req, action: 'CREATE', entityType: 'work_order', entityId: wo.id, newValues: wo });
    res.status(201).json(wo);
  } catch (err) { next(err); }
});

router.put('/work-orders/:id', authorize('SuperAdmin','Admin','SuperUser'), async (req, res, next) => {
  try {
    const { status, priority, assigned_to, scheduled_date, cost, parts_used, resolution, title, description, type } = req.body;
    const updates = { updated_at: new Date() };

    if (title !== undefined)          updates.title = title;
    if (description !== undefined)    updates.description = description;
    if (type !== undefined)           updates.type = type;
    if (status !== undefined) {
      updates.status = status;
      if (status === 'Completed' || status === 'Cancelled') {
        updates.completed_date = new Date();
      }
    }
    if (priority !== undefined)       updates.priority = priority;
    if (assigned_to !== undefined)    updates.assigned_to = assigned_to;
    if (scheduled_date !== undefined) updates.scheduled_date = scheduled_date;
    if (cost !== undefined)           updates.cost = cost;
    if (parts_used !== undefined)     updates.parts_used = parts_used;
    if (resolution !== undefined)     updates.resolution = resolution;

    const wo = await db.transaction(async trx => {
      const existing = await trx('work_orders')
        .where({ id: req.params.id, factory_id: req.factoryId })
        .first();
      if (!existing) return null;

      const [updated] = await trx('work_orders')
        .where({ id: req.params.id, factory_id: req.factoryId })
        .update(updates).returning('*');

      if (updated && status === 'Completed') {
        await trx('assets')
          .where({ id: updated.asset_id, factory_id: req.factoryId })
          .update({ current_status: 'Active', updated_at: new Date() });
      }

      await logAudit({ req, db: trx, action: 'UPDATE', entityType: 'work_order', entityId: req.params.id, oldValues: existing, newValues: updated });
      return updated;
    });

    if (!wo) return res.status(404).json({ error: 'Work order not found' });
    res.json(wo);
  } catch (err) { next(err); }
});

router.delete('/work-orders/:id', authorize('SuperAdmin','Admin'), async (req, res, next) => {
  try {
    const existing = await db('work_orders').where({ id: req.params.id, factory_id: req.factoryId }).first();
    if (!existing) return res.status(404).json({ error: 'Work order not found' });
    await db('work_orders').where({ id: req.params.id, factory_id: req.factoryId }).del();
    await logAudit({ req, action: 'DELETE', entityType: 'work_order', entityId: req.params.id, oldValues: existing });
    res.json({ success: true });
  } catch (err) { next(err); }
});

// ─── WO Comments ─────────────────────────────────────────────────────────────
router.get('/work-orders/:id/comments', async (req, res, next) => {
  try {
    const workOrder = await factoryScope(db('work_orders'), req, 'work_orders')
      .where({ id: req.params.id })
      .first('id');
    if (!workOrder) return res.status(404).json({ error: 'Work order not found' });

    const comments = await db('wo_comments')
      .where('work_order_id', req.params.id)
      .select('wo_comments.*', 'users.name as user_name')
      .leftJoin('users', 'wo_comments.user_id', 'users.id')
      .orderBy('wo_comments.created_at', 'asc');
    res.json(comments);
  } catch(err) { next(err); }
});

router.post('/work-orders/:id/comments', async (req, res, next) => {
  try {
    const { comment } = req.body;
    if (!comment) return res.status(400).json({ error: 'Comment required' });
    const workOrder = await factoryScope(db('work_orders'), req, 'work_orders')
      .where({ id: req.params.id })
      .first('id');
    if (!workOrder) return res.status(404).json({ error: 'Work order not found' });

    const [c] = await db('wo_comments').insert({
      work_order_id: req.params.id,
      user_id: req.user.id,
      comment
    }).returning('*');
    await logAudit({ req, action: 'CREATE', entityType: 'work_order_comment', entityId: c.id, newValues: c });
    res.status(201).json(c);
  } catch(err) { next(err); }
});

// ─── Maintenance Schedules ───────────────────────────────────────────────────

router.get('/schedules', async (req, res, next) => {
  try {
    const q = factoryScope(db('maintenance_schedules'), req, 'maintenance_schedules')
      .select('maintenance_schedules.*', 'assets.name as asset_name', 'assets.tag as asset_tag')
      .leftJoin('assets', 'maintenance_schedules.asset_id', 'assets.id')
      .where('maintenance_schedules.is_active', true)
      .orderBy('maintenance_schedules.next_run_date', 'asc');
    
    res.json(await q);
  } catch (err) { next(err); }
});

router.post('/schedules', authorize('SuperAdmin','Admin','SuperUser'), async (req, res, next) => {
  try {
    const { asset_id, title, description, frequency_days, next_run_date } = req.body;
    if (!title || !asset_id) return res.status(400).json({ error: 'Title and Asset ID are required' });

    const [sched] = await db('maintenance_schedules').insert({
      asset_id, title, description,
      frequency_days: frequency_days || 30,
      next_run_date: next_run_date || new Date(),
      factory_id: req.factoryId,
      created_by: req.user.id
    }).returning('*');

    await logAudit({ req, action: 'CREATE', entityType: 'maintenance_schedule', entityId: sched.id, newValues: sched });
    res.status(201).json(sched);
  } catch (err) { next(err); }
});

router.put('/schedules/:id', authorize('SuperAdmin','Admin','SuperUser'), async (req, res, next) => {
  try {
    const { title, description, frequency_days, next_run_date } = req.body;
    const updates = { updated_at: new Date() };
    if (title !== undefined)          updates.title = title;
    if (description !== undefined)    updates.description = description;
    if (frequency_days !== undefined)  updates.frequency_days = frequency_days;
    if (next_run_date !== undefined)   updates.next_run_date = next_run_date;

    const existing = await db('maintenance_schedules')
      .where({ id: req.params.id, factory_id: req.factoryId })
      .first();
    if (!existing) return res.status(404).json({ error: 'Schedule not found' });

    const [s] = await db('maintenance_schedules')
      .where({ id: req.params.id, factory_id: req.factoryId })
      .update(updates).returning('*');
    await logAudit({ req, action: 'UPDATE', entityType: 'maintenance_schedule', entityId: req.params.id, oldValues: existing, newValues: s });
    res.json(s);
  } catch (err) { next(err); }
});

router.delete('/schedules/:id', authorize('SuperAdmin','Admin'), async (req, res, next) => {
  try {
    const existing = await db('maintenance_schedules').where({ id: req.params.id, factory_id: req.factoryId }).first();
    if (!existing) return res.status(404).json({ error: 'Schedule not found' });
    await db('maintenance_schedules').where({ id: req.params.id, factory_id: req.factoryId }).update({ is_active: false });
    await logAudit({ req, action: 'DELETE', entityType: 'maintenance_schedule', entityId: req.params.id, oldValues: existing, newValues: { is_active: false } });
    res.json({ success: true });
  } catch (err) { next(err); }
});

// ─── Incidents ───────────────────────────────────────────────────────────────
router.get('/incidents', async (req, res, next) => {
  try {
    const { status, severity } = req.query;
    let q = factoryScope(db('incidents'), req, 'incidents')
      .select('incidents.*',
              'assets.name as asset_name', 'assets.tag as asset_tag',
              'reporter.name as reported_by_name',
              'assignee.name as assigned_to_name')
      .leftJoin('assets', 'incidents.asset_id', 'assets.id')
      .leftJoin('users as reporter', 'incidents.reported_by', 'reporter.id')
      .leftJoin('users as assignee', 'incidents.assigned_to', 'assignee.id')
      .orderBy('incidents.created_at', 'desc');
    if (status) q = q.where('incidents.status', status);
    if (severity) q = q.where('incidents.severity', severity);
    res.json(await q);
  } catch(err) { next(err); }
});

router.post('/incidents', async (req, res, next) => {
  try {
    const { title, description, severity, asset_id, assigned_to } = req.body;
    if (!title) return res.status(400).json({ error: 'Title required' });
    const [inc] = await db('incidents').insert({
      title, description,
      severity: severity || 'Medium',
      status: 'Open',
      asset_id: asset_id || null,
      assigned_to: assigned_to || null,
      reported_by: req.user.id,
      factory_id: req.factoryId
    }).returning('*');
    await logAudit({ req, action: 'CREATE', entityType: 'incident', entityId: inc.id, newValues: inc });
    res.status(201).json(inc);
  } catch(err) { next(err); }
});

router.put('/incidents/:id', authorize('SuperAdmin','Admin','SuperUser'), async (req, res, next) => {
  try {
    const { status, severity, assigned_to, resolution, root_cause, downtime_minutes } = req.body;
    const updates = { updated_at: new Date() };
    if (status !== undefined) {
      updates.status = status;
      if (status === 'Resolved' || status === 'Closed') updates.resolved_at = new Date();
    }
    if (severity !== undefined)         updates.severity = severity;
    if (assigned_to !== undefined)      updates.assigned_to = assigned_to;
    if (resolution !== undefined)       updates.resolution = resolution;
    if (root_cause !== undefined)       updates.root_cause = root_cause;
    if (downtime_minutes !== undefined) updates.downtime_minutes = downtime_minutes;

    const existing = await db('incidents')
      .where({ id: req.params.id, factory_id: req.factoryId })
      .first();
    if (!existing) return res.status(404).json({ error: 'Incident not found' });

    const [inc] = await db('incidents')
      .where({ id: req.params.id, factory_id: req.factoryId })
      .update(updates).returning('*');
    await logAudit({ req, action: 'UPDATE', entityType: 'incident', entityId: req.params.id, oldValues: existing, newValues: inc });
    res.json(inc);
  } catch(err) { next(err); }
});

router.delete('/incidents/:id', authorize('SuperAdmin','Admin'), async (req, res, next) => {
  try {
    const existing = await db('incidents').where({ id: req.params.id, factory_id: req.factoryId }).first();
    if (!existing) return res.status(404).json({ error: 'Incident not found' });
    await db('incidents').where({ id: req.params.id, factory_id: req.factoryId }).del();
    await logAudit({ req, action: 'DELETE', entityType: 'incident', entityId: req.params.id, oldValues: existing });
    res.json({ success: true });
  } catch(err) { next(err); }
});

// ─── Checklists ───────────────────────────────────────────────────────────────
router.get('/checklists', async (req, res, next) => {
  try {
    const rows = await factoryScope(db('maintenance_checklists'), req, 'maintenance_checklists')
      .select(
        'maintenance_checklists.*',
        db.raw('(SELECT COUNT(*) FROM checklist_items WHERE checklist_id = maintenance_checklists.id)::int AS item_count')
      )
      .orderBy('maintenance_checklists.created_at', 'desc');
    res.json(rows);
  } catch(err) { next(err); }
});

router.post('/checklists', authorize('SuperAdmin','Admin','SuperUser'), async (req, res, next) => {
  try {
    const { title, description, category } = req.body;
    if (!title) return res.status(400).json({ error: 'Title required' });
    const [cl] = await db('maintenance_checklists').insert({
      title, description, category: category || 'General',
      factory_id: req.factoryId, created_by: req.user.id
    }).returning('*');
    await logAudit({ req, action: 'CREATE', entityType: 'maintenance_checklist', entityId: cl.id, newValues: cl });
    res.status(201).json(cl);
  } catch(err) { next(err); }
});

router.put('/checklists/:id', authorize('SuperAdmin','Admin','SuperUser'), async (req, res, next) => {
  try {
    const { title, description, category } = req.body;
    const existing = await db('maintenance_checklists')
      .where({ id: req.params.id, factory_id: req.factoryId })
      .first();
    if (!existing) return res.status(404).json({ error: 'Checklist not found' });

    const [cl] = await db('maintenance_checklists')
      .where({ id: req.params.id, factory_id: req.factoryId })
      .update({ title, description, category }).returning('*');
    await logAudit({ req, action: 'UPDATE', entityType: 'maintenance_checklist', entityId: req.params.id, oldValues: existing, newValues: cl });
    res.json(cl);
  } catch(err) { next(err); }
});

router.delete('/checklists/:id', authorize('SuperAdmin','Admin'), async (req, res, next) => {
  try {
    const existing = await db.transaction(async trx => {
      const checklist = await trx('maintenance_checklists')
        .where({ id: req.params.id, factory_id: req.factoryId })
        .first();
      if (!checklist) return null;

      await trx('checklist_items').where('checklist_id', checklist.id).del();
      await trx('maintenance_checklists').where({ id: checklist.id }).del();
      await logAudit({ req, db: trx, action: 'DELETE', entityType: 'maintenance_checklist', entityId: checklist.id, oldValues: checklist });
      return checklist;
    });
    if (!existing) return res.status(404).json({ error: 'Checklist not found' });
    res.json({ success: true });
  } catch(err) { next(err); }
});

// ─── Checklist Items ──────────────────────────────────────────────────────────
router.get('/checklists/:id/items', async (req, res, next) => {
  try {
    const checklist = await factoryScope(db('maintenance_checklists'), req, 'maintenance_checklists')
      .where({ id: req.params.id })
      .first('id');
    if (!checklist) return res.status(404).json({ error: 'Checklist not found' });

    const items = await db('checklist_items')
      .where('checklist_id', req.params.id)
      .orderBy('sort_order', 'asc');
    res.json(items);
  } catch(err) { next(err); }
});

router.post('/checklists/:id/items', authorize('SuperAdmin','Admin','SuperUser'), async (req, res, next) => {
  try {
    const { label } = req.body;
    if (!label) return res.status(400).json({ error: 'Label required' });
    const checklist = await factoryScope(db('maintenance_checklists'), req, 'maintenance_checklists')
      .where({ id: req.params.id })
      .first('id');
    if (!checklist) return res.status(404).json({ error: 'Checklist not found' });

    const count = await db('checklist_items').where('checklist_id', req.params.id).count('id as c').first();
    const [item] = await db('checklist_items').insert({
      checklist_id: req.params.id, label, sort_order: Number(count.c)
    }).returning('*');
    await logAudit({ req, action: 'CREATE', entityType: 'checklist_item', entityId: item.id, newValues: item });
    res.status(201).json(item);
  } catch(err) { next(err); }
});

router.delete('/checklists/:id/items/:itemId', authorize('SuperAdmin','Admin','SuperUser'), async (req, res, next) => {
  try {
    const checklist = await factoryScope(db('maintenance_checklists'), req, 'maintenance_checklists')
      .where({ id: req.params.id })
      .first('id');
    if (!checklist) return res.status(404).json({ error: 'Checklist not found' });

    const existing = await db('checklist_items').where({ id: req.params.itemId, checklist_id: req.params.id }).first();
    if (!existing) return res.status(404).json({ error: 'Checklist item not found' });
    await db('checklist_items').where({ id: req.params.itemId, checklist_id: req.params.id }).del();
    await logAudit({ req, action: 'DELETE', entityType: 'checklist_item', entityId: req.params.itemId, oldValues: existing });
    res.json({ success: true });
  } catch(err) { next(err); }
});

module.exports = router;
