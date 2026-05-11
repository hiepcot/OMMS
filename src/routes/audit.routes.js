/**
 * Audit Log Routes — Global System Audit Trail
 * The Kinetic Vault v2.0 — Phase 2 Operations
 *
 * Endpoints:
 *   GET /api/audit          — Paginated, filterable audit log
 *   GET /api/audit/export   — Export audit log as CSV
 */

const router = require('express').Router();
const db = require('../config/database');
const { parsePagination } = require('../utils/helpers');
const { authenticate, authorize } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');

router.use(authenticate);
router.use(authorize('SuperAdmin', 'Admin'));

// GET /api/audit
router.get('/', async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const { entity_type, action, user_id, date_from, date_to, search } = req.query;

    let query = factoryScope(db('audit_logs as al'), req, 'al')
      .select(
        'al.*',
        'u.name as user_name',
        'u.email as user_email',
      )
      .leftJoin('users as u', 'al.user_id', 'u.id');

    if (entity_type) query = query.where('al.entity_type', entity_type);
    if (action)      query = query.where('al.action', action);
    if (user_id)     query = query.where('al.user_id', user_id);
    if (date_from)   query = query.where('al.created_at', '>=', new Date(date_from));
    if (date_to)     query = query.where('al.created_at', '<=', new Date(date_to + 'T23:59:59'));
    if (search) {
      query = query.where(b => b
        .where('al.entity_id::text', 'ilike', `%${search}%`)
        .orWhere('al.action', 'ilike', `%${search}%`)
        .orWhere('u.name', 'ilike', `%${search}%`)
      );
    }

    const countQuery = query.clone();
    const [{ count: totalCount }] = await countQuery.clearSelect().count('al.id as count');

    const logs = await query
      .orderBy('al.created_at', 'desc')
      .limit(limit)
      .offset(offset);

    // Parse JSON fields
    const parsed = logs.map(log => ({
      ...log,
      old_values: typeof log.old_values === 'string' ? JSON.parse(log.old_values || '{}') : (log.old_values || {}),
      new_values: typeof log.new_values === 'string' ? JSON.parse(log.new_values || '{}') : (log.new_values || {}),
    }));

    // Get distinct filter options
    const [actions, entityTypes] = await Promise.all([
      factoryScope(db('audit_logs'), req).distinct('action').pluck('action'),
      factoryScope(db('audit_logs'), req).distinct('entity_type').pluck('entity_type'),
    ]);

    res.json({
      data: parsed,
      pagination: {
        page,
        limit,
        total: parseInt(totalCount),
        totalPages: Math.ceil(parseInt(totalCount) / limit),
      },
      meta: { actions, entityTypes },
    });
  } catch (err) { next(err); }
});

// GET /api/audit/export — Export as CSV
router.get('/export', async (req, res, next) => {
  try {
    const { entity_type, action, user_id, date_from, date_to } = req.query;

    let query = factoryScope(db('audit_logs as al'), req, 'al')
      .select(
        'al.created_at',
        'u.name as user_name',
        'u.email as user_email',
        'al.action',
        'al.entity_type',
        'al.entity_id',
        'al.ip_address',
      )
      .leftJoin('users as u', 'al.user_id', 'u.id');

    if (entity_type) query = query.where('al.entity_type', entity_type);
    if (action)      query = query.where('al.action', action);
    if (user_id)     query = query.where('al.user_id', user_id);
    if (date_from)   query = query.where('al.created_at', '>=', new Date(date_from));
    if (date_to)     query = query.where('al.created_at', '<=', new Date(date_to + 'T23:59:59'));

    const logs = await query.orderBy('al.created_at', 'desc').limit(50000);

    const headers = ['Timestamp', 'User', 'Email', 'Action', 'Entity Type', 'Entity ID', 'IP Address'];
    const rows = logs.map(l => [
      new Date(l.created_at).toISOString(),
      l.user_name || '',
      l.user_email || '',
      l.action,
      l.entity_type,
      l.entity_id,
      l.ip_address || '',
    ].map(v => `"${v ?? ''}"`).join(','));

    const csv = [headers.join(','), ...rows].join('\n');
    const timestamp = new Date().toISOString().slice(0, 10);

    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="audit-log-${timestamp}.csv"`,
    });
    res.send('\uFEFF' + csv);
  } catch (err) { next(err); }
});

module.exports = router;
