/**
 * LDAP Configuration Management Routes
 * The Kinetic Vault — SuperAdmin only
 *
 * GET  /api/ldap/config   — Read current LDAP settings (password masked)
 * PUT  /api/ldap/config   — Save LDAP settings to persistent JSON file
 * POST /api/ldap/test     — Test LDAP connection with current config
 * GET  /api/ldap/status   — Quick connectivity check
 */

const router  = require('express').Router();
const fs      = require('fs');
const path    = require('path');
const { authenticate } = require('../middleware/auth');
const { logAudit } = require('../utils/helpers');

const CONFIG_PATH = path.join(__dirname, '../config/ldap-settings.json');

// ── Helpers ──────────────────────────────────────────────────────────────────
function loadSavedConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    }
  } catch { /* ignore */ }
  return {};
}

function saveConfig(config) {
  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
}

function maskPassword(config) {
  const safe = { ...config };
  if (safe.bindPassword) safe.bindPassword = '••••••••';
  return safe;
}

function superAdminOnly(req, res, next) {
  if (req.user?.role !== 'SuperAdmin') {
    return res.status(403).json({ error: 'SuperAdmin access required' });
  }
  next();
}

// ── GET /api/ldap/config ─────────────────────────────────────────────────────
router.get('/config', authenticate, superAdminOnly, (req, res) => {
  const saved  = loadSavedConfig();
  const { LDAP_CONFIG } = require('../middleware/ldap.auth');

  // Merge env defaults with saved overrides, mask password
  const merged = {
    enabled:         saved.enabled         ?? LDAP_CONFIG.enabled,
    url:             saved.url             || LDAP_CONFIG.url,
    baseDN:          saved.baseDN          || LDAP_CONFIG.baseDN,
    bindDN:          saved.bindDN          || LDAP_CONFIG.bindDN,
    bindPassword:    saved.bindPassword    ? '••••••••' : '',
    userSearchBase:  saved.userSearchBase  || LDAP_CONFIG.userSearchBase,
    userSearchFilter: saved.userSearchFilter || LDAP_CONFIG.userSearchFilter,
    groupSearchBase: saved.groupSearchBase || LDAP_CONFIG.groupSearchBase,
    roleMapping: saved.roleMapping || {
      groupSuperAdmin: Object.keys(LDAP_CONFIG.roleMapping).find(k => LDAP_CONFIG.roleMapping[k] === 'SuperAdmin') || 'IT-KineticVault-Admin',
      groupAdmin:      Object.keys(LDAP_CONFIG.roleMapping).find(k => LDAP_CONFIG.roleMapping[k] === 'Admin')      || 'IT-KineticVault-Manager',
      groupUser:       Object.keys(LDAP_CONFIG.roleMapping).find(k => LDAP_CONFIG.roleMapping[k] === 'User')       || 'Domain Users',
    },
    tlsRejectUnauth: saved.tlsRejectUnauth ?? true,
    timeout:         saved.timeout         ?? 5000,
    companyDomain:   saved.companyDomain   || process.env.COMPANY_DOMAIN || 'company.local',
  };

  res.json(merged);
});

// ── PUT /api/ldap/config ─────────────────────────────────────────────────────
router.put('/config', authenticate, superAdminOnly, async (req, res, next) => {
  try {
  const existing = loadSavedConfig();
  const update   = req.body;

  // Keep existing password if user sent back the masked placeholder
  if (!update.bindPassword || update.bindPassword === '••••••••') {
    update.bindPassword = existing.bindPassword || '';
  }

  const merged = { ...existing, ...update, updatedAt: new Date().toISOString() };
  saveConfig(merged);

  // Hot-reload LDAP config in memory
  try {
    const { reloadConfig } = require('../middleware/ldap.auth');
    reloadConfig(merged);
  } catch { /* reloadConfig may not exist on first run */ }

  await logAudit({
    req,
    action: 'UPDATE',
    entityType: 'ldap_config',
    oldValues: maskPassword(existing),
    newValues: maskPassword(merged),
  });

  res.json({ success: true, message: 'LDAP configuration saved successfully' });
  } catch (err) { next(err); }
});

// ── POST /api/ldap/test ──────────────────────────────────────────────────────
router.post('/test', authenticate, superAdminOnly, async (req, res) => {
  try {
    const { testLdapConnection } = require('../middleware/ldap.auth');
    const result = await testLdapConnection();
    await logAudit({ req, action: 'TEST', entityType: 'ldap_config', newValues: result });
    res.json(result);
  } catch (err) {
    await logAudit({ req, action: 'TEST', entityType: 'ldap_config', newValues: { connected: false, reason: err.message } }).catch(() => {});
    res.json({ connected: false, reason: err.message });
  }
});

// ── GET /api/ldap/status ─────────────────────────────────────────────────────
router.get('/status', authenticate, superAdminOnly, async (req, res) => {
  try {
    const { testLdapConnection } = require('../middleware/ldap.auth');
    const result = await testLdapConnection();
    const config = maskPassword(loadSavedConfig());
    res.json({ ...result, config });
  } catch (err) {
    res.json({ connected: false, reason: err.message });
  }
});

module.exports = router;
