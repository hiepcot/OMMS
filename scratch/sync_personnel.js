const db = require('./src/config/database');

async function sync() {
  try {
    // 1. Check Personnel Assets
    const personnelAssets = await db('assets')
      .where('is_personnel', true)
      .whereNull('deleted_at');
    
    console.log(`Found ${personnelAssets.length} Personnel Assets.`);

    // 2. Check Staff Roster
    const staffRoster = await db('staff_roster')
      .whereNull('deleted_at');
    
    console.log(`Found ${staffRoster.length} Staff Roster entries.`);

    if (personnelAssets.length > 0 && staffRoster.length === 0) {
      console.log('Detected mismatch. Syncing Personnel Assets to Staff Roster...');
      
      const toInsert = personnelAssets.map(a => ({
        full_name: a.name,
        email: a.employee_email,
        department_name: a.department_name, // Note: might need join if department_id is used
        position: a.employee_position,
        start_date: a.employee_start_date,
        status: a.current_status || 'Active',
        source: 'sync',
        factory_id: a.factory_id,
        notes: a.notes,
        created_at: a.created_at,
        updated_at: a.updated_at
      }));

      // Need to handle department names (if assets only have department_id)
      // Let's get department names
      const depts = await db('departments').select('id', 'name');
      const deptMap = {};
      depts.forEach(d => deptMap[d.id] = d.name);

      toInsert.forEach(item => {
        const asset = personnelAssets.find(pa => pa.employee_email === item.email);
        if (asset && asset.department_id && !item.department_name) {
          item.department_name = deptMap[asset.department_id];
        }
      });

      // Insert in chunks
      for (let i = 0; i < toInsert.length; i += 50) {
        await db('staff_roster').insert(toInsert.slice(i, i + 50));
      }
      
      console.log('✅ Sync completed.');
    }
  } catch (err) {
    console.error('❌ Sync failed:', err.message);
  } finally {
    await db.destroy();
  }
}

sync();
