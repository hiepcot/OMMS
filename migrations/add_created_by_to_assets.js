/**
 * Migration: Add created_by column to assets table
 * Run: node migrations/add_created_by_to_assets.js
 */
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const db = require('../src/config/database');

async function run() {
  try {
    console.log('🔍 Checking assets table schema...');

    // Check if column already exists
    const hasCol = await db.schema.hasColumn('assets', 'created_by');
    if (hasCol) {
      console.log('✅ Column "created_by" already exists in assets table. Nothing to do.');
      await db.destroy();
      return;
    }

    console.log('➕ Adding "created_by" column to assets...');
    await db.schema.alterTable('assets', (table) => {
      table.uuid('created_by').nullable();
    });

    console.log('✅ Migration complete: assets.created_by column added successfully.');
  } catch (err) {
    console.error('❌ Migration failed:', err.message);
    process.exit(1);
  } finally {
    await db.destroy();
  }
}

run();
