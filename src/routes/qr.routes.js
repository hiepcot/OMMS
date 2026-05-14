/**
 * QR Code Routes — The Kinetic Vault
 * GET  /api/assets/:id/qr  — Generate SVG QR code for an asset
 * POST /api/assets/:id/qr  — Generate, save & return QR code
 */
const router = require('express').Router();
const db = require('../config/database');
const { authenticate } = require('../middleware/auth');
const { factoryScope } = require('../middleware/factory');
const { logAudit } = require('../utils/helpers');

router.use(authenticate);

// ─── Minimal QR encoder (no external dep) ────────────────────────────────────
// Uses the qrcode npm package which is lightweight and already common.
// If not installed, falls back to a simple SVG text placeholder.
async function generateQrSvg(text) {
  try {
    const QRCode = require('qrcode');
    const svg = await QRCode.toString(text, {
      type: 'svg',
      margin: 2,
      color: { dark: '#0ff5c0', light: '#060e20' },
      width: 256,
    });
    return svg;
  } catch {
    // Fallback — simple SVG with text (no external dep required)
    return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
      <rect width="256" height="256" fill="#060e20" rx="12"/>
      <text x="128" y="120" font-family="monospace" font-size="11" fill="#0ff5c0" text-anchor="middle">${text}</text>
      <text x="128" y="140" font-family="monospace" font-size="9" fill="#4ee8a3" text-anchor="middle">Scan to view asset</text>
    </svg>`;
  }
}

// GET /api/assets/:id/qr — Return QR code SVG (cached in DB if exists)
router.get('/:id/qr', async (req, res, next) => {
  try {
    const asset = await factoryScope(db('assets'), req)
      .select('id', 'asset_tag', 'name', 'qr_code')
      .where({ id: req.params.id })
      .whereNull('deleted_at')
      .first();

    if (!asset) return res.status(404).json({ error: 'Asset not found' });

    // Return cached if exists
    if (asset.qr_code) {
      res.set('Content-Type', 'image/svg+xml');
      return res.send(asset.qr_code);
    }

    // Generate QR code pointing to the asset detail URL
    const assetUrl = `${process.env.APP_URL || 'http://localhost:3000'}/assets/${asset.id}`;
    const svg = await generateQrSvg(assetUrl);

    // Cache in DB
    await factoryScope(db('assets'), req, 'assets').where({ id: asset.id }).update({ qr_code: svg });

    res.set('Content-Type', 'image/svg+xml');
    res.send(svg);
  } catch (err) { next(err); }
});

// POST /api/assets/:id/qr/regenerate — Force regenerate QR code
router.post('/:id/qr/regenerate', async (req, res, next) => {
  try {
    const asset = await factoryScope(db('assets'), req)
      .select('id', 'asset_tag', 'name')
      .where({ id: req.params.id })
      .whereNull('deleted_at')
      .first();

    if (!asset) return res.status(404).json({ error: 'Asset not found' });

    const assetUrl = `${process.env.APP_URL || 'http://localhost:3000'}/assets/${asset.id}`;
    const svg = await generateQrSvg(assetUrl);

    await factoryScope(db('assets'), req, 'assets').where({ id: asset.id }).update({ qr_code: svg });
    await logAudit({ req, action: 'UPDATE', entityType: 'asset_qr', entityId: asset.id, newValues: { regenerated: true } });

    res.json({ message: 'QR code regenerated', asset_id: asset.id });
  } catch (err) { next(err); }
});

// GET /api/assets/:id/qr/data — Return QR data as JSON (for frontend rendering)
router.get('/:id/qr/data', async (req, res, next) => {
  try {
    const asset = await factoryScope(db('assets'), req, 'assets')
      .select('id', 'asset_tag', 'name', 'current_status', 'qr_code')
      .leftJoin('asset_categories', 'assets.category_id', 'asset_categories.id')
      .select('asset_categories.name as category_name')
      .where('assets.id', req.params.id)
      .whereNull('assets.deleted_at')
      .first();

    if (!asset) return res.status(404).json({ error: 'Asset not found' });

    let svgData = asset.qr_code;
    if (!svgData) {
      const assetUrl = `${process.env.APP_URL || 'http://localhost:3000'}/assets/${asset.id}`;
      svgData = await generateQrSvg(assetUrl);
      await factoryScope(db('assets'), req, 'assets').where({ id: asset.id }).update({ qr_code: svgData });
    }

    res.json({
      id: asset.id,
      asset_tag: asset.asset_tag,
      name: asset.name,
      category: asset.category_name,
      status: asset.current_status,
      qr_svg: svgData,
      asset_url: `${process.env.APP_URL || 'http://localhost:3000'}/assets/${asset.id}`,
    });
  } catch (err) { next(err); }
});

module.exports = router;
