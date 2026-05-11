const db = require('./src/config/database');
const fs = require('fs');

(async () => {
  const migrations = [
    '016_onboarding_completion.sql',
    '017_staff_roster.sql',
    '018_offboarding.sql',
    '019_budget_forecast.sql',
  ];
  for (const file of migrations) {
    try {
      const sql = fs.readFileSync(`./migrations/${file}`, 'utf8');
      await db.raw(sql);
      console.log(`✅ Applied: ${file}`);
    } catch (e) {
      console.error(`❌ ${file}: ${e.message}`);
    }
  }
  process.exit(0);
})();
