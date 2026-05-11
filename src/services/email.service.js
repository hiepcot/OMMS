/**
 * Email Service — The Kinetic Vault v2.0
 * Phase 3: Automation
 *
 * Reads SMTP configuration from the database (system_email_config table).
 * Falls back to console logging if SMTP is not configured / disabled.
 * Recipients are fetched from email_recipients table.
 */

let nodemailer;
try {
  nodemailer = require('nodemailer');
} catch {
  nodemailer = null; // nodemailer not installed yet
}

const db = require('../config/database');

// ─── Load Config from DB ─────────────────────────────────────
async function getEmailConfig() {
  try {
    const config = await db('system_email_config').first();
    return config || null;
  } catch {
    return null;
  }
}

// ─── Create Transport dynamically ────────────────────────────
async function createTransport() {
  const config = await getEmailConfig();

  // Use DB config if enabled and nodemailer is available
  if (config?.is_enabled && config?.smtp_host && nodemailer) {
    return nodemailer.createTransport({
      host: config.smtp_host,
      port: config.smtp_port || 587,
      secure: config.smtp_secure || false,
      auth: {
        user: config.smtp_user,
        pass: config.smtp_pass,
      },
    });
  }

  // Fallback: console logger
  return {
    _isConsoleMode: true,
    sendMail: async (opts) => {
      console.log('\n📧 [EMAIL - CONSOLE MODE — SMTP not configured]');
      console.log(`  To:      ${opts.to}`);
      console.log(`  Subject: ${opts.subject}`);
      console.log(`  Text:    ${(opts.text || '').slice(0, 120)}...`);
      console.log('  (Configure SMTP in Settings → Automation to send real emails)\n');
      return { messageId: `console-${Date.now()}`, consoleMode: true };
    },
  };
}

// ─── Get Active Recipients for EOL Alerts ───────────────────
async function getEolRecipients() {
  try {
    const rows = await db('email_recipients')
      .select('email', 'name')
      .where({ is_active: true, notify_eol: true });
    return rows;
  } catch {
    return [];
  }
}

// ─── HTML Email Builder ──────────────────────────────────────
function buildEolEmailHtml({ assets, threshold, generatedAt }) {
  const rows = assets.map(a => `
    <tr>
      <td style="padding:8px 12px;border-bottom:1px solid #2a2a3e;">${a.asset_tag || '—'}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #2a2a3e;">${a.name}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #2a2a3e;">${a.category || '—'}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #2a2a3e;">${a.department || '—'}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #2a2a3e;color:#f87171;">
        ${a.days_until_eol < 0 ? `Expired ${Math.abs(a.days_until_eol)}d ago` : `${a.days_until_eol}d remaining`}
      </td>
      <td style="padding:8px 12px;border-bottom:1px solid #2a2a3e;">
        ${a.eol_date ? new Date(a.eol_date).toLocaleDateString('vi-VN') : '—'}
      </td>
    </tr>
  `).join('');

  return `
<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#0f0f1a;font-family:Arial,sans-serif;color:#e2e8f0;">
  <div style="max-width:800px;margin:32px auto;background:#1a1a2e;border-radius:12px;overflow:hidden;border:1px solid #2a2a3e;">
    <div style="background:linear-gradient(135deg,#6366f1,#8b5cf6);padding:32px;">
      <h1 style="margin:0;font-size:22px;color:#fff;">⚡ The Kinetic Vault</h1>
      <p style="margin:4px 0 0;color:rgba(255,255,255,0.8);font-size:14px;">Enterprise IT Asset Management</p>
    </div>
    <div style="background:#3b1f1f;border-left:4px solid #f87171;padding:16px 32px;">
      <strong style="color:#f87171;font-size:16px;">⚠️ End-of-Life Alert</strong>
      <p style="margin:4px 0 0;color:#fca5a5;font-size:14px;">
        ${assets.length} asset(s) approaching or past end-of-life (within ${threshold} days)
      </p>
    </div>
    <div style="padding:32px;">
      <p style="color:#94a3b8;font-size:13px;margin-top:0;">Generated: ${new Date(generatedAt).toLocaleString('vi-VN')}</p>
      <table style="width:100%;border-collapse:collapse;font-size:14px;">
        <thead>
          <tr style="background:#252540;">
            <th style="padding:10px 12px;text-align:left;color:#94a3b8;border-bottom:2px solid #6366f1;">Asset Tag</th>
            <th style="padding:10px 12px;text-align:left;color:#94a3b8;border-bottom:2px solid #6366f1;">Name</th>
            <th style="padding:10px 12px;text-align:left;color:#94a3b8;border-bottom:2px solid #6366f1;">Category</th>
            <th style="padding:10px 12px;text-align:left;color:#94a3b8;border-bottom:2px solid #6366f1;">Department</th>
            <th style="padding:10px 12px;text-align:left;color:#94a3b8;border-bottom:2px solid #6366f1;">Status</th>
            <th style="padding:10px 12px;text-align:left;color:#94a3b8;border-bottom:2px solid #6366f1;">EOL Date</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <div style="margin-top:24px;padding:16px;background:#252540;border-radius:8px;">
        <p style="margin:0;font-size:13px;color:#64748b;">
          💡 <strong>Action Required:</strong> Review these assets and plan replacements.
          <a href="http://localhost:3000/reports" style="color:#6366f1;">View full EOL forecast →</a>
        </p>
      </div>
    </div>
    <div style="background:#0f0f1a;padding:20px 32px;text-align:center;">
      <p style="margin:0;color:#475569;font-size:12px;">
        The Kinetic Vault — Automated Notification. Do not reply.
      </p>
    </div>
  </div>
</body></html>`;
}

// ─── Send EOL Alert ──────────────────────────────────────────
async function sendEolAlert({ recipients, assets, threshold }) {
  const transport = await createTransport();
  const config = await getEmailConfig();
  const fromAddr = config?.smtp_from || '"The Kinetic Vault" <no-reply@vault.local>';
  const generatedAt = new Date().toISOString();

  const toList = Array.isArray(recipients)
    ? recipients.map(r => (typeof r === 'string' ? r : `"${r.name}" <${r.email}>`)).join(', ')
    : recipients;

  const result = await transport.sendMail({
    from: fromAddr,
    to: toList,
    subject: `⚠️ [Kinetic Vault] EOL Alert — ${assets.length} asset(s) require attention`,
    text: `EOL Alert: ${assets.length} assets require attention.\n\n${assets.map(a => `• ${a.name} (${a.asset_tag || 'no tag'}) — EOL: ${a.eol_date || 'N/A'}`).join('\n')}`,
    html: buildEolEmailHtml({ assets, threshold, generatedAt }),
  });

  return { ...result, consoleMode: transport._isConsoleMode };
}

// ─── Send Test Email ─────────────────────────────────────────
async function sendTestEmail({ to }) {
  const transport = await createTransport();
  const config = await getEmailConfig();
  const fromAddr = config?.smtp_from || '"The Kinetic Vault" <no-reply@vault.local>';

  return transport.sendMail({
    from: fromAddr,
    to,
    subject: '✅ [Kinetic Vault] Test Email — SMTP Configuration Working',
    text: `This is a test email from The Kinetic Vault.\n\nSMTP is configured correctly.\n\nTimestamp: ${new Date().toISOString()}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:500px;margin:32px auto;background:#1a1a2e;border-radius:12px;overflow:hidden;border:1px solid #2a2a3e;color:#e2e8f0;">
        <div style="background:linear-gradient(135deg,#6366f1,#8b5cf6);padding:24px;">
          <h2 style="margin:0;color:#fff;">⚡ The Kinetic Vault</h2>
        </div>
        <div style="padding:24px;">
          <div style="background:rgba(16,185,129,0.15);border:1px solid rgba(16,185,129,0.4);border-radius:8px;padding:16px;margin-bottom:20px;">
            <p style="margin:0;color:#10b981;font-weight:600;">✅ SMTP Configuration is Working!</p>
          </div>
          <p style="color:#94a3b8;font-size:14px;">This test email confirms your SMTP settings are correct.</p>
          <p style="color:#475569;font-size:12px;">Timestamp: ${new Date().toLocaleString('vi-VN')}</p>
        </div>
      </div>`,
  });
}

module.exports = { sendEolAlert, sendTestEmail, getEolRecipients, getEmailConfig };
