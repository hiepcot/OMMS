const knex = require('knex')({
  client: 'sqlite3',
  connection: { filename: './src/config/database.sqlite' },
  useNullAsDefault: true
});

async function check() {
  try {
    const counts = await knex('staff_roster')
      .select('factory_id')
      .count('* as count')
      .whereNull('deleted_at')
      .groupBy('factory_id');
    console.log(JSON.stringify(counts, null, 2));
    
    const total = await knex('staff_roster').count('* as count').whereNull('deleted_at').first();
    console.log('Total:', total.count);
  } catch (err) {
    console.error(err);
  } finally {
    await knex.destroy();
  }
}

check();
