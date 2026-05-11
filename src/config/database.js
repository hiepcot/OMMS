const knex = require('knex');

const db = knex({
  client: 'pg',
  connection: process.env.DATABASE_URL || {
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    user: process.env.DB_USER || 'vault_admin',
    password: process.env.DB_PASSWORD || 'vault_secret_2026',
    database: process.env.DB_NAME || 'vault_inventory',
  },
  pool: { min: 2, max: 10 },
  acquireConnectionTimeout: 10000,
});

// Test connection on startup
db.raw('SELECT 1')
  .then(() => console.log('✅ PostgreSQL connected'))
  .catch((err) => console.error('❌ PostgreSQL connection failed:', err.message));

module.exports = db;
