/**
 * EOL Cron Job — The Kinetic Vault v2.0
 * Phase 3: Automation
 *
 * Runs daily at 08:00 (or configured time) to:
 * 1. Scan assets approaching End-of-Life
 * 2. Send email alerts to SuperAdmin users
 * 3. Log scan to audit_logs
 *
 * Configurable via .env:
 *   EOL_THRESHOLD_DAYS  — days before EOL to start alerting (default: 60)
 *   EOL_CRON_SCHEDULE   — cron expression (default: '0 8 * * *' = 8am daily)
 */

const cron = require('node-cron');
const db = require('../config/database');
const { sendEolAlert, getEolRecipients } = require('../services/email.service');

const EOL_THRESHOLD_DAYS = parseInt(process.env.EOL_THRESHOLD_DAYS) || 60;
const CRON_SCHEDULE = process.env.EOL_CRON_SCHEDULE || '0 8 * * *';
const DECOMMISSION_RETENTION_YEARS = parseInt(process.env.DECOMMISSION_RETENTION_YEARS) || 10;

// ─── Core EOL Scanner ──────────────────────────────────────────
async function runEolScan() {
  console.log(`\n🔄 [EOL Cron] Running End-of-Life scan (threshold: ${EOL_THRESHOLD_DAYS} days)...`);
  const startTime = Date.now();

  try {
    // Query assets approaching or past EOL
    const eolAssets = await db('assets as a')
      .select(
        'a.id',
        'a.name',
        'a.asset_tag',
        'a.current_status',
        'a.start_using_date',
        'ac.name as category',
        'ac.default_eol_years',
        'd.name as department',
        'f.name as factory_name',
        db.raw(`
          (a.start_using_date + (ac.default_eol_years || ' years')::interval)::date AS eol_date
        `),
        db.raw(`
          EXTRACT(day FROM (a.start_using_date + (ac.default_eol_years || ' years')::interval) - NOW())::int AS days_until_eol
        `),
      )
      .leftJoin('asset_categories as ac', 'a.category_id', 'ac.id')
      .leftJoin('departments as d', 'a.department_id', 'd.id')
      .leftJoin('factories as f', 'a.factory_id', 'f.id')
      .whereNull('a.deleted_at')
      .where('a.current_status', '!=', 'Decommissioned')
      .whereNotNull('a.start_using_date')
      .whereNotNull('ac.default_eol_years')
      .whereRaw(`
        (a.start_using_date + (ac.default_eol_years || ' years')::interval) <= NOW() + interval '${EOL_THRESHOLD_DAYS} days'
      `)
      .orderBy('days_until_eol', 'asc');

    const expiredCount = eolAssets.filter(a => a.days_until_eol < 0).length;
    const warningCount = eolAssets.filter(a => a.days_until_eol >= 0).length;

    console.log(`  📊 Found: ${eolAssets.length} assets (${expiredCount} expired, ${warningCount} warning)`);

    if (eolAssets.length > 0) {
      // Get recipients from DB email_recipients table (notify_eol = true)
      let recipients = await getEolRecipients();

      // Fallback: SuperAdmin emails if no recipients configured
      if (recipients.length === 0) {
        const admins = await db('users')
          .select('email', 'name')
          .where({ role: 'SuperAdmin', is_active: true })
          .whereNotNull('email');
        recipients = admins;
      }

      if (recipients.length > 0) {
        const recipientEmails = recipients.map(r => r.email || r).join(', ');
        console.log(`  📧 Sending alert to ${recipients.length} recipient(s): ${recipientEmails}`);

        await sendEolAlert({
          recipients,
          assets: eolAssets,
          threshold: EOL_THRESHOLD_DAYS,
        });

        console.log(`  ✅ Email sent successfully`);
      } else {
        console.log(`  ⚠️  No active SuperAdmin accounts found to notify`);
      }

      // Write to audit log
      await db('audit_logs').insert({
        action: 'EOL_SCAN',
        entity_type: 'system',
        new_values: JSON.stringify({
          scan_time: new Date().toISOString(),
          threshold_days: EOL_THRESHOLD_DAYS,
          total_flagged: eolAssets.length,
          expired: expiredCount,
          warning: warningCount,
          notified: recipients?.length || 0,
          assets: eolAssets.slice(0, 20).map(a => ({
            id: a.id,
            name: a.name,
            asset_tag: a.asset_tag,
            days_until_eol: a.days_until_eol,
          })),
        }),
      });
    } else {
      console.log(`  ✅ No assets approaching EOL within ${EOL_THRESHOLD_DAYS} days`);
    }

    const elapsed = Date.now() - startTime;
    console.log(`  ⏱️  Scan completed in ${elapsed}ms\n`);

    return { count: eolAssets.length, expiredCount, warningCount };
  } catch (err) {
    console.error(`  ❌ EOL cron error:`, err.message);

    // Try to write error to audit log
    try {
      await db('audit_logs').insert({
        action: 'EOL_SCAN_ERROR',
        entity_type: 'system',
        new_values: JSON.stringify({ error: err.message, time: new Date().toISOString() }),
      });
    } catch { /* silently ignore audit failure */ }

    return { error: err.message };
  }
}

// ─── Initialize Scheduled Job ───────────────────────────────────
function initCronJobs() {
  if (!cron.validate(CRON_SCHEDULE)) {
    console.error(`❌ Invalid cron schedule: "${CRON_SCHEDULE}". Using default '0 8 * * *'`);
  }

  const schedule = cron.validate(CRON_SCHEDULE) ? CRON_SCHEDULE : '0 8 * * *';

  cron.schedule(schedule, async () => {
    await runEolScan();
    await purgeDecommissioned();
  });

  console.log(`⏰ EOL Cron job initialized [schedule: "${schedule}", threshold: ${EOL_THRESHOLD_DAYS}d, decommission retention: ${DECOMMISSION_RETENTION_YEARS}y]`);
}

// ─── Auto-Purge Decommissioned Assets (10-year retention) ───────
async function purgeDecommissioned() {
  console.log(`\n🗑️  [Decommission Purge] Scanning for assets decommissioned > ${DECOMMISSION_RETENTION_YEARS} years ago...`);
  try {
    const cutoffDate = new Date();
    cutoffDate.setFullYear(cutoffDate.getFullYear() - DECOMMISSION_RETENTION_YEARS);

    const toDelete = await db('assets')
      .where('current_status', 'Decommissioned')
      .whereNotNull('deleted_at')
      .where('deleted_at', '<', cutoffDate)
      .select('id', 'name', 'asset_tag', 'deleted_at');

    if (toDelete.length === 0) {
      console.log(`  ✅ No decommissioned assets past ${DECOMMISSION_RETENTION_YEARS}-year retention`);
      return { purged: 0 };
    }

    console.log(`  🗑️  Found ${toDelete.length} asset(s) to permanently purge`);

    // Permanently delete
    const ids = toDelete.map(a => a.id);
    await db('assets').whereIn('id', ids).del();

    // Audit log
    await db('audit_logs').insert({
      action: 'AUTO_PURGE',
      entity_type: 'system',
      new_values: JSON.stringify({
        purge_time: new Date().toISOString(),
        retention_years: DECOMMISSION_RETENTION_YEARS,
        purged_count: toDelete.length,
        assets: toDelete.map(a => ({ id: a.id, name: a.name, asset_tag: a.asset_tag, deleted_at: a.deleted_at })),
      }),
    });

    console.log(`  ✅ Purged ${toDelete.length} asset(s) permanently`);
    return { purged: toDelete.length };
  } catch (err) {
    console.error(`  ❌ Purge error:`, err.message);
    return { error: err.message };
  }
}

// ─── Manual Trigger (for testing & API endpoint) ────────────────
async function triggerEolScanNow() {
  return runEolScan();
}

module.exports = { initCronJobs, triggerEolScanNow };
