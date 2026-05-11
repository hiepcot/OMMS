const router = require('express').Router();
const db = require('../config/database');
const { logAudit, parsePagination, generateAssetTag } = require('../utils/helpers');
const upload = require('../middleware/upload');
const { authenticate, authorize } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');

// Apply authentication to all asset routes
router.use(authenticate);

// GET /api/assets — List with filters, search, pagination
router.get('/', async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const { show_decommissioned } = req.query;
    const { search, category_id, status, department_id, sort_by, sort_dir } = req.query;

    let query = factoryScope(db('assets'), req, 'assets')
      .select(
        'assets.*',
        'asset_categories.name as category_name',
        'asset_categories.icon as category_icon',
        'users.name as assigned_user_name',
        'departments.name as department_name',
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
        'departments.name as department_name',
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
      notes, details, asset_tag, useful_life_years, salvage_value,
    } = req.body;

    // Auto-generate asset tag if not provided
    let tag = asset_tag;
    if (!tag) {
      const category = await db('asset_categories').where('id', category_id).first();
      const prefix = (category?.name || 'AST').substring(0, 2).toUpperCase();
      const [{ count }] = await db('assets').where('category_id', category_id).count('id as count');
      tag = generateAssetTag(prefix, parseInt(count) + 1);
    }

    const [newAsset] = await db('assets')
      .insert({
        factory_id: req.factoryId,
        asset_tag: tag, name, category_id,
        assigned_user_id: assigned_user_id || null,
        department_id: department_id || null,
        location_id: location_id || null,
        current_status: current_status || 'Active',
        purchase_cost: purchase_cost || 0,
        start_using_date: start_using_date || null,
        warranty_expires: warranty_expires || null,
        notes: notes || null,
        details: JSON.stringify(details || {}),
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
      entityId: newAsset.id,
      newValues: newAsset,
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
      'item_type', 'unit', 'quantity_on_hand', 'min_stock', 'max_stock', 'reorder_point',
    ];

    // Date and UUID fields that must be null instead of empty string
    const dateFields = ['start_using_date', 'warranty_expires'];
    const uuidFields = ['assigned_user_id', 'department_id', 'location_id', 'category_id'];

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
    }

    const [updated] = await db('assets')
      .where({ id: req.params.id })
      .update(updates)
      .returning('*');

    await logAudit({
      userId: req.user?.id,
      action: 'UPDATE',
      entityType: 'asset',
      entityId: req.params.id,
      oldValues: existing,
      newValues: updated,
    });

    res.json(updated);
  } catch (err) { next(err); }
});

// DELETE /api/assets/:id — DECOMMISSION (Soft Delete)
// Moves asset to Decommissioned status, preserves all history & audit trail
// Decommissioned assets CANNOT be deleted manually — auto-purge after 10 years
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

    await factoryScope(db('assets'), req)
      .where({ id: req.params.id })
      .update({
        deleted_at: new Date(),
        current_status: 'Decommissioned',
      });

    await logAudit({
      userId: req.user?.id,
      action: 'DECOMMISSION',
      entityType: 'asset',
      entityId: req.params.id,
      oldValues: { name: existing.name, asset_tag: existing.asset_tag, current_status: existing.current_status },
      newValues: { current_status: 'Decommissioned', decommissioned_at: new Date().toISOString() },
    });

    res.json({
      message: 'Asset decommissioned successfully',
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
    await factoryScope(db('assets'), req).where({ id: req.params.id }).update({ image_url: imageUrl });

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

    // Parse JSON strings
    const parsed = logs.map(log => ({
      ...log,
      old_values: typeof log.old_values === 'string' ? JSON.parse(log.old_values) : (log.old_values || {}),
      new_values: typeof log.new_values === 'string' ? JSON.parse(log.new_values) : (log.new_values || {}),
    }));

    res.json({ data: parsed });
  } catch (err) { next(err); }
});

module.exports = router;
