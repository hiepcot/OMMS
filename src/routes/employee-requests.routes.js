const router = require('express').Router();
const db     = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');

router.use(authenticate);

// GET /api/employee-requests
router.get('/', async (req, res, next) => {
  try {
    const isHR = ['SuperAdmin','Admin'].includes(req.user.role)
      || req.user.department_name?.toLowerCase().includes('hr')
      || req.user.department_name?.toLowerCase().includes('nhân sự');
    let q = factoryScope(db('employee_requests'), req, 'employee_requests')
      .select('employee_requests.*', 'u1.name as requester_name', 'u2.name as assigned_to_name')
      .leftJoin('users as u1', 'employee_requests.requested_by', 'u1.id')
      .leftJoin('users as u2', 'employee_requests.assigned_to', 'u2.id')
      .orderBy('employee_requests.created_at', 'desc');
    if (!isHR) q = q.where('employee_requests.requested_by', req.user.id);
    res.json(await q);
  } catch (err) { next(err); }
});

// POST /api/employee-requests — Create onboarding OR offboarding request
router.post('/', async (req, res, next) => {
  try {
    const type = req.body.type || 'onboarding';

    if (type === 'offboarding') {
      // ── Offboarding request ──────────────────────────────────────────────
      const { offboard_email, offboard_reason, last_work_date, full_name, department_name } = req.body;
      if (!offboard_email && !full_name) return res.status(400).json({ error: 'Email hoặc tên nhân viên là bắt buộc' });

      const [er] = await db('employee_requests').insert({
        requested_by:   req.user.id,
        factory_id:     req.factoryId,
        type:           'offboarding',
        full_name:      full_name || offboard_email,
        offboard_email: offboard_email ? offboard_email.trim().toLowerCase() : null,
        offboard_reason,
        last_work_date: last_work_date || null,
        department_name,
        status:         'Pending',
      }).returning('*');
      return res.status(201).json(er);
    }

    // ── Onboarding request ──────────────────────────────────────────────────
    const {
      full_name, position, department_name, manager_name, manager_email,
      mobile_phone, office_phone, start_date, software_requirements, other_requirements,
    } = req.body;
    if (!full_name) return res.status(400).json({ error: 'Full name is required' });

    const [er] = await db('employee_requests').insert({
      requested_by: req.user.id,
      factory_id:   req.factoryId,
      type:         'onboarding',
      full_name, position, department_name, manager_name, manager_email,
      mobile_phone, office_phone, start_date: start_date || null,
      software_requirements: software_requirements ? JSON.stringify(software_requirements) : '[]',
      other_requirements,
      status: 'Pending',
    }).returning('*');
    res.status(201).json(er);
  } catch (err) { next(err); }
});

// PUT /api/employee-requests/:id — IT processes the request
router.put('/:id', authorize('SuperAdmin','Admin'), async (req, res, next) => {
  try {
    const { status, it_notes, assigned_to, email, provisioned_software } = req.body;
    const updates = { updated_at: new Date() };

    if (status !== undefined)               updates.status               = status;
    if (it_notes !== undefined)             updates.it_notes             = it_notes;
    if (assigned_to !== undefined)          updates.assigned_to          = assigned_to;
    if (email !== undefined)                updates.email                = email ? email.trim().toLowerCase() : null;
    if (provisioned_software !== undefined) updates.provisioned_software = JSON.stringify(provisioned_software || []);

    const er = await db('employee_requests').where({ id: req.params.id }).first();
    if (!er) return res.status(404).json({ error: 'Not found' });

    // ─── ONBOARDING COMPLETED ─────────────────────────────────────────────
    if (status === 'Completed' && er.type === 'onboarding' && email) {
      updates.completed_at = new Date();
      const cleanEmail = email.trim().toLowerCase();

      // 1) Find or create system user
      let systemUser = await db('users').where({ email: cleanEmail }).whereNull('deleted_at').first();
      if (!systemUser) {
        const bcrypt = require('bcryptjs');
        const pw = await bcrypt.hash('changeme', 10);
        let deptId = null;
        if (er.department_name) {
          const dept = await db('departments').where('name','ilike',er.department_name.trim()).first();
          if (dept) deptId = dept.id;
        }
        const [u] = await db('users').insert({
          name: er.full_name || 'New Employee', email: cleanEmail,
          password_hash: pw, role: 'User', status: 'Active',
          department_id: deptId, factory_id: req.factoryId,
        }).returning('*');
        systemUser = u;
      }
      updates.system_user_id = systemUser.id;

      // 2) Create O365 license asset
      let licCat = await db('asset_categories').where('name','ilike','%license%').first();
      if (!licCat) {
        const [c] = await db('asset_categories').insert({ name:'Software License', factory_id: req.factoryId }).returning('*');
        licCat = c;
      }
      let deptId2 = null;
      if (er.department_name) {
        const dept = await db('departments').where('name','ilike',er.department_name.trim()).first();
        if (dept) deptId2 = dept.id;
      }
      const yr = new Date().getFullYear();
      const [licAsset] = await db('assets').insert({
        name: `MS Office 365 — ${er.full_name || cleanEmail}`,
        asset_tag: `O365-${Date.now()}`,
        category_id: licCat.id, current_status: 'Active',
        assigned_user_id: systemUser.id, department_id: deptId2,
        factory_id: req.factoryId,
        purchase_date: `${yr}-01-01`, warranty_expires: `${yr}-12-31`,
        notes: `Tự động tạo từ Onboarding #${req.params.id}`,
        created_by: req.user.id,
      }).returning('*');
      updates.o365_license_id = licAsset.id;

      // 3) Add to staff_roster
      const existing = await db('staff_roster')
        .where({ email: cleanEmail, factory_id: req.factoryId }).whereNull('deleted_at').first();
      if (!existing) {
        await db('staff_roster').insert({
          full_name: er.full_name || cleanEmail, email: cleanEmail,
          department_name: er.department_name, position: er.position,
          start_date: er.start_date, status: 'Active', source: 'onboarding',
          onboarding_id: req.params.id, factory_id: req.factoryId, created_by: req.user.id,
        });
      }
    }

    // ─── OFFBOARDING COMPLETED ────────────────────────────────────────────
    if (status === 'Completed' && er.type === 'offboarding') {
      updates.completed_at = new Date();
      const targetEmail = er.offboard_email;

      if (targetEmail) {
        // 1) Soft-delete system user
        await db('users')
          .where({ email: targetEmail }).whereNull('deleted_at')
          .update({ deleted_at: new Date(), status: 'Inactive', updated_at: new Date() });

        // 2) Deactivate all O365 license assets assigned to this user
        const sysUser = await db('users').where({ email: targetEmail }).first(); // may be soft-deleted now
        if (sysUser) {
          await db('assets')
            .where({ assigned_user_id: sysUser.id, current_status: 'Active' })
            .whereNull('deleted_at')
            .update({
              current_status: 'Inactive',
              notes: db.raw(`COALESCE(notes,'') || ' [Offboarded: ${new Date().toISOString().slice(0,10)}]'`),
            });
        }

        // 3) Soft-delete from staff_roster
        await db('staff_roster')
          .where({ email: targetEmail, factory_id: req.factoryId }).whereNull('deleted_at')
          .update({
            deleted_at: new Date(), status: 'Inactive',
            end_date:   new Date().toISOString().slice(0, 10),
            notes: er.offboard_reason ? `[Offboard] ${er.offboard_reason}` : '[Offboard]',
            updated_at: new Date(),
          });
      }
    }

    const [updated] = await db('employee_requests').where({ id: req.params.id }).update(updates).returning('*');
    res.json(updated);
  } catch (err) { next(err); }
});

// DELETE /api/employee-requests/:id
router.delete('/:id', authorize('SuperAdmin','Admin'), async (req, res, next) => {
  try {
    await db('employee_requests').where({ id: req.params.id }).del();
    res.json({ success: true });
  } catch (err) { next(err); }
});

module.exports = router;
