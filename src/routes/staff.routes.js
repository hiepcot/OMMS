/**
 * Staff Roster Routes — The Kinetic Vault
 * Danh sách nhân sự để theo dõi số lượng và license.
 * Mỗi record active với email = 1 license MS Office 365.
 */
const router  = require('express').Router();
const db      = require('../config/database');
const multer  = require('multer');
const xlsx    = require('xlsx');
const { authenticate, authorize } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');
const { logAudit } = require('../utils/helpers');

router.use(authenticate);

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// ─── GET /api/staff — Danh sách nhân sự ──────────────────────────────────────
router.get('/', async (req, res, next) => {
  try {
    const { search, status, department } = req.query;
    let q = factoryScope(db('staff_roster'), req, 'staff_roster')
      .whereNull('staff_roster.deleted_at')
      .orderBy('staff_roster.full_name');

    // ─── CENTRALIZED SYNC ───────────────────────────────────
    const { syncAllData } = require('../services/sync.service');
    await syncAllData(req);
    // ────────────────────────────────────────────────────────

    if (search) q = q.where(b => b
      .where('staff_roster.full_name', 'ilike', `%${search}%`)
      .orWhere('staff_roster.email', 'ilike', `%${search}%`)
    );
    if (status) q = q.where('staff_roster.status', status);
    if (department) q = q.where('staff_roster.department_name', 'ilike', `%${department}%`);

    const rows = await q;

    // Stats cho license counting
    const active  = rows.filter(r => r.status === 'Active');
    const stats = {
      total:          rows.length,
      active:         active.length,
      withEmail:      active.filter(r => r.email).length,  // số O365 licenses cần
      inactive:       rows.filter(r => r.status === 'Inactive').length,
      thisYear:       new Date().getFullYear(),
    };

    res.json({ data: rows, stats });
  } catch (err) { next(err); }
});

// ─── GET /api/staff/departments — Danh sách phòng ban trong roster ────────────
router.get('/departments', async (req, res, next) => {
  try {
    const rows = await factoryScope(db('staff_roster'), req, 'staff_roster')
      .whereNull('deleted_at')
      .where('status', 'Active')
      .whereNotNull('department_name')
      .distinct('department_name')
      .orderBy('department_name');
    res.json(rows.map(r => r.department_name));
  } catch (err) { next(err); }
});

// ─── POST /api/staff — Thêm 1 nhân sự ─────────────────────────────────────────
router.post('/', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    const { full_name, email, department_name, position, start_date, notes } = req.body;
    if (!full_name) return res.status(400).json({ error: 'full_name is required' });

    // Kiểm tra email trùng
    if (email) {
      const existing = await factoryScope(db('staff_roster'), req, 'staff_roster')
        .where({ email: email.toLowerCase() }).whereNull('deleted_at').first();
      if (existing) return res.status(409).json({ error: `Email ${email} đã tồn tại trong danh sách` });
    }

    const [row] = await db('staff_roster').insert({
      full_name, department_name, position, notes,
      email:      email ? email.toLowerCase() : null,
      start_date: start_date || null,
      status:     'Active',
      source:     'manual',
      factory_id: req.factoryId,
      created_by: req.user.id,
    }).returning('*');
    await logAudit({ req, action: 'CREATE', entityType: 'staff_roster', entityId: row.id, newValues: row });
    res.status(201).json(row);
  } catch (err) { next(err); }
});

// ─── PUT /api/staff/:id — Cập nhật nhân sự ────────────────────────────────────
router.put('/:id', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    const allowed = ['full_name','email','department_name','position','start_date','end_date','status','notes'];
    const updates = { updated_at: new Date() };
    allowed.forEach(f => { if (req.body[f] !== undefined) updates[f] = req.body[f] || null; });
    if (updates.email) updates.email = updates.email.toLowerCase();

    const existing = await factoryScope(db('staff_roster'), req, 'staff_roster')
      .where({ id: req.params.id })
      .whereNull('deleted_at')
      .first();
    if (!existing) return res.status(404).json({ error: 'Staff roster record not found' });

    const [row] = await factoryScope(db('staff_roster'), req, 'staff_roster')
      .where({ id: req.params.id }).update(updates).returning('*');
    await logAudit({ req, action: 'UPDATE', entityType: 'staff_roster', entityId: req.params.id, oldValues: existing, newValues: row });
    res.json(row);
  } catch (err) { next(err); }
});

// ─── DELETE /api/staff/:id — Soft delete (offboard) ──────────────────────────
router.delete('/:id', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    const { reason } = req.body || {};
    const existing = await factoryScope(db('staff_roster'), req, 'staff_roster')
      .where({ id: req.params.id })
      .whereNull('deleted_at')
      .first();
    if (!existing) return res.status(404).json({ error: 'Staff roster record not found' });

    const [row] = await factoryScope(db('staff_roster'), req, 'staff_roster')
      .where({ id: req.params.id })
      .update({
        deleted_at: new Date(),
        status:     'Inactive',
        end_date:   new Date().toISOString().slice(0, 10),
        notes:      reason ? `[Offboard] ${reason}` : '[Offboard]',
        updated_at: new Date(),
      }).returning('*');
    await logAudit({ req, action: 'DELETE', entityType: 'staff_roster', entityId: req.params.id, oldValues: existing, newValues: row });
    res.json({ success: true, row });
  } catch (err) { next(err); }
});

// ─── POST /api/staff/import — Import từ Excel/CSV ────────────────────────────
router.post('/import', authorize('SuperAdmin', 'Admin'), upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
    const sheet    = workbook.Sheets[workbook.SheetNames[0]];
    const rows     = xlsx.utils.sheet_to_json(sheet, { defval: '' });

    if (!rows.length) return res.status(400).json({ error: 'File trống hoặc không đúng định dạng' });

    // Map header variants (EN/VI)
    const mapRow = (r) => {
      const get = (...keys) => { for (const k of keys) { if (r[k] !== undefined && r[k] !== '') return String(r[k]).trim(); } return null; };
      return {
        full_name:       get('full_name','Họ và tên','Ho va ten','Name','Tên'),
        email:           get('email','Email','E-mail'),
        department_name: get('department_name','Phòng ban','Department','Dept'),
        position:        get('position','Chức vụ','Position','Chức danh'),
        start_date:      get('start_date','Ngày vào','Start Date','StartDate'),
        status:          get('status','Status','Trạng thái') || 'Active',
      };
    };

    let inserted = 0, skipped = 0, errors = [];

    for (const raw of rows) {
      const d = mapRow(raw);
      if (!d.full_name) { skipped++; continue; }

      try {
        // Skip nếu email đã tồn tại
        if (d.email) {
          const ex = await factoryScope(db('staff_roster'), req, 'staff_roster')
            .where({ email: d.email.toLowerCase() }).whereNull('deleted_at').first();
          if (ex) { skipped++; continue; }
        }
        await db('staff_roster').insert({
          full_name:       d.full_name,
          email:           d.email ? d.email.toLowerCase() : null,
          department_name: d.department_name,
          position:        d.position,
          start_date:      d.start_date || null,
          status:          ['Active','Inactive'].includes(d.status) ? d.status : 'Active',
          source:          'import',
          factory_id:      req.factoryId,
          created_by:      req.user.id,
        });
        inserted++;
      } catch (e) {
        errors.push(`${d.full_name}: ${e.message}`);
      }
    }

    await logAudit({
      req,
      action: 'IMPORT',
      entityType: 'staff_roster',
      newValues: { inserted, skipped, errors: errors.length, total: rows.length },
    });

    res.json({ success: true, inserted, skipped, errors, total: rows.length });
  } catch (err) { next(err); }
});

// ─── POST /api/staff/sync-from-assets — Đồng bộ từ danh mục "Nhân viên" ───────
router.post('/sync-from-assets', authorize('SuperAdmin', 'Admin'), async (req, res, next) => {
  try {
    // 1. Tìm category "Nhân viên"
    const personnelCat = await db('asset_categories')
      .where('name', 'ilike', '%nhân viên%')
      .orWhere('name', 'ilike', '%personnel%')
      .first();
    
    if (!personnelCat) return res.status(404).json({ error: 'Không tìm thấy danh mục "Nhân viên" trong Assets' });

    // 2. Lấy tất cả assets thuộc category này
    const assets = await factoryScope(db('assets'), req, 'assets')
      .where({ category_id: personnelCat.id, is_personnel: true })
      .whereNull('deleted_at');

    if (!assets.length) return res.json({ success: true, inserted: 0, message: 'Không có nhân sự nào trong Assets để đồng bộ' });

    // 3. Đồng bộ vào staff_roster
    let inserted = 0, skipped = 0;
    for (const a of assets) {
      const email = a.employee_email ? a.employee_email.toLowerCase() : null;
      
      // Kiểm tra xem đã có trong roster chưa
      let existing;
      if (email) {
        existing = await factoryScope(db('staff_roster'), req, 'staff_roster')
          .where({ email }).whereNull('deleted_at').first();
      } else {
        existing = await factoryScope(db('staff_roster'), req, 'staff_roster')
          .where({ full_name: a.name, factory_id: a.factory_id }).whereNull('deleted_at').first();
      }

      if (existing) { skipped++; continue; }

      await db('staff_roster').insert({
        full_name:       a.name,
        email:           email,
        department_name: a.department_name, // staff.routes.js assumes department_name is a string in staff_roster
        position:        a.employee_position,
        start_date:      a.employee_start_date,
        status:          a.current_status || 'Active',
        source:          'sync',
        factory_id:      a.factory_id,
        created_by:      req.user.id,
      });
      inserted++;
    }

    await logAudit({
      req,
      action: 'SYNC',
      entityType: 'staff_roster',
      newValues: { inserted, skipped, total: assets.length, source: 'assets' },
    });

    res.json({ success: true, inserted, skipped, total: assets.length });
  } catch (err) { next(err); }
});

module.exports = router;
