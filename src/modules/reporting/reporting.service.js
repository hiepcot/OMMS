const XLSX = require('xlsx');
const db = require('../../config/database');
const { factoryScope } = require('../../middleware/factory');
const { sendMailWithLog, getEmailConfig } = require('../../core/notification');

const REPORT_TYPES = ['assets', 'licenses', 'maintenance', 'all'];
const EXPORT_FORMATS = ['csv', 'xlsx'];
const SCHEDULE_FREQUENCIES = ['daily', 'weekly', 'monthly'];

function normalizeList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter(Boolean);
  return String(value).split(',').map(v => v.trim()).filter(Boolean);
}

function applyCommonFilters(query, table, filters = {}) {
  if (filters.date_from) query.where(`${table}.created_at`, '>=', filters.date_from);
  if (filters.date_to) query.where(`${table}.created_at`, '<=', filters.date_to);
  if (filters.department_id) query.where(`${table}.department_id`, filters.department_id);
  if (filters.location_id) query.where(`${table}.location_id`, filters.location_id);
  return query;
}

function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function toCsv(rows) {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]);
  return [
    headers.map(csvEscape).join(','),
    ...rows.map(row => headers.map(header => csvEscape(row[header])).join(',')),
  ].join('\n');
}

function toWorkbookBuffer(sheets) {
  const workbook = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) {
    const worksheet = XLSX.utils.json_to_sheet(rows.length ? rows : [{ empty: 'No data' }]);
    XLSX.utils.book_append_sheet(workbook, worksheet, name.slice(0, 31));
  }
  return XLSX.write(workbook, { bookType: 'xlsx', type: 'buffer' });
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function addMonths(date, months) {
  const next = new Date(date);
  next.setMonth(next.getMonth() + months);
  return next;
}

function nextRunFrom(frequency, from = new Date()) {
  if (frequency === 'daily') return addDays(from, 1);
  if (frequency === 'monthly') return addMonths(from, 1);
  return addDays(from, 7);
}

async function assetRows(req, filters = {}) {
  const q = factoryScope(db('assets as a'), req, 'a')
    .leftJoin('asset_categories as c', 'a.category_id', 'c.id')
    .leftJoin('departments as d', 'a.department_id', 'd.id')
    .leftJoin('locations as l', 'a.location_id', 'l.id')
    .leftJoin('factories as f', 'a.factory_id', 'f.id')
    .whereNull('a.deleted_at')
    .where('a.is_personnel', false)
    .select(
      'a.id',
      'a.asset_tag',
      'a.name',
      'a.current_status',
      'a.lifecycle_status',
      'a.item_type',
      'c.name as category',
      'd.name as department',
      'l.name as location',
      'f.name as factory',
      'a.purchase_date',
      'a.warranty_expires',
      'a.purchase_cost',
      'a.created_at',
    )
    .orderBy('a.created_at', 'desc');

  applyCommonFilters(q, 'a', filters);
  if (filters.status) q.where('a.current_status', filters.status);
  if (filters.category_id) q.where('a.category_id', filters.category_id);
  return q;
}

async function licenseRows(req, filters = {}) {
  const q = factoryScope(db('license_entitlements as le'), req, 'le')
    .leftJoin('software as s', 'le.software_id', 's.id')
    .leftJoin('factories as f', 'le.factory_id', 'f.id')
    .leftJoin('license_assignments as la', function joinAssignments() {
      this.on('la.entitlement_id', '=', 'le.id').andOnVal('la.status', '=', 'Active');
    })
    .select(
      'le.id',
      's.name as software_name',
      's.vendor',
      's.version',
      'le.entitlement_name',
      'le.seats_total',
      db.raw('COUNT(la.id)::int as seats_assigned'),
      'le.expiry_date',
      'le.status',
      'le.contract_number',
      'le.cost',
      'le.currency',
      'f.name as factory',
      'le.created_at',
    )
    .groupBy('le.id', 's.name', 's.vendor', 's.version', 'f.name')
    .orderBy('le.expiry_date', 'asc');

  if (filters.date_from) q.where('le.created_at', '>=', filters.date_from);
  if (filters.date_to) q.where('le.created_at', '<=', filters.date_to);
  if (filters.status) q.where('le.status', filters.status);
  return q;
}

async function maintenanceRows(req, filters = {}) {
  const q = factoryScope(db('work_orders as wo'), req, 'wo')
    .leftJoin('assets as a', 'wo.asset_id', 'a.id')
    .leftJoin('departments as d', 'wo.department_id', 'd.id')
    .leftJoin('factories as f', 'wo.factory_id', 'f.id')
    .leftJoin('users as u', 'wo.assigned_to', 'u.id')
    .select(
      'wo.id',
      'wo.title',
      'wo.type',
      'wo.status',
      'wo.priority',
      'a.asset_tag',
      'a.name as asset_name',
      'wo.line_name',
      'd.name as department',
      'f.name as factory',
      'u.name as assigned_to',
      'wo.downtime_minutes',
      'wo.cost',
      'wo.root_cause',
      'wo.action_taken',
      'wo.created_at',
      'wo.completed_date',
    )
    .orderBy('wo.created_at', 'desc');

  applyCommonFilters(q, 'wo', filters);
  if (filters.status) q.where('wo.status', filters.status);
  if (filters.type) q.where('wo.type', filters.type);
  return q;
}

async function dashboardSummary(req, filters = {}) {
  const [assets, licenses, maintenance] = await Promise.all([
    assetRows(req, filters),
    licenseRows(req, filters),
    maintenanceRows(req, filters),
  ]);

  return {
    assets: {
      total: assets.length,
      active: assets.filter(row => row.current_status === 'Active').length,
      maintenance: assets.filter(row => row.current_status === 'Maintenance').length,
      total_cost: assets.reduce((sum, row) => sum + Number(row.purchase_cost || 0), 0),
    },
    licenses: {
      entitlements: licenses.length,
      seats_total: licenses.reduce((sum, row) => sum + Number(row.seats_total || 0), 0),
      seats_assigned: licenses.reduce((sum, row) => sum + Number(row.seats_assigned || 0), 0),
      expiring_soon: licenses.filter(row => {
        if (!row.expiry_date) return false;
        const days = (new Date(row.expiry_date) - new Date()) / 86400000;
        return days >= 0 && days <= 30;
      }).length,
    },
    maintenance: {
      work_orders: maintenance.length,
      open: maintenance.filter(row => !['Completed', 'Cancelled'].includes(row.status)).length,
      downtime_minutes: maintenance.reduce((sum, row) => sum + Number(row.downtime_minutes || 0), 0),
      total_cost: maintenance.reduce((sum, row) => sum + Number(row.cost || 0), 0),
    },
  };
}

async function groupedReports(req, filters = {}) {
  const assets = await assetRows(req, filters);
  const by = key => Object.values(assets.reduce((acc, row) => {
    const value = row[key] || 'Unassigned';
    acc[value] ||= { name: value, total: 0 };
    acc[value].total += 1;
    return acc;
  }, {})).sort((a, b) => b.total - a.total);

  return {
    by_department: by('department'),
    by_status: by('current_status'),
    by_category: by('category'),
    by_location: by('location'),
    by_factory: by('factory'),
  };
}

async function buildReportData(req, reportType, filters = {}) {
  if (!REPORT_TYPES.includes(reportType)) {
    const err = new Error('Invalid report_type');
    err.status = 400;
    throw err;
  }

  if (reportType === 'assets') return { assets: await assetRows(req, filters) };
  if (reportType === 'licenses') return { licenses: await licenseRows(req, filters) };
  if (reportType === 'maintenance') return { maintenance: await maintenanceRows(req, filters) };
  return {
    assets: await assetRows(req, filters),
    licenses: await licenseRows(req, filters),
    maintenance: await maintenanceRows(req, filters),
  };
}

function buildExportPayload(reportData, format) {
  if (!EXPORT_FORMATS.includes(format)) {
    const err = new Error('Invalid export format');
    err.status = 400;
    throw err;
  }

  if (format === 'xlsx') {
    return {
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      extension: 'xlsx',
      buffer: toWorkbookBuffer(reportData),
    };
  }

  const sections = Object.entries(reportData).map(([name, rows]) => {
    if (!rows.length) return `# ${name}\n`;
    return `# ${name}\n${toCsv(rows)}`;
  });

  return {
    contentType: 'text/csv; charset=utf-8',
    extension: 'csv',
    buffer: Buffer.from(`\uFEFF${sections.join('\n\n')}`, 'utf8'),
  };
}

async function createExport(req, { reportType = 'all', format = 'csv', filters = {} }) {
  const reportData = await buildReportData(req, reportType, filters);
  const payload = buildExportPayload(reportData, format);
  const stamp = new Date().toISOString().slice(0, 10);
  return {
    ...payload,
    filename: `report-${reportType}-${stamp}.${payload.extension}`,
  };
}

async function listSchedules(req) {
  return factoryScope(db('report_schedules'), req)
    .orderBy('created_at', 'desc');
}

async function createSchedule(req, input) {
  const reportType = input.report_type || 'all';
  const format = input.format || 'csv';
  const frequency = input.frequency || 'weekly';
  if (!REPORT_TYPES.includes(reportType)) throw Object.assign(new Error('Invalid report_type'), { status: 400 });
  if (!EXPORT_FORMATS.includes(format)) throw Object.assign(new Error('Invalid format'), { status: 400 });
  if (!SCHEDULE_FREQUENCIES.includes(frequency)) throw Object.assign(new Error('Invalid frequency'), { status: 400 });

  const recipients = normalizeList(input.recipients);
  if (!input.name || !recipients.length) throw Object.assign(new Error('name and recipients are required'), { status: 400 });

  const [row] = await db('report_schedules').insert({
    name: input.name,
    report_type: reportType,
    format,
    frequency,
    filters: input.filters || {},
    recipients,
    is_active: input.is_active !== false,
    next_run_at: input.next_run_at || nextRunFrom(frequency),
    factory_id: req.factoryId,
    created_by: req.user?.id || null,
  }).returning('*');
  return row;
}

async function updateSchedule(req, id, input) {
  const existing = await factoryScope(db('report_schedules'), req)
    .where({ id })
    .first();
  if (!existing) return null;

  const updates = { updated_at: new Date() };
  for (const field of ['name', 'report_type', 'format', 'frequency', 'filters', 'is_active', 'next_run_at']) {
    if (input[field] !== undefined) updates[field] = input[field];
  }
  if (input.recipients !== undefined) updates.recipients = normalizeList(input.recipients);
  if (input.frequency && input.next_run_at === undefined) updates.next_run_at = nextRunFrom(input.frequency);

  const [row] = await db('report_schedules')
    .where({ id })
    .update(updates)
    .returning('*');
  return row;
}

async function sendScheduledReport(schedule, actorReq = null) {
  const req = actorReq || {
    factoryId: schedule.factory_id,
    isAllFactories: false,
    user: { id: schedule.created_by, role: 'SuperAdmin', factory_id: schedule.factory_id },
  };
  const exportPayload = await createExport(req, {
    reportType: schedule.report_type,
    format: schedule.format,
    filters: schedule.filters || {},
  });
  const config = await getEmailConfig();
  const fromAddr = config?.smtp_from || '"The Kinetic Vault" <no-reply@vault.local>';

  await sendMailWithLog({
    templateKey: 'scheduled_report',
    factoryId: schedule.factory_id,
    createdBy: schedule.created_by,
    mailOptions: {
      from: fromAddr,
      to: schedule.recipients,
      subject: `[Kinetic Vault] Scheduled report: ${schedule.name}`,
      text: `Attached report: ${schedule.name}\nGenerated: ${new Date().toISOString()}`,
      attachments: [{
        filename: exportPayload.filename,
        content: exportPayload.buffer,
        contentType: exportPayload.contentType,
      }],
    },
  });

  const now = new Date();
  const [updated] = await db('report_schedules')
    .where({ id: schedule.id })
    .update({
      last_run_at: now,
      next_run_at: nextRunFrom(schedule.frequency, now),
      last_status: 'sent',
      last_error: null,
      updated_at: now,
    })
    .returning('*');
  return updated;
}

async function runDueSchedules({ limit = 10 } = {}) {
  const due = await db('report_schedules')
    .where({ is_active: true })
    .where('next_run_at', '<=', new Date())
    .orderBy('next_run_at', 'asc')
    .limit(limit);

  const results = [];
  for (const schedule of due) {
    try {
      const updated = await sendScheduledReport(schedule);
      results.push({ id: schedule.id, status: 'sent', next_run_at: updated.next_run_at });
    } catch (err) {
      await db('report_schedules')
        .where({ id: schedule.id })
        .update({ last_run_at: new Date(), last_status: 'failed', last_error: err.message, updated_at: new Date() });
      results.push({ id: schedule.id, status: 'failed', error: err.message });
    }
  }
  return results;
}

module.exports = {
  buildReportData,
  createExport,
  createSchedule,
  dashboardSummary,
  groupedReports,
  listSchedules,
  nextRunFrom,
  runDueSchedules,
  sendScheduledReport,
  updateSchedule,
};
