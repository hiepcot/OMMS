let cron;
try {
  cron = require('node-cron');
} catch {
  cron = null;
}

const { runDueSchedules } = require('../modules/reporting/reporting.service');

let task = null;

function initReportSchedulesCron() {
  if (!cron || task) return task;

  task = cron.schedule('0 * * * *', async () => {
    try {
      const results = await runDueSchedules({ limit: 10 });
      if (results.length) {
        console.log(`[report-schedules] processed ${results.length} scheduled report(s)`);
      }
    } catch (err) {
      console.error('[report-schedules] failed:', err.message);
    }
  });

  return task;
}

module.exports = {
  initReportSchedulesCron,
};
