const router = require('express').Router();
const { authenticate, authorize } = require('../middleware/auth');
const { logAudit } = require('../utils/helpers');
const {
  buildReportData,
  createExport,
  createSchedule,
  dashboardSummary,
  groupedReports,
  listSchedules,
  sendScheduledReport,
  updateSchedule,
} = require('../modules/reporting/reporting.service');

router.use(authenticate);
router.use(authorize('SuperAdmin', 'Admin', 'SuperUser'));

function filtersFromQuery(query) {
  return {
    date_from: query.date_from || null,
    date_to: query.date_to || null,
    department_id: query.department_id || null,
    location_id: query.location_id || null,
    status: query.status || null,
    category_id: query.category_id || null,
    type: query.type || null,
  };
}

router.get('/summary', async (req, res, next) => {
  try {
    const filters = filtersFromQuery(req.query);
    const [summary, groups] = await Promise.all([
      dashboardSummary(req, filters),
      groupedReports(req, filters),
    ]);
    res.json({ summary, groups });
  } catch (err) { next(err); }
});

router.get('/data/:reportType', async (req, res, next) => {
  try {
    const data = await buildReportData(req, req.params.reportType, filtersFromQuery(req.query));
    res.json({ data });
  } catch (err) { next(err); }
});

router.get('/export', async (req, res, next) => {
  try {
    const report = await createExport(req, {
      reportType: req.query.report_type || req.query.report || 'all',
      format: req.query.format || 'csv',
      filters: filtersFromQuery(req.query),
    });
    res.setHeader('Content-Type', report.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${report.filename}"`);
    res.send(report.buffer);
  } catch (err) { next(err); }
});

router.get('/schedules', async (req, res, next) => {
  try {
    res.json({ data: await listSchedules(req) });
  } catch (err) { next(err); }
});

router.post('/schedules', async (req, res, next) => {
  try {
    const row = await createSchedule(req, req.body);
    await logAudit({ req, action: 'CREATE', entityType: 'report_schedule', entityId: row.id, newValues: row });
    res.status(201).json({ data: row });
  } catch (err) { next(err); }
});

router.put('/schedules/:id', async (req, res, next) => {
  try {
    const row = await updateSchedule(req, req.params.id, req.body);
    if (!row) return res.status(404).json({ error: 'Report schedule not found' });
    await logAudit({ req, action: 'UPDATE', entityType: 'report_schedule', entityId: row.id, newValues: row });
    res.json({ data: row });
  } catch (err) { next(err); }
});

router.post('/schedules/:id/send-now', async (req, res, next) => {
  try {
    const schedules = await listSchedules(req);
    const schedule = schedules.find(row => String(row.id) === String(req.params.id));
    if (!schedule) return res.status(404).json({ error: 'Report schedule not found' });
    const updated = await sendScheduledReport(schedule, req);
    await logAudit({ req, action: 'SEND', entityType: 'report_schedule', entityId: schedule.id, newValues: updated });
    res.json({ data: updated });
  } catch (err) { next(err); }
});

// Compatibility endpoints used by the existing React reports page.
router.get('/by-department', async (req, res, next) => {
  try {
    const groups = await groupedReports(req, filtersFromQuery(req.query));
    res.json({ data: groups.by_department.map(row => ({ department: row.name, total: row.total })) });
  } catch (err) { next(err); }
});

router.get('/by-status', async (req, res, next) => {
  try {
    const groups = await groupedReports(req, filtersFromQuery(req.query));
    res.json({ data: groups.by_status.map(row => ({ status: row.name, total: row.total })) });
  } catch (err) { next(err); }
});

router.get('/by-category', async (req, res, next) => {
  try {
    const groups = await groupedReports(req, filtersFromQuery(req.query));
    res.json({ data: groups.by_category.map(row => ({ category: row.name, total: row.total, active_count: 0, maintenance_count: 0 })) });
  } catch (err) { next(err); }
});

router.get('/eol-forecast', async (req, res, next) => {
  try {
    const assets = (await buildReportData(req, 'assets', filtersFromQuery(req.query))).assets;
    const now = new Date();
    const data = [];
    for (let i = 0; i < 12; i++) {
      const start = new Date(now.getFullYear(), now.getMonth() + i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() + i + 1, 0, 23, 59, 59);
      data.push({
        month: start.toISOString().slice(0, 7),
        count: assets.filter(row => row.warranty_expires && new Date(row.warranty_expires) >= start && new Date(row.warranty_expires) <= end).length,
      });
    }
    res.json({ data });
  } catch (err) { next(err); }
});

router.get('/cost-summary', async (req, res, next) => {
  try {
    const assets = (await buildReportData(req, 'assets', filtersFromQuery(req.query))).assets;
    const grouped = Object.values(assets.reduce((acc, row) => {
      const key = row.department || 'Unknown';
      acc[key] ||= { department: key, asset_count: 0, total_cost: 0, active_value: 0 };
      acc[key].asset_count += 1;
      acc[key].total_cost += Number(row.purchase_cost || 0);
      if (row.current_status === 'Active') acc[key].active_value += Number(row.purchase_cost || 0);
      return acc;
    }, {})).map(row => ({
      ...row,
      avg_cost: row.asset_count ? row.total_cost / row.asset_count : 0,
    })).sort((a, b) => b.total_cost - a.total_cost);
    res.json({ data: grouped });
  } catch (err) { next(err); }
});

module.exports = router;
