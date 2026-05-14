const router = require('express').Router();
const db = require('../config/database');
const { logAudit, parsePagination, generateAssetTag } = require('../utils/helpers');
const upload = require('../middleware/upload');
const { authenticate, authorize } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');

// Apply authentication to all asset routes
router.use(authenticate);

async function findOrCreateCatalogItem(conn, req, assetData) {
  if (assetData.item_id) return assetData.item_id;
  if (!req.factoryId) return null;

  const itemCode = (assetData.asset_tag || `ITEM-${assetData.name}`)
    .toString()
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-')
    .slice(0, 80);

  const existing = await conn('items')
    .where({ factory_id: req.factoryId, item_code: itemCode })
    .first('id');
  if (existing) return existing.id;

  const [item] = await conn('items')
    .insert({
      factory_id: req.factoryId,
      item_code: itemCode,
      name: assetData.name,
      item_type: assetData.item_type || 'asset',
      unit: assetData.unit || 'PCS',
      category_id: assetData.category_id || null,
      reorder_point: assetData.reorder_point || null,
      barcode: assetData.asset_tag || null,
      metadata: JSON.stringify({ source: 'asset_create' }),
      created_by: req.user?.id || null,
      updated_by: req.user?.id || null,
    })
    .returning('id');

  return item.id;
}

// GET /api/assets — List with filters, search, pagination
router.get('/', async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const { show_decommissioned } = req.query;
    const { search, category_id, status, department_id, sort_by, sort_dir, is_personnel } = req.query;

    let query = factoryScope(db('assets'), req, 'assets')
      .select(
        'assets.*',
        'asset_categories.name as category_name',
        'asset_categories.icon as category_icon',
        'users.name as assigned_user_name',
        db.raw(`COALESCE(departments.name, assets.details->>'hr_department') as department_name`),
        'locations.name as location_name'
      )
      .leftJoin('asset_categories', 'assets.category_id', 'asset_categories.id')
      .leftJoin('users', 'assets.assigned_user_id', 'users.id')
      .leftJoin('departments', 'assets.department_id', 'departments.id')
      .leftJoin('locations', 'assets.location_id', 'locations.id')
    // Show decommissioned (soft-deleted) assets if requested, otherwise hide them
    if (show_decommissioned === 'true') {
      query = query.whereNotNull('assets.deleted_at');
    } else {
      query = query.whereNull('assets.deleted_at');
    }

    // ─── RBAC: Filtering ───────────────
    if (req.user.role === 'User') {
      query = query.where('assets.assigned_user_id', req.user.id);
    }
    // SuperAdmin, Admin, SuperUser see everything in their factory — no additional filter needed

    // Filters
    if (search) {
      query = query.where((builder) => {
        builder
          .where('assets.name', 'ilike', `%${search}%`)
          .orWhere('assets.asset_tag', 'ilike', `%${search}%`)
          .orWhereRaw(`assets.details::text ILIKE ?`, [`%${search}%`]);
      });
    }
    if (category_id) query = query.where('assets.category_id', category_id);
    if (status) query = query.where('assets.current_status', status);
    if (department_id) query = query.where('assets.department_id', department_id);
    if (is_personnel !== undefined) query = query.where('assets.is_personnel', is_personnel === 'true');

    // Count total
    const countQuery = query.clone();
    const [{ count: totalCount }] = await countQuery.clearSelect().count('assets.id as count');

    // Sort & paginate — WHITELIST to prevent SQL injection
    const ALLOWED_SORTS = [
      'assets.name', 'assets.created_at', 'assets.purchase_cost',
      'assets.current_status', 'assets.asset_tag', 'assets.updated_at',
      'category_name', 'department_name', 'assigned_user_name',
    ];
    const sortColumn = ALLOWED_SORTS.includes(sort_by) ? sort_by : 'assets.created_at';
    const sortDirection = sort_dir === 'asc' ? 'asc' : 'desc';
    const assets = await query.orderBy(sortColumn, sortDirection).limit(limit).offset(offset);

    res.json({
      data: assets,
      pagination: {
        page,
        limit,
        total: parseInt(totalCount),
        totalPages: Math.ceil(parseInt(totalCount) / limit),
      },
    });
  } catch (err) { next(err); }
});

// GET /api/assets/:id — Get single asset
router.get('/:id', async (req, res, next) => {
  try {
    let query = factoryScope(db('assets'), req, 'assets')
      .select(
        'assets.*',
        'asset_categories.name as category_name',
        'asset_categories.icon as category_icon',
        'asset_categories.schema_template',
        'users.name as assigned_user_name',
        'users.email as assigned_user_email',
        db.raw(`COALESCE(departments.name, assets.details->>'hr_department') as department_name`),
        'locations.name as location_name'
      )
      .leftJoin('asset_categories', 'assets.category_id', 'asset_categories.id')
      .leftJoin('users', 'assets.assigned_user_id', 'users.id')
      .leftJoin('departments', 'assets.department_id', 'departments.id')
      .leftJoin('locations', 'assets.location_id', 'locations.id')
      .where('assets.id', req.params.id)
      .first();

    const asset = await query;

    if (!asset) return res.status(404).json({ error: 'Asset not found' });

    // Get audit history
    const history = await db('audit_logs')
      .select('audit_logs.*', 'users.name as user_name')
      .leftJoin('users', 'audit_logs.user_id', 'users.id')
      .where({ entity_type: 'asset', entity_id: req.params.id })
      .orderBy('created_at', 'desc')
      .limit(20);

    res.json({ ...asset, history });
  } catch (err) { next(err); }
});

// POST /api/assets — Create asset
router.post('/', authorize('SuperAdmin', 'Admin', 'SuperUser'), async (req, res, next) => {
  try {
    const {
      name, category_id, assigned_user_id, department_id, location_id,
      current_status, purchase_cost, start_using_date, warranty_expires,
      notes, details, asset_tag, useful_life_years, salvage_value, item_id,
      serial_number, model, purchase_date, lifecycle_status, depreciation_method,
    } = req.body;

    // Auto-generate asset tag if not provided
    let tag = asset_tag;
    if (!tag) {
      const category = await db('asset_categories').where('id', category_id).first();
      const prefix = (category?.name || 'AST').substring(0, 2).toUpperCase();
      const [{ count }] = await factoryScope(db('assets'), req).where('category_id', category_id).count('id as count');
      tag = generateAssetTag(prefix, parseInt(count) + 1);
    }

    const newAsset = await db.transaction(async (trx) => {
      const assetData = {
        item_id: item_id || null,
        asset_tag: tag,
        name,
        category_id,
        item_type: req.body.item_type || 'asset',
        unit: req.body.unit || 'PCS',
        reorder_point: req.body.reorder_point || null,
      };
      const linkedItemId = await findOrCreateCatalogItem(trx, req, assetData);

      const [created] = await trx('assets')
        .insert({
          factory_id: req.factoryId,
          item_id: linkedItemId,
          asset_tag: tag, name, category_id,
          assigned_user_id: assigned_user_id || null,
          department_id: department_id || null,
          location_id: location_id || null,
          current_status: current_status || 'Active',
          purchase_cost: purchase_cost || 0,
          start_using_date: start_using_date || null,
          purchase_date: purchase_date || start_using_date || null,
          warranty_expires: warranty_expires || null,
          notes: notes || null,
          details: JSON.stringify(details || {}),
          serial_number: serial_number || details?.serial_number || details?.imei || null,
          model: model || details?.model || null,
          lifecycle_status: lifecycle_status || (assigned_user_id ? 'assigned' : 'available'),
          depreciation_method: depreciation_method || 'straight_line',
          useful_life_years: useful_life_years || 5,
          salvage_value: salvage_value || 0,
          item_type: req.body.item_type || 'asset',
          unit: req.body.unit || 'PCS',
          quantity_on_hand: req.body.quantity_on_hand || 0,
          min_stock: req.body.min_stock || null,
          max_stock: req.body.max_stock || null,
          reorder_point: req.body.reorder_point || null,
        })
        .returning('*');

      await logAudit({
        userId: req.user?.id,
        action: 'CREATE',
        entityType: 'asset',
        entityId: created.id,
        newValues: created,
        db: trx,
      });

      return created;
    });

    res.status(201).json(newAsset);
  } catch (err) { next(err); }
});

// PUT /api/assets/:id — Update asset
router.put('/:id', authorize('SuperAdmin', 'Admin', 'SuperUser'), async (req, res, next) => {
  try {
    const existing = await factoryScope(db('assets'), req).where({ id: req.params.id }).whereNull('deleted_at').first();
    if (!existing) return res.status(404).json({ error: 'Asset not found' });

    const updates = {};
    const fields = [
      'name', 'category_id', 'assigned_user_id', 'department_id', 'location_id',
      'current_status', 'purchase_cost', 'start_using_date', 'warranty_expires',
      'notes', 'asset_tag', 'image_url', 'useful_life_years', 'salvage_value',
      'item_id', 'item_type', 'unit', 'quantity_on_hand', 'min_stock', 'max_stock', 'reorder_point',
      'serial_number', 'model', 'purchase_date', 'lifecycle_status', 'depreciation_method',
    ];

    // Date and UUID fields that must be null instead of empty string
    const dateFields = ['start_using_date', 'warranty_expires', 'purchase_date'];
    const uuidFields = ['assigned_user_id', 'department_id', 'location_id', 'category_id', 'item_id'];

    fields.forEach((f) => {
      if (req.body[f] !== undefined) {
        if (dateFields.includes(f) || uuidFields.includes(f)) {
          updates[f] = req.body[f] || null;
        } else {
          updates[f] = req.body[f];
        }
      }
    });

    if (req.body.details) {
      updates.details = JSON.stringify(req.body.details);
      if (updates.serial_number === undefined) updates.serial_number = req.body.details.serial_number || req.body.details.imei || existing.serial_number || null;
      if (updates.model === undefined) updates.model = req.body.details.model || existing.model || null;
    }

    const updated = await db.transaction(async (trx) => {
      const [row] = await factoryScope(trx('assets'), req)
        .where({ id: req.params.id })
        .update(updates)
        .returning('*');

      await logAudit({
        userId: req.user?.id,
        action: 'UPDATE',
        entityType: 'asset',
        entityId: req.params.id,
        oldValues: existing,
        newValues: row,
        db: trx,
      });

      return row;
    });

    res.json(updated);
  } catch (err) { next(err); }
});

// POST /api/assets/:id/offboard — PERSONNEL OFFBOARDING
router.post('/:id/offboard', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  const trx = await db.transaction();
  try {
    const personnelId = req.params.id;
    const personnel = await factoryScope(db('assets').transacting(trx), req)
      .where({ id: personnelId, is_personnel: true })
      .first();

    if (!personnel) {
      await trx.rollback();
      return res.status(404).json({ error: 'Personnel asset not found' });
    }
    if (personnel.current_status === 'Terminated') {
      await trx.rollback();
      return res.status(400).json({ error: 'This personnel is already terminated' });
    }

    const email = personnel.employee_email;

    // 1 & 3. Handle Login Account & Assigned Assets
    let recoveredCount = 0;
    if (email) {
      const sysUser = await factoryScope(db('users').transacting(trx), req).where({ email }).whereNull('deleted_at').first();
      if (sysUser) {
        // Prevent self-offboarding
        if (sysUser.id === req.user.id) {
          await trx.rollback();
          return res.status(400).json({ error: 'Cannot offboard yourself' });
        }

        // Recover assets assigned to this user
        const assignedAssets = await factoryScope(db('assets').transacting(trx), req)
          .where({ assigned_user_id: sysUser.id })
          .whereNull('deleted_at');

        if (assignedAssets.length > 0) {
          await factoryScope(db('assets').transacting(trx), req)
            .where({ assigned_user_id: sysUser.id })
            .update({ assigned_user_id: null, current_status: 'In Storage' });

          const auditLogs = assignedAssets.map(a => ({
            user_id: req.user.id,
            action: 'CHECKIN',
            entity_type: 'asset',
            entity_id: a.id,
            old_values: JSON.stringify({ assigned_user_id: sysUser.id, current_status: a.current_status }),
            new_values: JSON.stringify({ assigned_user_id: null, current_status: 'In Storage' }),
            factory_id: req.factoryId
          }));
          await db('audit_logs').transacting(trx).insert(auditLogs);
          recoveredCount = assignedAssets.length;
        }

        // Deactivate system user
        await factoryScope(db('users').transacting(trx), req)
          .where({ id: sysUser.id })
          .update({ deleted_at: new Date(), status: 'Inactive' });
      }
    }

    // 2. Decrement Microsoft 365 License
    const o365Pool = await db('assets').transacting(trx)
      .join('asset_categories', 'assets.category_id', 'asset_categories.id')
      .where('assets.name', 'ilike', '%Microsoft 365%')
      .andWhere('assets.factory_id', req.factoryId)
      .whereNull('assets.deleted_at')
      .first('assets.id', 'assets.quantity_assigned');

    if (o365Pool && o365Pool.quantity_assigned > 0) {
      await factoryScope(db('assets').transacting(trx), req)
        .where({ id: o365Pool.id })
        .update({ quantity_assigned: db.raw('quantity_assigned - 1') });
    }

    // 4. Terminate Personnel Asset
    const [updatedPersonnel] = await factoryScope(db('assets').transacting(trx), req)
      .where({ id: personnelId })
      .update({
        current_status: 'Terminated',
        employee_end_date: new Date().toISOString().split('T')[0],
        notes: db.raw(`COALESCE(notes,'') || '\n[Offboarded via System on ${new Date().toISOString().split('T')[0]}]'`)
      })
      .returning('*');

    await trx.commit();
    res.json({ message: 'Personnel offboarded successfully', assets_recovered: recoveredCount, personnel: updatedPersonnel });
  } catch (err) {
    await trx.rollback();
    next(err);
  }
});

// DELETE /api/assets/:id — 2-STEP DECOMMISSION FLOW
// Step 1: Any status → Wait Scrap (staging)
// Step 2: Wait Scrap → Decommissioned (soft-delete with deleted_at)
router.delete('/:id', authorize('SuperAdmin', 'Admin', 'SuperUser'), async (req, res, next) => {
  try {
    const existing = await factoryScope(db('assets'), req).where({ id: req.params.id }).first();
    if (!existing) return res.status(404).json({ error: 'Asset not found' });

    // Block deletion of already-decommissioned assets
    if (existing.deleted_at || existing.current_status === 'Decommissioned') {
      return res.status(403).json({
        error: 'Decommissioned assets cannot be deleted. They will be auto-purged after 10 years.',
      });
    }

    // ── STEP 2: Wait Scrap → Decommissioned (full soft-delete) ───────────────
    if (existing.current_status === 'Wait Scrap') {
      await db.transaction(async (trx) => {
        await factoryScope(trx('assets'), req)
          .where({ id: req.params.id })
          .update({
            deleted_at: new Date(),
            current_status: 'Decommissioned',
            lifecycle_status: 'disposed',
            assigned_user_id: null,
          });

        await logAudit({
          userId: req.user?.id,
          action: 'DECOMMISSION',
          entityType: 'asset',
          entityId: req.params.id,
          oldValues: { name: existing.name, current_status: 'Wait Scrap' },
          newValues: { current_status: 'Decommissioned', decommissioned_at: new Date().toISOString() },
          db: trx,
        });
      });

      return res.json({
        message: 'Asset decommissioned permanently',
        step: 'decommissioned',
        id: req.params.id,
        name: existing.name,
        asset_tag: existing.asset_tag,
      });
    }

    // ── STEP 1: Any other status → Wait Scrap ────────────────────────────────
    await db.transaction(async (trx) => {
      await factoryScope(trx('assets'), req)
        .where({ id: req.params.id })
        .update({
          current_status: 'Wait Scrap',
          lifecycle_status: 'retired',
          assigned_user_id: null,
        });

      await logAudit({
        userId: req.user?.id,
        action: 'UPDATE',
        entityType: 'asset',
        entityId: req.params.id,
        oldValues: { name: existing.name, current_status: existing.current_status },
        newValues: { current_status: 'Wait Scrap' },
        db: trx,
      });
    });

    res.json({
      message: 'Asset moved to Wait Scrap. Confirm again to permanently decommission.',
      step: 'wait_scrap',
      id: req.params.id,
      name: existing.name,
      asset_tag: existing.asset_tag,
    });
  } catch (err) { next(err); }
});

// POST /api/assets/:id/image — Upload asset image
router.post('/:id/image', authorize('SuperAdmin', 'Admin', 'SuperUser'), upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No image uploaded' });

    const imageUrl = `/uploads/${req.file.filename}`;
    const old = await factoryScope(db('assets'), req).where({ id: req.params.id }).first();
    if (!old) return res.status(404).json({ error: 'Asset not found' });

    await db.transaction(async (trx) => {
      await factoryScope(trx('assets'), req).where({ id: req.params.id }).update({ image_url: imageUrl });
      await logAudit({
        userId: req.user?.id,
        action: 'UPDATE',
        entityType: 'asset',
        entityId: req.params.id,
        oldValues: { image_url: old.image_url },
        newValues: { image_url: imageUrl },
        db: trx,
      });
    });

    res.json({ image_url: imageUrl });
  } catch (err) { next(err); }
});

// GET /api/assets/:id/history — Audit trail for an asset
router.get('/:id/history', async (req, res, next) => {
  try {
    const logs = await db('audit_logs')
      .select('audit_logs.*', 'users.name as user_name')
      .leftJoin('users', 'audit_logs.user_id', 'users.id')
      .where({ entity_type: 'asset', entity_id: req.params.id })
      .orderBy('audit_logs.created_at', 'desc')
      .limit(50);

    const assignments = await factoryScope(
      db('asset_assignments as aa').join('assets as a', 'aa.asset_id', 'a.id'),
      req,
      'a',
    )
      .leftJoin('employees as e', 'aa.employee_id', 'e.id')
      .leftJoin('users as u', 'aa.user_id', 'u.id')
      .where('aa.asset_id', req.params.id)
      .select(
        'aa.id',
        'aa.status',
        'aa.assigned_at',
        'aa.returned_at',
        'aa.notes',
        'e.full_name as employee_name',
        'u.name as user_name',
      )
      .orderBy('aa.assigned_at', 'desc')
      .limit(50);

    // Parse JSON strings
    const parsedLogs = logs.map(log => ({
      ...log,
      old_values: typeof log.old_values === 'string' ? JSON.parse(log.old_values) : (log.old_values || {}),
      new_values: typeof log.new_values === 'string' ? JSON.parse(log.new_values) : (log.new_values || {}),
    }));

    const assignmentEvents = assignments.flatMap((assignment) => {
      const assignee = assignment.employee_name || assignment.user_name || 'Unknown assignee';
      const events = [{
        id: `${assignment.id}:assigned`,
        action: 'ASSIGN',
        entity_type: 'asset_assignment',
        entity_id: assignment.id,
        user_name: assignee,
        created_at: assignment.assigned_at,
        old_values: {},
        new_values: {
          assignee,
          status: assignment.status,
          notes: assignment.notes || '',
        },
      }];

      if (assignment.returned_at) {
        events.push({
          id: `${assignment.id}:returned`,
          action: 'UNASSIGN',
          entity_type: 'asset_assignment',
          entity_id: assignment.id,
          user_name: assignee,
          created_at: assignment.returned_at,
          old_values: { status: assignment.status },
          new_values: { assignee, status: 'Returned' },
        });
      }

      return events;
    });

    res.json({
      data: [...parsedLogs, ...assignmentEvents]
        .filter(entry => entry.created_at)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .slice(0, 100),
    });
  } catch (err) { next(err); }
});

module.exports = router;
