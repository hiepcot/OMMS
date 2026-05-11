require('dotenv').config();
const fs   = require('fs');
const path = require('path');

function splitSql(sql) {
  // Strip single-line comments first, then split on semicolons
  const noComments = sql
    .split('\n')
    .map(line => line.replace(/--.*$/, ''))
    .join('\n');

  return noComments
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0);
}

async function main() {
  let db;
  try {
    db = require('./src/config/database');
    await db.raw('SELECT 1');
    console.log('✅ Database connected');
  } catch (err) {
    console.error('❌ Cannot connect to database:', err.message);
    process.exit(1);
  }

  const migrationsToRun = [
    '010_request_workflow.sql',
    '011_documents_and_employees.sql',
    '012_maintenance.sql',
    '013_fix_department_approver.sql',
    '014_maintenance_upgrade.sql',
  ];

  for (const filename of migrationsToRun) {
    console.log(`\n▶ Running ${filename}...`);
    const filepath = path.join(__dirname, 'migrations', filename);
    if (!fs.existsSync(filepath)) {
      console.log(`  ⏭ File not found, skipping: ${filename}`);
      continue;
    }
    try {
      const sql = fs.readFileSync(filepath, 'utf8');
      const statements = splitSql(sql);

      let ok = 0, skip = 0;
      for (const stmt of statements) {
        try {
          await db.raw(stmt);
          console.log('  ✓', stmt.substring(0, 80).replace(/\n/g, ' '));
          ok++;
        } catch (err) {
          if (
            err.message.includes('already exists') ||
            err.message.includes('duplicate column') ||
            err.message.includes('duplicate key')
          ) {
            console.log('  ⚠ Already exists (skipped):', stmt.substring(0, 60).replace(/\n/g, ' '));
            skip++;
          } else {
            console.error('  ✗ Error:', err.message);
            console.error('    Statement:', stmt.substring(0, 120).replace(/\n/g, ' '));
          }
        }
      }
      console.log(`✅ ${filename} done: ${ok} OK, ${skip} skipped`);
    } catch (err) {
      console.error(`❌ Could not read or run ${filename}:`, err.message);
    }
  }

  await db.destroy();
  console.log('\n🎉 All migrations completed!');
}

main();
