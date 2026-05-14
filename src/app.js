require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
const errorHandler = require('./middleware/errorHandler');
const { productionLogger, requestContext } = require('./middleware/requestLogger');

const app = express();
const PORT = process.env.PORT || process.env.API_PORT || 3000;

// ─── Security & Parsing ────────────────────────────
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(requestContext);
app.use(process.env.NODE_ENV === 'production' ? productionLogger() : morgan('dev'));

// ─── Static Files ───────────────────────────────────
app.use(express.static(path.join(__dirname, '../public')));
app.use('/uploads', express.static(process.env.UPLOAD_DIR || path.join(__dirname, '../uploads')));

// ─── Health Check (always available) ────────────────
let dbAvailable = false;
let liveDb = null;

app.get('/api/health', async (req, res) => {
  const liveModeConfigured = process.env.MOCK_MODE !== 'true' && !!process.env.DATABASE_URL;

  if (liveModeConfigured) {
    try {
      if (!liveDb) throw new Error('Database has not been initialized');
      await liveDb.raw('SELECT 1');
      dbAvailable = true;
    } catch (err) {
      dbAvailable = false;
      return res.status(503).json({
        status: 'error',
        mode: 'live',
        database: 'unavailable',
        error: err.message,
        uptime: process.uptime(),
      });
    }
  }

  res.json({
    status: 'ok',
    mode: dbAvailable ? 'live' : 'mock',
    database: dbAvailable ? 'connected' : 'not_configured',
    uptime: process.uptime(),
  });
});

// ─── Bootstrap Application ─────────────────────────
(async function bootstrap() {
  // Determine mode and register routes BEFORE starting the server
  if (process.env.MOCK_MODE === 'true' || !process.env.DATABASE_URL) {
    console.log('📦 Loading mock API routes...');
    app.use('/api', require('./routes/mock.routes'));
  } else {
    // Check if PostgreSQL is available
    let db;
    try {
      db = require('./config/database');
      await db.raw('SELECT 1');
      liveDb = db;
      dbAvailable = true;
      console.log('✅ PostgreSQL connected — using LIVE database');
    } catch {
      console.log('⚠️  PostgreSQL not available — using MOCK data mode');
      dbAvailable = false;
    }

    if (dbAvailable) {
      // Share db reference via middleware
      app.use((req, res, next) => {
        req.dbAvailable = true;
        req.db = db;
        next();
      });

      // Factory middleware (multi-tenant isolation) is now applied inside authenticate() middleware
      // to ensure req.user is set before factory filtering is evaluated.

      // Register all live API routes
      app.use('/api/auth', require('./routes/auth.routes'));
      app.use('/api/factories', require('./routes/factories.routes'));
      app.use('/api/dashboard', require('./routes/dashboard.routes'));
      app.use('/api/assets', require('./routes/assets.routes'));
      app.use('/api/items', require('./routes/items.routes'));
      app.use('/api/users', require('./routes/users.routes'));
      app.use('/api/requests', require('./routes/requests.routes'));
      app.use('/api/import', require('./routes/import.routes'));
      app.use('/api/ai', require('./routes/ai.routes'));
      app.use('/api/categories', require('./routes/categories.routes'));
      app.use('/api/departments', require('./routes/departments.routes'));
      app.use('/api/locations', require('./routes/locations.routes'));
      app.use('/api/profile', require('./routes/profile.routes'));
      app.use('/api/assets', require('./routes/checkinout.routes'));
      app.use('/api/audit', require('./routes/audit.routes'));
      app.use('/api/reports', require('./routes/reports.routes'));
      app.use('/api/assets', require('./routes/bulk.routes'));
      app.use('/api/system', require('./routes/system.routes'));
      app.use('/api/email', require('./routes/email.routes'));
      app.use('/api/assets', require('./routes/qr.routes'));
      app.use('/api/licenses', require('./routes/licenses.routes'));
      app.use('/api/stock', require('./routes/stock.routes'));
      app.use('/api/ldap', require('./routes/ldap.routes'));
      app.use('/api/documents', require('./routes/documents.routes'));
      app.use('/api/employees', require('./routes/employees.routes'));
      app.use('/api/employee-requests', require('./routes/employee-requests.routes'));
      app.use('/api/staff', require('./routes/staff.routes'));
      app.use('/api/budget', require('./routes/budget.routes'));
      app.use('/api/maintenance', require('./routes/maintenance.routes'));
      app.use('/api/procurement', require('./routes/procurement.routes'));

      // Debug endpoint for inspection
      app.get('/api/debug/inspect', async (req, res) => {
        try {
          const stats = {
            staff: await db('staff_roster').count('id as count').first(),
            assets: await db('assets').count('id as count').first(),
            categories: await db('asset_categories').select('id', 'name'),
            factories: await db('factories').select('id', 'name')
          };
          res.json(stats);
        } catch(e) { res.status(500).json({ error: e.message }); }
      });

      // Initialize cron jobs (EOL daily scan)
      const { initCronJobs } = require('./jobs/eol-cron');
      initCronJobs();
      const { initStockIntegrityCron } = require('./jobs/stock-integrity-cron');
      initStockIntegrityCron();
      const { initReportSchedulesCron } = require('./jobs/report-schedules-cron');
      initReportSchedulesCron();
    } else {
      app.use('/api', require('./routes/mock.routes'));
    }
  }

  app.use('/api', (req, res) => {
    res.status(404).json({ success: false, error: 'API route not found', path: req.originalUrl });
  });

  // ─── SPA Fallback ───────────────────────────────────
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '../public/index.html'));
  });

  // ─── Error Handler ──────────────────────────────────
  app.use(errorHandler);

  // ─── Start Server ───────────────────────────────────
  app.listen(PORT, () => {
    console.log(`\n⚡ The Kinetic Vault API running on port ${PORT}`);
    console.log(`📊 Dashboard: http://localhost:${PORT}`);
    console.log(`📦 Mode: ${dbAvailable ? 'LIVE DB' : 'MOCK DATA'}\n`);
  });
})();

module.exports = app;
