const router = require('express').Router();
const db = require('../config/database');
const upload = require('../middleware/upload');
const { authenticate } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');
const { logAudit } = require('../utils/helpers');

router.use(authenticate);

// ─── Mock OCR Endpoint ──────────────────────────────
// POST /api/ai/ocr-scan
router.post('/ocr-scan', upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No image uploaded' });

    // Simulated OCR extraction
    // In production, integrate Google Cloud Vision or Tesseract
    const mockResults = {
      confidence: 0.92,
      extracted: {
        model: 'Dell Latitude 5540',
        serial_number: 'DL5540-' + Math.random().toString(36).substring(2, 8).toUpperCase(),
        mac_address: Array.from({ length: 6 }, () =>
          Math.floor(Math.random() * 256).toString(16).padStart(2, '0').toUpperCase()
        ).join(':'),
        cpu: 'Intel Core i7-1365U',
        ram: '16GB DDR5',
        purchase_date: '2024-06-15',
      },
      raw_text: `DELL LATITUDE 5540\nSerial: DL5540-ABC123\nProcessor: Intel Core i7\nMemory: 16GB DDR5\nMAC: AA:BB:CC:DD:EE:FF`,
      source_file: req.file.originalname,
    };

    await logAudit({
      req,
      action: 'OCR_SCAN',
      entityType: 'ai',
      newValues: { source_file: req.file.originalname, confidence: mockResults.confidence },
    });

    res.json(mockResults);
  } catch (err) { next(err); }
});

// ─── End-of-Life Analysis ────────────────────────────
// GET /api/ai/eol-alerts
router.get('/eol-alerts', async (req, res, next) => {
  try {
    const eolAssets = await factoryScope(db('assets'), req, 'assets')
      .select(
        'assets.id', 'assets.name', 'assets.asset_tag', 'assets.start_using_date',
        'assets.current_status', 'assets.details',
        'asset_categories.name as category_name',
        'asset_categories.default_eol_years',
        'users.name as assigned_user_name',
        'departments.name as department_name'
      )
      .join('asset_categories', 'assets.category_id', 'asset_categories.id')
      .leftJoin('users', 'assets.assigned_user_id', 'users.id')
      .leftJoin('departments', 'assets.department_id', 'departments.id')
      .whereNull('assets.deleted_at')
      .where('assets.current_status', '!=', 'Decommissioned')
      .whereNotNull('assets.start_using_date')
      .whereRaw(`assets.start_using_date + (asset_categories.default_eol_years || ' years')::interval < NOW()`)
      .orderBy('assets.start_using_date', 'asc');

    const results = eolAssets.map((asset) => {
      const startDate = new Date(asset.start_using_date);
      const ageYears = ((Date.now() - startDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000)).toFixed(1);
      const overdue = (parseFloat(ageYears) - asset.default_eol_years).toFixed(1);

      return {
        ...asset,
        age_years: parseFloat(ageYears),
        overdue_years: parseFloat(overdue),
        severity: parseFloat(overdue) > 2 ? 'critical' : parseFloat(overdue) > 1 ? 'high' : 'medium',
        recommendation: parseFloat(overdue) > 2
          ? 'Immediate replacement required'
          : parseFloat(overdue) > 1
            ? 'Schedule replacement this quarter'
            : 'Plan for replacement within 6 months',
      };
    });

    res.json({
      total_flagged: results.length,
      assets: results,
      summary: {
        critical: results.filter(r => r.severity === 'critical').length,
        high: results.filter(r => r.severity === 'high').length,
        medium: results.filter(r => r.severity === 'medium').length,
      },
    });
  } catch (err) { next(err); }
});

module.exports = router;
