let nodemailer;
try {
  nodemailer = require('nodemailer');
} catch {
  nodemailer = null;
}

const db = require('../../config/database');

const NOTIFICATION_TEMPLATES = Object.freeze({
  request_submitted: {
    subject: '[Kinetic Vault] Request submitted',
    text: ({ title, requester }) => `Request submitted: ${title || 'Untitled'}\nRequester: ${requester || 'Unknown'}`,
  },
  request_approved: {
    subject: '[Kinetic Vault] Request approved',
    text: ({ title, actor }) => `Request approved: ${title || 'Untitled'}\nApproved by: ${actor || 'Unknown'}`,
  },
  request_rejected: {
    subject: '[Kinetic Vault] Request rejected',
    text: ({ title, reason }) => `Request rejected: ${title || 'Untitled'}\nReason: ${reason || 'N/A'}`,
  },
  onboarding_completed: {
    subject: '[Kinetic Vault] Onboarding completed',
    text: ({ fullName, email }) => `Onboarding completed for ${fullName || email || 'employee'}.`,
  },
  offboarding_completed: {
    subject: '[Kinetic Vault] Offboarding completed',
    text: ({ fullName, email }) => `Offboarding completed for ${fullName || email || 'employee'}.`,
  },
  maintenance_due: {
    subject: '[Kinetic Vault] Maintenance due',
    text: ({ assetName, dueDate }) => `Maintenance is due for ${assetName || 'asset'}${dueDate ? ` on ${dueDate}` : ''}.`,
  },
  low_stock: {
    subject: '[Kinetic Vault] Low stock alert',
    text: ({ itemName, quantity }) => `Low stock alert for ${itemName || 'item'}${quantity !== undefined ? `: ${quantity}` : ''}.`,
  },
  license_expiry: {
    subject: '[Kinetic Vault] License expiry alert',
    text: ({ softwareName, expiryDate }) => `License expiry alert for ${softwareName || 'software'}${expiryDate ? ` on ${expiryDate}` : ''}.`,
  },
});

function renderTemplate(templateKey, data = {}) {
  const template = NOTIFICATION_TEMPLATES[templateKey];
  if (!template) {
    throw new Error(`Unknown notification template: ${templateKey}`);
  }

  return {
    subject: typeof template.subject === 'function' ? template.subject(data) : template.subject,
    text: template.text(data),
  };
}

async function getEmailConfig(conn = db) {
  try {
    const config = await conn('system_email_config').first();
    return config || null;
  } catch {
    return null;
  }
}

async function createTransport(conn = db) {
  const config = await getEmailConfig(conn);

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

  return {
    _isConsoleMode: true,
    sendMail: async (opts) => {
      console.log('\n[EMAIL - CONSOLE MODE - SMTP not configured]');
      console.log(`  To:      ${opts.to}`);
      console.log(`  Subject: ${opts.subject}`);
      console.log(`  Text:    ${(opts.text || '').slice(0, 120)}...`);
      console.log('  Configure SMTP in Settings > Automation to send real emails.\n');
      return { messageId: `console-${Date.now()}`, consoleMode: true };
    },
  };
}

async function getEolRecipients(conn = db) {
  try {
    return conn('email_recipients')
      .select('email', 'name')
      .where({ is_active: true, notify_eol: true });
  } catch {
    return [];
  }
}

async function createDeliveryLog(conn, {
  channel = 'email',
  templateKey,
  recipient,
  subject,
  payload = {},
  factoryId = null,
  createdBy = null,
}) {
  try {
    const [row] = await conn('notification_delivery_log').insert({
      channel,
      template_key: templateKey || null,
      recipient,
      subject,
      status: 'pending',
      attempts: 0,
      payload,
      factory_id: factoryId,
      created_by: createdBy,
      created_at: new Date(),
      updated_at: new Date(),
    }).returning('*');
    return row;
  } catch (err) {
    // Delivery logging must not block the business action that triggered email.
    console.error('Notification delivery log create failed:', err.message);
    return null;
  }
}

async function updateDeliveryLog(conn, id, updates) {
  if (!id) return null;

  try {
    const [row] = await conn('notification_delivery_log')
      .where({ id })
      .update({ ...updates, updated_at: new Date() })
      .returning('*');
    return row;
  } catch (err) {
    console.error('Notification delivery log update failed:', err.message);
    return null;
  }
}

async function sendMailWithLog({
  mailOptions,
  templateKey,
  factoryId = null,
  createdBy = null,
  conn = db,
}) {
  const recipient = Array.isArray(mailOptions.to) ? mailOptions.to.join(', ') : String(mailOptions.to || '');
  const log = await createDeliveryLog(conn, {
    templateKey,
    recipient,
    subject: mailOptions.subject,
    payload: mailOptions,
    factoryId,
    createdBy,
  });

  const transport = await createTransport(conn);

  try {
    const result = await transport.sendMail(mailOptions);
    await updateDeliveryLog(conn, log?.id, {
      status: 'sent',
      attempts: (log?.attempts || 0) + 1,
      provider_message_id: result?.messageId || null,
      error_message: null,
      sent_at: new Date(),
    });
    return { ...result, consoleMode: transport._isConsoleMode, deliveryLogId: log?.id || null };
  } catch (err) {
    await updateDeliveryLog(conn, log?.id, {
      status: 'failed',
      attempts: (log?.attempts || 0) + 1,
      error_message: err.message,
    });
    throw err;
  }
}

async function sendTemplatedEmail({
  templateKey,
  to,
  data = {},
  factoryId = null,
  createdBy = null,
  conn = db,
}) {
  const rendered = renderTemplate(templateKey, data);
  const config = await getEmailConfig(conn);
  const fromAddr = config?.smtp_from || '"The Kinetic Vault" <no-reply@vault.local>';

  return sendMailWithLog({
    templateKey,
    factoryId,
    createdBy,
    conn,
    mailOptions: {
      from: fromAddr,
      to,
      subject: rendered.subject,
      text: rendered.text,
    },
  });
}

function buildEolEmailHtml({ assets, threshold, generatedAt }) {
  const rows = assets.map(a => `
    <tr>
      <td style="padding:8px 12px;border-bottom:1px solid #2a2a3e;">${a.asset_tag || '-'}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #2a2a3e;">${a.name}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #2a2a3e;">${a.category || '-'}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #2a2a3e;">${a.department || '-'}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #2a2a3e;color:#f87171;">
        ${a.days_until_eol < 0 ? `Expired ${Math.abs(a.days_until_eol)}d ago` : `${a.days_until_eol}d remaining`}
      </td>
      <td style="padding:8px 12px;border-bottom:1px solid #2a2a3e;">
        ${a.eol_date ? new Date(a.eol_date).toLocaleDateString('vi-VN') : '-'}
      </td>
    </tr>
  `).join('');

  return `
<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#0f0f1a;font-family:Arial,sans-serif;color:#e2e8f0;">
  <div style="max-width:800px;margin:32px auto;background:#1a1a2e;border-radius:12px;overflow:hidden;border:1px solid #2a2a3e;">
    <div style="background:#3730a3;padding:32px;">
      <h1 style="margin:0;font-size:22px;color:#fff;">The Kinetic Vault</h1>
      <p style="margin:4px 0 0;color:rgba(255,255,255,0.8);font-size:14px;">Enterprise IT Asset Management</p>
    </div>
    <div style="background:#3b1f1f;border-left:4px solid #f87171;padding:16px 32px;">
      <strong style="color:#f87171;font-size:16px;">End-of-Life Alert</strong>
      <p style="margin:4px 0 0;color:#fca5a5;font-size:14px;">
        ${assets.length} asset(s) approaching or past end-of-life within ${threshold} days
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
    </div>
    <div style="background:#0f0f1a;padding:20px 32px;text-align:center;">
      <p style="margin:0;color:#475569;font-size:12px;">The Kinetic Vault automated notification. Do not reply.</p>
    </div>
  </div>
</body></html>`;
}

async function sendEolAlert({ recipients, assets, threshold }) {
  const config = await getEmailConfig();
  const fromAddr = config?.smtp_from || '"The Kinetic Vault" <no-reply@vault.local>';
  const generatedAt = new Date().toISOString();
  const toList = Array.isArray(recipients)
    ? recipients.map(r => (typeof r === 'string' ? r : `"${r.name}" <${r.email}>`)).join(', ')
    : recipients;

  return sendMailWithLog({
    templateKey: 'eol_alert',
    mailOptions: {
    from: fromAddr,
    to: toList,
    subject: `[Kinetic Vault] EOL Alert - ${assets.length} asset(s) require attention`,
    text: `EOL Alert: ${assets.length} assets require attention.\n\n${assets.map(a => `- ${a.name} (${a.asset_tag || 'no tag'}) - EOL: ${a.eol_date || 'N/A'}`).join('\n')}`,
    html: buildEolEmailHtml({ assets, threshold, generatedAt }),
    },
  });
}

async function sendTestEmail({ to }) {
  const config = await getEmailConfig();
  const fromAddr = config?.smtp_from || '"The Kinetic Vault" <no-reply@vault.local>';

  return sendMailWithLog({
    templateKey: 'test_email',
    mailOptions: {
      from: fromAddr,
      to,
      subject: '[Kinetic Vault] Test Email - SMTP Configuration Working',
      text: `This is a test email from The Kinetic Vault.\n\nSMTP is configured correctly.\n\nTimestamp: ${new Date().toISOString()}`,
      html: `
      <div style="font-family:Arial,sans-serif;max-width:500px;margin:32px auto;background:#1a1a2e;border-radius:12px;overflow:hidden;border:1px solid #2a2a3e;color:#e2e8f0;">
        <div style="background:#3730a3;padding:24px;">
          <h2 style="margin:0;color:#fff;">The Kinetic Vault</h2>
        </div>
        <div style="padding:24px;">
          <div style="background:rgba(16,185,129,0.15);border:1px solid rgba(16,185,129,0.4);border-radius:8px;padding:16px;margin-bottom:20px;">
            <p style="margin:0;color:#10b981;font-weight:600;">SMTP configuration is working.</p>
          </div>
          <p style="color:#94a3b8;font-size:14px;">This test email confirms your SMTP settings are correct.</p>
          <p style="color:#475569;font-size:12px;">Timestamp: ${new Date().toLocaleString('vi-VN')}</p>
        </div>
      </div>`,
    },
  });
}

async function retryFailedNotifications({ limit = 10, maxAttempts = 3, conn = db } = {}) {
  const rows = await conn('notification_delivery_log')
    .where({ channel: 'email', status: 'failed' })
    .where('attempts', '<', maxAttempts)
    .orderBy('updated_at', 'asc')
    .limit(limit);

  const results = [];
  for (const row of rows) {
    await updateDeliveryLog(conn, row.id, { status: 'retrying' });
    const transport = await createTransport(conn);

    try {
      const result = await transport.sendMail(row.payload || {});
      await updateDeliveryLog(conn, row.id, {
        status: 'sent',
        attempts: row.attempts + 1,
        provider_message_id: result?.messageId || null,
        error_message: null,
        sent_at: new Date(),
      });
      results.push({ id: row.id, status: 'sent' });
    } catch (err) {
      await updateDeliveryLog(conn, row.id, {
        status: 'failed',
        attempts: row.attempts + 1,
        error_message: err.message,
      });
      results.push({ id: row.id, status: 'failed', error: err.message });
    }
  }

  return results;
}

module.exports = {
  buildEolEmailHtml,
  createTransport,
  createDeliveryLog,
  getEmailConfig,
  getEolRecipients,
  NOTIFICATION_TEMPLATES,
  renderTemplate,
  retryFailedNotifications,
  sendEolAlert,
  sendMailWithLog,
  sendTemplatedEmail,
  sendTestEmail,
  updateDeliveryLog,
};
