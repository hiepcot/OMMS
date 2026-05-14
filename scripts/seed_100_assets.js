/**
 * Seed Script: 100 Factory Assets for Testing
 * Run: node scripts/seed_100_assets.js
 */
require('dotenv').config();
const db = require('../src/config/database');

const categories = ['Laptop', 'Desktop PC', 'Server', 'Network Switch', 'Mobile Phone', 'CCTV Camera', 'Printer', 'Sewing Machine', 'Access Point', 'UPS'];
const catPrefixes = { 'Laptop':'LT', 'Desktop PC':'PC', 'Server':'SRV', 'Network Switch':'SW', 'Mobile Phone':'MB', 'CCTV Camera':'CAM', 'Printer':'PRT', 'Sewing Machine':'SEW', 'Access Point':'AP', 'UPS':'UPS' };
const catEol     = { 'Laptop':5, 'Desktop PC':6, 'Server':7, 'Network Switch':8, 'Mobile Phone':3, 'CCTV Camera':5, 'Printer':5, 'Sewing Machine':10, 'Access Point':6, 'UPS':5 };
const catCost    = { 'Laptop':[800,4500], 'Desktop PC':[600,2000], 'Server':[3000,25000], 'Network Switch':[500,8000], 'Mobile Phone':[500,1500], 'CCTV Camera':[150,800], 'Printer':[300,2000], 'Sewing Machine':[2000,15000], 'Access Point':[200,1500], 'UPS':[300,2000] };
const assetNames = {
  'Laptop':          ['MacBook Pro 16"', 'Dell XPS 15', 'HP EliteBook 840', 'Lenovo ThinkPad X1', 'ASUS ZenBook 14'],
  'Desktop PC':      ['Dell OptiPlex 7090', 'HP EliteDesk 800', 'Lenovo ThinkCentre M90', 'ASUS ExpertCenter'],
  'Server':          ['Dell PowerEdge R750', 'HP ProLiant DL380', 'Lenovo ThinkSystem SR650'],
  'Network Switch':  ['Cisco Catalyst 9300', 'HP Aruba 2930F', 'Cisco SG350-28P'],
  'Mobile Phone':    ['iPhone 15 Pro', 'Samsung Galaxy S24', 'Xiaomi 14'],
  'CCTV Camera':     ['Hikvision DS-2CD2143G2', 'Dahua IPC-HFW2849S', 'Axis P3245-V'],
  'Printer':         ['HP LaserJet Pro M428', 'Canon imageCLASS MF445', 'Brother MFC-L8900CDW'],
  'Sewing Machine':  ['Juki DDL-900C', 'Brother DB2-B737', 'Pegasus M732', 'Yamato VC2700'],
  'Access Point':    ['Cisco Aironet 4800', 'Aruba AP-535', 'Ubiquiti UniFi U6 Pro'],
  'UPS':             ['APC Smart-UPS 1500VA', 'CyberPower CP1350EPFCLCD', 'Eaton 5PX 1500i'],
};
const statuses = ['Active', 'Active', 'Active', 'Active', 'In Storage', 'Maintenance', 'Wait Scrap'];

// Consumable items for Warehouse
const consumables = [
  { name: 'Sewing Thread - White', unit: 'ROLL', min: 50, max: 500, reorder: 100, cost: 5, type: 'consumable' },
  { name: 'Sewing Thread - Black', unit: 'ROLL', min: 50, max: 500, reorder: 100, cost: 5, type: 'consumable' },
  { name: 'Sewing Needle Size 14', unit: 'BOX', min: 10, max: 100, reorder: 20, cost: 3, type: 'consumable' },
  { name: 'Printer Ink Cartridge Black', unit: 'PCS', min: 5, max: 30, reorder: 8, cost: 25, type: 'spare_part' },
  { name: 'Printer Ink Cartridge Color', unit: 'PCS', min: 3, max: 20, reorder: 5, cost: 30, type: 'spare_part' },
  { name: 'UPS Battery 12V', unit: 'PCS', min: 2, max: 20, reorder: 4, cost: 45, type: 'spare_part' },
  { name: 'Network Cable CAT6 - 1m', unit: 'PCS', min: 20, max: 200, reorder: 50, cost: 2, type: 'consumable' },
  { name: 'Network Cable CAT6 - 3m', unit: 'PCS', min: 10, max: 100, reorder: 20, cost: 4, type: 'consumable' },
  { name: 'Cleaning Cloth Microfiber', unit: 'PCS', min: 20, max: 200, reorder: 40, cost: 1, type: 'consumable' },
  { name: 'Thermal Paste Arctic MX-4', unit: 'PCS', min: 5, max: 30, reorder: 10, cost: 8, type: 'consumable' },
  { name: 'Machine Oil Lubricant 1L', unit: 'BOTTLE', min: 5, max: 50, reorder: 10, cost: 12, type: 'consumable' },
  { name: 'Sewing Machine Belt', unit: 'PCS', min: 5, max: 40, reorder: 10, cost: 8, type: 'spare_part' },
  { name: 'HDMI Cable 2m', unit: 'PCS', min: 5, max: 50, reorder: 10, cost: 6, type: 'consumable' },
  { name: 'Power Strip 6-outlet', unit: 'PCS', min: 3, max: 30, reorder: 5, cost: 15, type: 'tool' },
  { name: 'Zip Ties 20cm', unit: 'BAG', min: 10, max: 100, reorder: 20, cost: 2, type: 'consumable' },
];

function rand(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function randDate(y1, y2) {
  const y = y1 + Math.floor(Math.random() * (y2 - y1 + 1));
  const m = Math.floor(Math.random() * 12);
  const d = Math.floor(Math.random() * 28) + 1;
  return new Date(y, m, d).toISOString().split('T')[0];
}
function randCost(min, max) { return parseFloat((Math.random() * (max - min) + min).toFixed(2)); }

async function seed() {
  console.log('\n🌱 Kinetic Vault — Seed Script v2\n');

  try {
    const dbCats = await db('asset_categories').select('id', 'name');
    const dbDepts = await db('departments').select('id', 'name');
    const dbLocs = await db('locations').select('id', 'name');

    if (!dbCats.length) { console.error('❌ No categories found. Run migrations first!'); process.exit(1); }
    if (!dbDepts.length) { console.error('❌ No departments found. Run migrations first!'); process.exit(1); }

    // ── Part 1: 80 IT/Factory Assets ─────────────────────────
    console.log('📦 Creating 80 IT/Factory assets...');
    let count = 0;
    const assets = [];

    for (let i = 1; i <= 80; i++) {
      const catName = rand(categories);
      const catDb = dbCats.find(c => c.name === catName) || rand(dbCats);
      const dept = rand(dbDepts);
      const loc = dbLocs.length ? rand(dbLocs) : null;
      const year = 2018 + Math.floor(Math.random() * 7);
      const prefix = catPrefixes[catName] || 'ITM';
      const tag = `${prefix}-${year}-${String(i).padStart(3, '0')}`;
      const nameList = assetNames[catName] || ['Device'];

      assets.push({
        asset_tag: tag,
        name: `${rand(nameList)} #${i}`,
        category_id: catDb.id,
        department_id: dept.id,
        location_id: loc?.id || null,
        current_status: rand(statuses),
        purchase_cost: randCost(...(catCost[catName] || [200, 2000])),
        start_using_date: randDate(year, year),
        warranty_expires: randDate(year + 1, year + 3),
        item_type: 'asset',
        unit: 'PCS',
        quantity_on_hand: 1,
        useful_life_years: catEol[catName] || 5,
        salvage_value: 0,
        notes: `Seeded asset #${i}`,
        created_at: new Date(),
        updated_at: new Date(),
      });
    }

    // Batch insert assets
    for (let i = 0; i < assets.length; i += 10) {
      await db('assets').insert(assets.slice(i, i + 10)).onConflict('asset_tag').ignore();
      count += Math.min(10, assets.length - i);
      process.stdout.write(`  ✅ ${count}/80 assets\r`);
    }
    console.log(`\n  ✅ 80 assets created`);

    // ── Part 2: 20 Consumables/Spare Parts for Warehouse ─────
    console.log('\n📦 Creating 20 consumables/spare parts for Warehouse...');
    const catIt = dbCats.find(c => c.name?.toLowerCase().includes('consumable')) || rand(dbCats);
    let wCount = 0;

    for (let i = 0; i < consumables.length; i++) {
      const item = consumables[i];
      const dept = rand(dbDepts);
      const loc = dbLocs.length ? rand(dbLocs) : null;
      const qty = item.min + Math.floor(Math.random() * (item.max - item.min));
      const tag = `CONS-${String(i + 1).padStart(3, '0')}`;

      await db('assets').insert({
        asset_tag: tag,
        name: item.name,
        category_id: catIt.id,
        department_id: dept.id,
        location_id: loc?.id || null,
        current_status: 'Active',
        purchase_cost: item.cost,
        item_type: item.type,
        unit: item.unit,
        quantity_on_hand: qty,
        min_stock: item.min,
        max_stock: item.max,
        reorder_point: item.reorder,
        notes: `Factory warehouse item — seeded`,
        created_at: new Date(),
        updated_at: new Date(),
      }).onConflict('asset_tag').ignore();

      wCount++;
      process.stdout.write(`  ✅ ${wCount}/${consumables.length} consumables\r`);
    }

    console.log(`\n  ✅ ${consumables.length} consumables/spare parts created`);
    console.log(`\n🎉 Total seeded: ${count + wCount} items`);
    console.log('   → Go to /inventory to see assets');
    console.log('   → Go to /stock (Warehouse) to see consumables\n');

  } catch (err) {
    console.error('\n❌ Seed error:', err.message);
    if (err.message.includes('item_type') || err.message.includes('quantity_on_hand')) {
      console.error('   Hint: Run `npm run migrate -- 006` first!\n');
    }
  } finally {
    await db.destroy();
    process.exit(0);
  }
}

seed();
