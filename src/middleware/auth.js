const auth = require('../core/auth');

auth.assertJwtSecret();

module.exports = auth;
