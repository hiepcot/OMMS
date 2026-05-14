/**
 * Email Management Routes — The Kinetic Vault v2.0
 * Phase 3: Automation
 *
 * Endpoints:
 *   GET  /api/email/config            — Get SMTP config (password masked)
 *   PUT  /api/email/config            — Update SMTP config
 *   POST /api/email/config/test       — Send a test email
 *   GET  /api/email/recipients        — List all recipients
 *   POST /api/email/recipients        — Add a recipient
 *   PUT  /api/email/recipients/:id    — Update a recipient
 *   DELETE /api/email/recipients/:id  — Remove a recipient
 */

const router = require('express').Router();
const db = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { sendTestEmail } = require('../services/email.service');
const { logAudit } = require('../utils/helpers');

router.use(authenticate);
router.use(authorize('SuperAdmin'));

// ─── SMTP CONFIG ─────────────────────────────────────────────

// GET /api/email/config
router.get('/config', async (req, res, next) => {
  try {
    const config = await db('system_email_config').first();
    if (!config) return res.json({ smtp_host: '', smtp_port: 587, smtp_secure: false, smtp_user: '', smtp_from: '', is_enabled: false });

    // Mask password
    res.json({
      ...config,
      smtp_pass: config.smtp_pass ? '••••••••' : '',
      has_password: !!config.smtp_pass,
    });
  } catch (err) { next(err); }
});

// PUT /api/email/config
router.put('/config', async (req, res, next) => {
  try {
    const { smtp_host, smtp_port, smtp_secure, smtp_user, smtp_pass, smtp_from, is_enabled } = req.body;

    const existing = await db('system_email_config').first();

    const payload = {
      smtp_host: smtp_host || null,
      smtp_port: smtp_port || 587,
      smtp_secure: !!smtp_secure,
      smtp_user: smtp_user || null,
      smtp_from: smtp_from || '"The Kinetic Vault" <no-reply@vault.local>',
      is_enabled: !!is_enabled,
      updated_at: new Date(),
      updated_by: req.user.id,
    };

    // Only update password if a new one was provided (not the masked placeholder)
    if (smtp_pass && smtp_pass !== '••••••••') {
      payload.smtp_pass = smtp_pass;
    }

    if (existing) {
      await db('system_email_config').where({ id: existing.id }).update(payload);
    } else {
      await db('system_email_config').insert(payload);
    }

    await logAudit({
      req,
      action: 'UPDATE',
      entityType: 'email_config',
      entityId: existing?.id || null,
      oldValues: existing ? { ...existing, smtp_pass: existing.smtp_pass ? '[REDACTED]' : null } : null,
      newValues: { ...payload, smtp_pass: payload.smtp_pass ? '[REDACTED]' : undefined },
    });

    res.json({ message: 'Email configuration saved successfully' });
  } catch (err) { next(err); }
});

// POST /api/email/config/test — Send test email
router.post('/config/test', async (req, res, next) => {
  try {
    const { to } = req.body;
    if (!to) return res.status(400).json({ error: 'Recipient email is required' });

    const result = await sendTestEmail({ to });
    await logAudit({
      req,
      action: 'TEST',
      entityType: 'email_config',
      newValues: { to, consoleMode: !!result.consoleMode, messageId: result.messageId || null },
    });

    res.json({
      message: result.consoleMode
        ? 'Test email logged to console (SMTP not configured). Configure SMTP to send real emails.'
        : `Test email sent to ${to}`,
      consoleMode: !!result.consoleMode,
      messageId: result.messageId,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to send test email: ' + err.message });
  }
});

// ─── RECIPIENTS ───────────────────────────────────────────────

// GET /api/email/recipients
router.get('/recipients', async (req, res, next) => {
  try {
    const recipients = await db('email_recipients')
      .select('email_recipients.*', 'u.name as created_by_name')
      .leftJoin('users as u', 'email_recipients.created_by', 'u.id')
      .orderBy('email_recipients.created_at', 'asc');
    res.json({ data: recipients });
  } catch (err) { next(err); }
});

// POST /api/email/recipients
router.post('/recipients', async (req, res, next) => {
  try {
    const { email, name, notify_eol, notify_sys } = req.body;
    if (!email) return res.status(400).json({ error: 'Email is required' });

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) return res.status(400).json({ error: 'Invalid email format' });

    const [recipient] = await db('email_recipients').insert({
      email: email.toLowerCase().trim(),
      name: name || null,
      notify_eol: notify_eol !== false,
      notify_sys: !!notify_sys,
      is_active: true,
      created_by: req.user.id,
    }).returning('*');

    await logAudit({ req, action: 'CREATE', entityType: 'email_recipient', entityId: recipient.id, newValues: recipient });
    res.status(201).json({ data: recipient, message: 'Recipient added successfully' });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'This email is already in the recipient list' });
    next(err);
  }
});

// PUT /api/email/recipients/:id
router.put('/recipients/:id', async (req, res, next) => {
  try {
    const { name, is_active, notify_eol, notify_sys } = req.body;
    const old = await db('email_recipients').where({ id: req.params.id }).first();
    if (!old) return res.status(404).json({ error: 'Recipient not found' });

    const [updated] = await db('email_recipients')
      .where({ id: req.params.id })
      .update({ name, is_active, notify_eol, notify_sys })
      .returning('*');

    await logAudit({ req, action: 'UPDATE', entityType: 'email_recipient', entityId: req.params.id, oldValues: old, newValues: updated });
    res.json({ data: updated, message: 'Recipient updated' });
  } catch (err) { next(err); }
});

// DELETE /api/email/recipients/:id
router.delete('/recipients/:id', async (req, res, next) => {
  try {
    const old = await db('email_recipients').where({ id: req.params.id }).first();
    if (!old) return res.status(404).json({ error: 'Recipient not found' });

    const deleted = await db('email_recipients').where({ id: req.params.id }).del();
    if (!deleted) return res.status(404).json({ error: 'Recipient not found' });
    await logAudit({ req, action: 'DELETE', entityType: 'email_recipient', entityId: req.params.id, oldValues: old });
    res.json({ message: 'Recipient removed' });
  } catch (err) { next(err); }
});

module.exports = router;
