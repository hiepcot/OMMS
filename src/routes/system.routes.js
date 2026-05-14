/**
 * System Routes — The Kinetic Vault v2.0
 * Phase 3: Automation
 *
 * Endpoints:
 *   POST /api/system/eol-scan  — Manually trigger EOL scan (SuperAdmin only)
 *   GET  /api/system/status    — System health + cron status
 */

const router = require('express').Router();
const { authenticate, authorize } = require('../middleware/auth');
const { triggerEolScanNow } = require('../jobs/eol-cron');
const { logAudit } = require('../utils/helpers');

router.use(authenticate);

// POST /api/system/eol-scan — Trigger EOL scan manually
router.post('/eol-scan', authorize('SuperAdmin'), async (req, res, next) => {
  try {
    console.log(`\n🔧 Manual EOL scan triggered by user: ${req.user?.email}`);
    const result = await triggerEolScanNow();
    await logAudit({ req, action: 'TRIGGER', entityType: 'eol_scan', newValues: result });
    res.json({
      message: 'EOL scan completed successfully',
      result,
      triggered_by: req.user?.email,
      triggered_at: new Date().toISOString(),
    });
  } catch (err) { next(err); }
});

// GET /api/system/status
router.get('/status', authorize('SuperAdmin'), async (req, res) => {
  res.json({
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    node_version: process.version,
    eol_threshold_days: parseInt(process.env.EOL_THRESHOLD_DAYS) || 60,
    cron_schedule: process.env.EOL_CRON_SCHEDULE || '0 8 * * *',
    smtp_configured: !!process.env.SMTP_HOST,
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString(),
  });
});

const db = require('../config/database');

// GET /api/system/db-stats
router.get('/db-stats', authorize('SuperAdmin'), async (req, res, next) => {
  try {
    const [assets] = await db.raw('SELECT COUNT(*) FROM assets');
    const [requests] = await db.raw('SELECT COUNT(*) FROM requests');
    const [documents] = await db.raw('SELECT COUNT(*) FROM documents');
    const [employees] = await db.raw('SELECT COUNT(*) FROM employee_requests');
    const [stock] = await db.raw('SELECT COUNT(*) FROM stock_items');
    
    // Postgres specific size query
    let dbSize = 'Unknown';
    try {
      const [size] = await db.raw("SELECT pg_size_pretty(pg_database_size(current_database())) as size");
      dbSize = size.size;
    } catch(e) { /* ignore if not pg */ }

    res.json({
      assets: parseInt(assets.count),
      requests: parseInt(requests.count),
      documents: parseInt(documents.count),
      employee_requests: parseInt(employees.count),
      stock_items: parseInt(stock.count),
      db_size: dbSize
    });
  } catch (err) { next(err); }
});

// POST /api/system/compact-db
router.post('/compact-db', authorize('SuperAdmin'), async (req, res, next) => {
  try {
    await db.raw('VACUUM');
    await logAudit({ req, action: 'COMPACT', entityType: 'database', newValues: { operation: 'VACUUM' } });
    res.json({ success: true, message: 'Database optimized successfully (VACUUM)' });
  } catch (err) { next(err); }
});

const fs = require('fs');
const path = require('path');

// GET /api/system/run-migrations (Hidden endpoint to trigger migrations)
router.get('/run-migrations', async (req, res, next) => {
  try {
    const migrationsToRun = [
      '010_request_workflow.sql',
      '011_documents_and_employees.sql',
      '012_maintenance.sql'
    ];
    let results = [];
    for (const filename of migrationsToRun) {
      try {
        const sql = fs.readFileSync(path.join(__dirname, '../../migrations', filename), 'utf8');
        const statements = sql.split(';').map(s => s.trim()).filter(s => s.length > 0 && !s.startsWith('--'));
        for (const stmt of statements) {
          try {
            await db.raw(stmt);
          } catch(e) {
            // Ignore already exists
          }
        }
        results.push({ file: filename, status: 'Success' });
      } catch (err) {
        results.push({ file: filename, status: 'Failed', error: err.message });
      }
    }
    res.json({ success: true, results });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
