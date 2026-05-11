const fs = require('fs');
const path = require('path');
const db = require('./database');

async function seed() {
  try {
    const seedPath = path.join(__dirname, '../../migrations/002_seed_data.sql');
    const seedSQL = fs.readFileSync(seedPath, 'utf8');
    await db.raw(seedSQL);
    console.log('✅ Seed data inserted');
  } catch (err) {
    if (err.message.includes('duplicate key') || err.message.includes('already exists')) {
      console.log('⚠️  Seed data already exists, skipping');
    } else {
      console.error('❌ Seed failed:', err.message);
    }
  }
  process.exit(0);
}

seed();
