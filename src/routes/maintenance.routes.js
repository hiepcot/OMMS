const router = require('express').Router();
const db     = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');
const { logAudit } = require('../utils/helpers');
const { mutateStockInTransaction } = require('../services/stock.service');

router.use(authenticate);

function toNumber(value, fallback = 0) {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function summarizeChecklistResults(results = []) {
  return results.reduce((summary, row) => {
    if (row.result === 'pass') summary.passed_count += 1;
    if (row.result === 'fail') summary.failed_count += 1;
    if (row.value !== undefined && row.value !== null && row.value !== '') summary.measured_count += 1;
    return summary;
  }, { passed_count: 0, failed_count: 0, measured_count: 0 });
}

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

router.get('/reports/summary', async (req, res, next) => {
  try {
    const { date_from, date_to } = req.query;
    const applyDate = query => {
      if (date_from) query.where('work_orders.created_at', '>=', date_from);
      if (date_to) query.where('work_orders.created_at', '<=', date_to);
      return query;
    };

    const base = applyDate(factoryScope(db('work_orders'), req, 'work_orders'));
    const byAsset = await base.clone()
      .leftJoin('assets', 'work_orders.asset_id', 'assets.id')
      .select('work_orders.asset_id', 'assets.name as asset_name', 'assets.asset_tag')
      .count('work_orders.id as work_order_count')
      .sum('work_orders.downtime_minutes as downtime_minutes')
      .sum('work_orders.cost as total_cost')
      .groupBy('work_orders.asset_id', 'assets.name', 'assets.asset_tag')
      .orderBy('work_order_count', 'desc')
      .limit(50);

    const byDepartment = await base.clone()
      .leftJoin('departments', 'work_orders.department_id', 'departments.id')
      .select(db.raw("COALESCE(departments.name, 'Unassigned') as department"))
      .count('work_orders.id as work_order_count')
      .sum('work_orders.downtime_minutes as downtime_minutes')
      .sum('work_orders.cost as total_cost')
      .groupBy('department')
      .orderBy('work_order_count', 'desc');

    const byFactory = await base.clone()
      .leftJoin('factories', 'work_orders.factory_id', 'factories.id')
      .select('work_orders.factory_id', 'factories.name as factory_name')
      .count('work_orders.id as work_order_count')
      .sum('work_orders.downtime_minutes as downtime_minutes')
      .sum('work_orders.cost as total_cost')
      .groupBy('work_orders.factory_id', 'factories.name')
      .orderBy('work_order_count', 'desc');

    const byLine = await base.clone()
      .select(db.raw("COALESCE(work_orders.line_name, 'Unassigned') as line_name"))
      .count('work_orders.id as work_order_count')
      .sum('work_orders.downtime_minutes as downtime_minutes')
      .sum('work_orders.cost as total_cost')
      .groupBy('line_name')
      .orderBy('work_order_count', 'desc');

    const parts = await factoryScope(db('maintenance_part_consumptions as mpc'), req, 'mpc')
      .leftJoin('assets', 'mpc.stock_item_id', 'assets.id')
      .select('mpc.stock_item_id', 'assets.name as item_name', 'assets.asset_tag')
      .sum('mpc.quantity as quantity')
      .sum('mpc.total_cost as total_cost')
      .groupBy('mpc.stock_item_id', 'assets.name', 'assets.asset_tag')
      .orderBy('quantity', 'desc')
      .limit(50);

    const incidents = await factoryScope(db('incidents'), req, 'incidents')
      .leftJoin('assets', 'incidents.asset_id', 'assets.id')
      .leftJoin('departments', 'incidents.department_id', 'departments.id')
      .select(
        'incidents.id',
        'incidents.title',
        'incidents.status',
        'incidents.severity',
        'incidents.downtime_minutes',
        'assets.name as asset_name',
        'assets.asset_tag',
        'departments.name as department_name',
        'incidents.line_name',
        'incidents.root_cause',
        'incidents.action_taken',
      )
      .orderBy('incidents.created_at', 'desc')
      .limit(100);

    res.json({ byAsset, byDepartment, byFactory, byLine, parts, incidents });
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
    const {
      asset_id,
      title,
      description,
      type,
      priority,
      assigned_to,
      scheduled_date,
      schedule_id,
      incident_id,
      line_name,
      department_id,
    } = req.body;
    if (!title || !asset_id) return res.status(400).json({ error: 'Title and Asset ID are required' });

    const wo = await db.transaction(async trx => {
      const [created] = await trx('work_orders').insert({
        asset_id, title, description,
        type: type || 'Repair',
        priority: priority || 'Medium',
        status: 'Pending',
        assigned_to: assigned_to || null,
        scheduled_date: scheduled_date || null,
        schedule_id: schedule_id || null,
        incident_id: incident_id || null,
        line_name: line_name || null,
        department_id: department_id || null,
        factory_id: req.factoryId,
        created_by: req.user.id
      }).returning('*');

      if (incident_id) {
        await trx('incidents')
          .where({ id: incident_id, factory_id: req.factoryId })
          .update({ work_order_id: created.id, updated_at: new Date() });
      }

      await logAudit({ req, db: trx, action: 'CREATE', entityType: 'work_order', entityId: created.id, newValues: created });
      return created;
    });
    res.status(201).json(wo);
  } catch (err) { next(err); }
});

router.put('/work-orders/:id', authorize('SuperAdmin','Admin','SuperUser'), async (req, res, next) => {
  try {
    const {
      status,
      priority,
      assigned_to,
      scheduled_date,
      cost,
      parts_used,
      resolution,
      title,
      description,
      type,
      downtime_minutes,
      root_cause,
      action_taken,
      line_name,
      department_id,
    } = req.body;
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
    if (downtime_minutes !== undefined) updates.downtime_minutes = downtime_minutes;
    if (root_cause !== undefined)     updates.root_cause = root_cause;
    if (action_taken !== undefined)   updates.action_taken = action_taken;
    if (line_name !== undefined)      updates.line_name = line_name || null;
    if (department_id !== undefined)  updates.department_id = department_id || null;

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

router.get('/work-orders/:id/parts', async (req, res, next) => {
  try {
    const workOrder = await factoryScope(db('work_orders'), req, 'work_orders')
      .where({ id: req.params.id })
      .first('id');
    if (!workOrder) return res.status(404).json({ error: 'Work order not found' });

    const rows = await db('maintenance_part_consumptions as mpc')
      .leftJoin('assets', 'mpc.stock_item_id', 'assets.id')
      .leftJoin('stock_transactions as st', 'mpc.stock_transaction_id', 'st.id')
      .leftJoin('locations as loc', 'mpc.from_location_id', 'loc.id')
      .where('mpc.work_order_id', req.params.id)
      .select(
        'mpc.*',
        'assets.name as item_name',
        'assets.asset_tag',
        'assets.unit',
        'st.reference_no',
        'loc.name as from_location_name',
      )
      .orderBy('mpc.consumed_at', 'desc');
    res.json(rows);
  } catch (err) { next(err); }
});

router.post('/work-orders/:id/parts', authorize('SuperAdmin','Admin','SuperUser'), async (req, res, next) => {
  try {
    const { stock_item_id, quantity, from_location_id, unit_cost, notes } = req.body;
    if (!stock_item_id || !quantity) return res.status(400).json({ error: 'stock_item_id and quantity are required' });

    const result = await db.transaction(async trx => {
      const workOrder = await trx('work_orders')
        .where({ id: req.params.id, factory_id: req.factoryId })
        .forUpdate()
        .first();
      if (!workOrder) return null;

      const stockResult = await mutateStockInTransaction(trx, req, {
        itemId: stock_item_id,
        type: 'OUT',
        quantity,
        fromLocationId: from_location_id || null,
        referenceNo: `WO-${workOrder.id}`,
        workOrderId: workOrder.id,
        maintenanceWorkOrderId: workOrder.id,
        reason: notes || `Consumed by maintenance work order WO-${workOrder.id}`,
      });

      const qty = toNumber(quantity);
      const eachCost = toNumber(unit_cost);
      const totalCost = qty * eachCost;
      const [consumption] = await trx('maintenance_part_consumptions').insert({
        work_order_id: workOrder.id,
        stock_item_id,
        stock_transaction_id: stockResult.transaction.id,
        quantity: qty,
        from_location_id: from_location_id || null,
        unit_cost: eachCost,
        total_cost: totalCost,
        notes: notes || null,
        factory_id: workOrder.factory_id,
        consumed_by: req.user.id,
      }).returning('*');

      if (totalCost > 0) {
        await trx('work_orders')
          .where({ id: workOrder.id })
          .update({
            cost: db.raw('COALESCE(cost, 0) + ?', [totalCost]),
            updated_at: new Date(),
          });
      }

      await logAudit({
        req,
        db: trx,
        action: 'ISSUE',
        entityType: 'maintenance_part_consumption',
        entityId: consumption.id,
        newValues: consumption,
      });

      return { consumption, stock: stockResult };
    });

    if (!result) return res.status(404).json({ error: 'Work order not found' });
    res.status(201).json(result);
  } catch (err) { next(err); }
});

router.get('/work-orders/:id/checklist-executions', async (req, res, next) => {
  try {
    const workOrder = await factoryScope(db('work_orders'), req, 'work_orders')
      .where({ id: req.params.id })
      .first('id');
    if (!workOrder) return res.status(404).json({ error: 'Work order not found' });

    const rows = await db('checklist_executions as ce')
      .leftJoin('maintenance_checklists as mc', 'ce.checklist_id', 'mc.id')
      .leftJoin('users', 'ce.executed_by', 'users.id')
      .where('ce.work_order_id', req.params.id)
      .select('ce.*', 'mc.title as checklist_title', 'users.name as executed_by_name')
      .orderBy('ce.executed_at', 'desc');
    res.json(rows);
  } catch (err) { next(err); }
});

router.post('/work-orders/:id/checklist-executions', async (req, res, next) => {
  try {
    const { checklist_id, results = [], notes, status } = req.body;
    if (!checklist_id) return res.status(400).json({ error: 'checklist_id is required' });
    if (!Array.isArray(results)) return res.status(400).json({ error: 'results must be an array' });

    const execution = await db.transaction(async trx => {
      const workOrder = await trx('work_orders')
        .where({ id: req.params.id, factory_id: req.factoryId })
        .first();
      if (!workOrder) return null;

      const checklist = await trx('maintenance_checklists')
        .where({ id: checklist_id, factory_id: req.factoryId })
        .first('id');
      if (!checklist) {
        const err = new Error('Checklist not found');
        err.status = 404;
        throw err;
      }

      const summary = summarizeChecklistResults(results);
      const finalStatus = status || (summary.failed_count > 0 ? 'Failed' : 'Completed');
      const [created] = await trx('checklist_executions').insert({
        checklist_id,
        work_order_id: workOrder.id,
        asset_id: workOrder.asset_id,
        executed_by: req.user.id,
        status: finalStatus,
        results: JSON.stringify(results),
        notes: notes || null,
        factory_id: workOrder.factory_id,
        completed_at: finalStatus === 'Completed' || finalStatus === 'Failed' ? new Date() : null,
        ...summary,
      }).returning('*');

      await logAudit({
        req,
        db: trx,
        action: 'CREATE',
        entityType: 'checklist_execution',
        entityId: created.id,
        newValues: created,
      });
      return created;
    });

    if (!execution) return res.status(404).json({ error: 'Work order not found' });
    res.status(201).json(execution);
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
      .select(
        'maintenance_schedules.*',
        'assets.name as asset_name',
        'assets.asset_tag as asset_tag',
        'maintenance_checklists.title as checklist_title',
        'departments.name as department_name',
      )
      .leftJoin('assets', 'maintenance_schedules.asset_id', 'assets.id')
      .leftJoin('maintenance_checklists', 'maintenance_schedules.checklist_id', 'maintenance_checklists.id')
      .leftJoin('departments', 'maintenance_schedules.department_id', 'departments.id')
      .where('maintenance_schedules.is_active', true)
      .orderBy('maintenance_schedules.next_run_date', 'asc');
    
    res.json(await q);
  } catch (err) { next(err); }
});

router.post('/schedules', authorize('SuperAdmin','Admin','SuperUser'), async (req, res, next) => {
  try {
    const { asset_id, title, description, frequency_days, next_run_date, checklist_id, type, line_name, department_id } = req.body;
    if (!title || !asset_id) return res.status(400).json({ error: 'Title and Asset ID are required' });

    const [sched] = await db('maintenance_schedules').insert({
      asset_id, title, description,
      frequency_days: frequency_days || 30,
      next_run_date: next_run_date || new Date(),
      checklist_id: checklist_id || null,
      type: type || 'Preventive',
      line_name: line_name || null,
      department_id: department_id || null,
      factory_id: req.factoryId,
      created_by: req.user.id
    }).returning('*');

    await logAudit({ req, action: 'CREATE', entityType: 'maintenance_schedule', entityId: sched.id, newValues: sched });
    res.status(201).json(sched);
  } catch (err) { next(err); }
});

router.put('/schedules/:id', authorize('SuperAdmin','Admin','SuperUser'), async (req, res, next) => {
  try {
    const { title, description, frequency_days, next_run_date, checklist_id, type, line_name, department_id } = req.body;
    const updates = { updated_at: new Date() };
    if (title !== undefined)          updates.title = title;
    if (description !== undefined)    updates.description = description;
    if (frequency_days !== undefined)  updates.frequency_days = frequency_days;
    if (next_run_date !== undefined)   updates.next_run_date = next_run_date;
    if (checklist_id !== undefined)    updates.checklist_id = checklist_id || null;
    if (type !== undefined)            updates.type = type;
    if (line_name !== undefined)       updates.line_name = line_name || null;
    if (department_id !== undefined)   updates.department_id = department_id || null;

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
              'assets.name as asset_name', 'assets.asset_tag as asset_tag',
              'departments.name as department_name',
              'reporter.name as reported_by_name',
              'assignee.name as assigned_to_name')
      .leftJoin('assets', 'incidents.asset_id', 'assets.id')
      .leftJoin('departments', 'incidents.department_id', 'departments.id')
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
    const { title, description, severity, asset_id, assigned_to, line_name, department_id, downtime_minutes } = req.body;
    if (!title) return res.status(400).json({ error: 'Title required' });
    const [inc] = await db('incidents').insert({
      title, description,
      severity: severity || 'Medium',
      status: 'Open',
      asset_id: asset_id || null,
      assigned_to: assigned_to || null,
      line_name: line_name || null,
      department_id: department_id || null,
      downtime_minutes: toNumber(downtime_minutes),
      reported_by: req.user.id,
      factory_id: req.factoryId
    }).returning('*');
    await logAudit({ req, action: 'CREATE', entityType: 'incident', entityId: inc.id, newValues: inc });
    res.status(201).json(inc);
  } catch(err) { next(err); }
});

router.put('/incidents/:id', authorize('SuperAdmin','Admin','SuperUser'), async (req, res, next) => {
  try {
    const { status, severity, assigned_to, resolution, root_cause, downtime_minutes, action_taken, line_name, department_id } = req.body;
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
    if (action_taken !== undefined)     updates.action_taken = action_taken;
    if (line_name !== undefined)        updates.line_name = line_name || null;
    if (department_id !== undefined)    updates.department_id = department_id || null;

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

router.post('/incidents/:id/work-order', authorize('SuperAdmin','Admin','SuperUser'), async (req, res, next) => {
  try {
    const result = await db.transaction(async trx => {
      const incident = await trx('incidents')
        .where({ id: req.params.id, factory_id: req.factoryId })
        .forUpdate()
        .first();
      if (!incident) return null;
      if (!incident.asset_id) {
        const err = new Error('Incident must be linked to an asset before creating a work order');
        err.status = 400;
        throw err;
      }
      if (incident.work_order_id) {
        return trx('work_orders')
          .where({ id: incident.work_order_id, factory_id: req.factoryId })
          .first();
      }

      const [workOrder] = await trx('work_orders').insert({
        asset_id: incident.asset_id,
        incident_id: incident.id,
        title: req.body.title || incident.title,
        description: req.body.description || incident.description,
        type: req.body.type || 'Repair',
        priority: req.body.priority || incident.severity || 'Medium',
        status: 'Pending',
        assigned_to: req.body.assigned_to || incident.assigned_to || null,
        scheduled_date: req.body.scheduled_date || null,
        line_name: incident.line_name || null,
        department_id: incident.department_id || null,
        downtime_minutes: incident.downtime_minutes || 0,
        root_cause: incident.root_cause || null,
        factory_id: incident.factory_id,
        created_by: req.user.id,
      }).returning('*');

      await trx('incidents')
        .where({ id: incident.id })
        .update({ work_order_id: workOrder.id, status: 'Investigating', updated_at: new Date() });
      await logAudit({ req, db: trx, action: 'CREATE', entityType: 'work_order', entityId: workOrder.id, newValues: workOrder });
      await logAudit({
        req,
        db: trx,
        action: 'UPDATE',
        entityType: 'incident',
        entityId: incident.id,
        oldValues: incident,
        newValues: { ...incident, work_order_id: workOrder.id, status: 'Investigating' },
      });
      return workOrder;
    });

    if (!result) return res.status(404).json({ error: 'Incident not found' });
    res.status(201).json(result);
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
    const { label, item_type, required, unit, min_value, max_value, expected_text } = req.body;
    if (!label) return res.status(400).json({ error: 'Label required' });
    const checklist = await factoryScope(db('maintenance_checklists'), req, 'maintenance_checklists')
      .where({ id: req.params.id })
      .first('id');
    if (!checklist) return res.status(404).json({ error: 'Checklist not found' });

    const count = await db('checklist_items').where('checklist_id', req.params.id).count('id as c').first();
    const [item] = await db('checklist_items').insert({
      checklist_id: req.params.id,
      label,
      sort_order: Number(count.c),
      item_type: item_type || 'pass_fail',
      required: required !== false,
      unit: unit || null,
      min_value: min_value === undefined || min_value === '' ? null : min_value,
      max_value: max_value === undefined || max_value === '' ? null : max_value,
      expected_text: expected_text || null,
    }).returning('*');
    await logAudit({ req, action: 'CREATE', entityType: 'checklist_item', entityId: item.id, newValues: item });
    res.status(201).json(item);
  } catch(err) { next(err); }
});

router.put('/checklists/:id/items/:itemId', authorize('SuperAdmin','Admin','SuperUser'), async (req, res, next) => {
  try {
    const checklist = await factoryScope(db('maintenance_checklists'), req, 'maintenance_checklists')
      .where({ id: req.params.id })
      .first('id');
    if (!checklist) return res.status(404).json({ error: 'Checklist not found' });

    const existing = await db('checklist_items').where({ id: req.params.itemId, checklist_id: req.params.id }).first();
    if (!existing) return res.status(404).json({ error: 'Checklist item not found' });

    const allowed = ['label', 'item_type', 'required', 'unit', 'min_value', 'max_value', 'expected_text', 'sort_order'];
    const updates = {};
    for (const field of allowed) {
      if (req.body[field] !== undefined) updates[field] = req.body[field] === '' ? null : req.body[field];
    }
    if (!Object.keys(updates).length) return res.json(existing);

    const [updated] = await db('checklist_items')
      .where({ id: req.params.itemId, checklist_id: req.params.id })
      .update(updates)
      .returning('*');
    await logAudit({ req, action: 'UPDATE', entityType: 'checklist_item', entityId: req.params.itemId, oldValues: existing, newValues: updated });
    res.json(updated);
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
