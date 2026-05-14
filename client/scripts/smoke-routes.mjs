import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const src = path.join(root, 'src');

const app = fs.readFileSync(path.join(src, 'App.jsx'), 'utf8');
const api = fs.readFileSync(path.join(src, 'api.js'), 'utf8');

const checks = [
  {
    name: 'login',
    page: 'Login.jsx',
    routes: ['/login'],
    api: ['login:', 'getMe:'],
  },
  {
    name: 'dashboard',
    page: 'Dashboard.jsx',
    routes: ['/dashboard'],
    api: ['getStats:', 'getDistribution:', 'getAlerts:'],
  },
  {
    name: 'assets',
    page: 'Inventory.jsx',
    extraPages: ['AssetDetail.jsx', 'AssetForm.jsx'],
    routes: ['/inventory', '/assets/new', '/assets/:id'],
    api: ['getAssets:', 'getAsset:', 'createAsset:', 'updateAsset:'],
  },
  {
    name: 'stock',
    page: 'Stock.jsx',
    routes: ['/stock'],
    api: ['getStock:', 'receiveStock:', 'issueStock:', 'adjustStock:'],
  },
  {
    name: 'requests',
    page: 'Requests.jsx',
    routes: ['/requests'],
    api: ['getRequests:', 'createRequest:', 'approveRequest:', 'rejectRequest:'],
  },
  {
    name: 'users',
    page: 'Users.jsx',
    routes: ['/users'],
    api: ['getUserList:', 'createUser:', 'updateUser:', 'resetPassword:'],
  },
  {
    name: 'settings',
    page: 'Settings.jsx',
    routes: ['/settings'],
    api: ['getCategories:', 'getDepartments:', 'getLocations:', 'getFactories:'],
  },
];

const failures = [];

function assert(condition, message) {
  if (!condition) failures.push(message);
}

for (const check of checks) {
  const pagePath = path.join(src, 'pages', check.page);
  assert(fs.existsSync(pagePath), `${check.name}: missing page ${check.page}`);
  assert(app.includes(`./pages/${check.page.replace(/\.jsx$/, '')}`), `${check.name}: App.jsx does not import ${check.page}`);

  for (const extraPage of check.extraPages || []) {
    assert(fs.existsSync(path.join(src, 'pages', extraPage)), `${check.name}: missing page ${extraPage}`);
  }

  for (const route of check.routes) {
    assert(app.includes(`path="${route}"`), `${check.name}: missing route ${route}`);
  }

  for (const apiMethod of check.api) {
    assert(api.includes(apiMethod), `${check.name}: missing api method ${apiMethod}`);
  }
}

if (failures.length) {
  console.error('Frontend smoke checks failed:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`Frontend smoke checks passed (${checks.length} areas).`);
