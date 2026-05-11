require('dotenv').config();
const fs   = require('fs');
const path = require('path');

function splitSql(sql) {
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

  // Run ONLY the combined fix migration
  const migrationsToRun = ['015_combined_fix.sql'];

  for (const filename of migrationsToRun) {
    console.log(`\n▶ Running ${filename}...`);
    const filepath = path.join(__dirname, 'migrations', filename);
    if (!fs.existsSync(filepath)) {
      console.log(`  ⏭ File not found: ${filename}`);
      continue;
    }
    const sql = fs.readFileSync(filepath, 'utf8');
    const statements = splitSql(sql);

    let ok = 0, skip = 0, fail = 0;
    for (const stmt of statements) {
      try {
        await db.raw(stmt);
        console.log('  ✓', stmt.substring(0, 90).replace(/\n/g, ' '));
        ok++;
      } catch (err) {
        if (
          err.message.includes('already exists') ||
          err.message.includes('duplicate column') ||
          err.message.includes('duplicate key')
        ) {
          console.log('  ⚠ Skip:', stmt.substring(0, 60).replace(/\n/g, ' '));
          skip++;
        } else {
          console.error('  ✗', err.message);
          console.error('    →', stmt.substring(0, 100).replace(/\n/g, ' '));
          fail++;
        }
      }
    }
    console.log(`\n✅ ${filename}: ${ok} OK, ${skip} skipped, ${fail} failed`);
  }

  await db.destroy();
  console.log('\n🎉 Done!');
}

main();
