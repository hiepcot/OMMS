// ═══════════════════════════════════════════════════════
// Mock API Routes — Realistic data matching Stitch UI
// Used when PostgreSQL is not available
// Includes RBAC features and custom departments
// ═══════════════════════════════════════════════════════
const router = require('express').Router();
const upload = require('../middleware/upload');
const jwt = require('jsonwebtoken');

const MOCK_JWT_SECRET = process.env.JWT_SECRET || 'kinetic-vault-jwt-secret-key-2026';

// Auth checks for mock mode
function mockAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    req.user = jwt.verify(authHeader.split(' ')[1], MOCK_JWT_SECRET);
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

// ─── Mock Data ──────────────────────────────────────
const departments = [
  { id: 'd1', name: 'Production', manager_name: 'Tran Ngoc A' },
  { id: 'd2', name: 'Logistics', manager_name: 'Le Hoang B' },
  { id: 'd3', name: 'RMQC', manager_name: 'Nguyen Thi C' },
  { id: 'd4', name: 'Admin', manager_name: 'System Admin' },
  { id: 'd5', name: 'Procurement', manager_name: null },
  { id: 'd6', name: 'Finance', manager_name: 'Vo Van E' },
  { id: 'd7', name: 'BOD', manager_name: 'Board Member' },
];

const locations = [
  { id: 'l1', name: 'Main Factory', building: 'Block A', floor: '1' },
  { id: 'l2', name: 'Warehouse 1', building: 'Logistics Center', floor: '1' },
  { id: 'l3', name: 'Lab 1', building: 'QA Block', floor: '2' },
  { id: 'l4', name: 'HQ Office', building: 'Admin Block', floor: '3' },
  { id: 'l5', name: 'Executive Suite', building: 'Admin Block', floor: '5' },
];

const categories = [
  { id: 'c1', name: 'Laptop', icon: 'laptop_mac', default_eol_years: 5 },
  { id: 'c2', name: 'Desktop PC', icon: 'computer', default_eol_years: 6 },
  { id: 'c3', name: 'Server', icon: 'dns', default_eol_years: 7 },
  { id: 'c4', name: 'Network Switch', icon: 'hub', default_eol_years: 8 },
  { id: 'c5', name: 'Access Point', icon: 'wifi', default_eol_years: 6 },
  { id: 'c6', name: 'Mobile Phone', icon: 'smartphone', default_eol_years: 3 },
  { id: 'c7', name: 'CCTV Camera', icon: 'videocam', default_eol_years: 5 },
  { id: 'c8', name: 'Software License', icon: 'description', default_eol_years: 3 },
];

const users = [
  { id: 'u1', name: 'System Admin', email: 'admin@vault.local', role: 'SuperAdmin', department_id: 'd4', department_name: 'Admin', status: 'Active' },
  { id: 'u2', name: 'Tran Ngoc A', email: 'tran.a@vault.local', role: 'Admin', department_id: 'd1', department_name: 'Production', status: 'Active' },
  { id: 'u3', name: 'Le Hoang B', email: 'le.b@vault.local', role: 'User', department_id: 'd2', department_name: 'Logistics', status: 'Active' },
  { id: 'u4', name: 'Vo Van E', email: 'vo.e@vault.local', role: 'Admin', department_id: 'd6', department_name: 'Finance', status: 'Active' },
  { id: 'u5', name: 'Director', email: 'director@vault.local', role: 'SuperAdmin', department_id: 'd7', department_name: 'BOD', status: 'Active' },
];

let assets = [
  {
    id: 'a1', asset_tag: 'LT-2024-001', name: 'MacBook Pro 16" M3 Max',
    category_id: 'c1', category_name: 'Laptop', category_icon: 'laptop_mac',
    assigned_user_id: 'u5', assigned_user_name: 'Director',
    department_id: 'd7', department_name: 'BOD',
    location_id: 'l5', location_name: 'Executive Suite',
    current_status: 'Active', purchase_cost: 3499.00,
    start_using_date: '2024-03-15',
    details: { model: 'MacBook Pro 16', cpu: 'Apple M3 Max', ram: '36GB', year: 2024, serial_number: 'C02X1234ABCD' },
  },
  {
    id: 'a2', asset_tag: 'PC-2023-042', name: 'Dell OptiPlex 7000',
    category_id: 'c2', category_name: 'Desktop PC', category_icon: 'computer',
    assigned_user_id: 'u2', assigned_user_name: 'Tran Ngoc A',
    department_id: 'd1', department_name: 'Production',
    location_id: 'l1', location_name: 'Main Factory',
    current_status: 'Active', purchase_cost: 1200.00,
    start_using_date: '2023-06-20',
    details: { model: 'Dell OptiPlex 7000', cpu: 'Intel i7', ram: '16GB', year: 2023 },
  },
  {
    id: 'a3', asset_tag: 'MB-2024-002', name: 'iPad Pro 11"',
    category_id: 'c6', category_name: 'Mobile Phone', category_icon: 'smartphone',
    assigned_user_id: 'u3', assigned_user_name: 'Le Hoang B',
    department_id: 'd2', department_name: 'Logistics',
    location_id: 'l2', location_name: 'Warehouse 1',
    current_status: 'Active', purchase_cost: 899.00,
    start_using_date: '2024-01-10',
    details: { model: 'iPad Pro 11"', imei: '35890000000', phone_number: null },
  },
  {
    id: 'a4', asset_tag: 'LT-2018-005', name: 'Lenovo ThinkPad T480',
    category_id: 'c1', category_name: 'Laptop', category_icon: 'laptop_mac',
    assigned_user_id: null, assigned_user_name: null,
    department_id: 'd1', department_name: 'Production',
    location_id: 'l1', location_name: 'Main Factory',
    current_status: 'Wait Scrap', purchase_cost: 950.00,
    start_using_date: '2018-04-22',
    details: { model: 'Lenovo ThinkPad T480', cpu: 'Intel i5-8250U', ram: '8GB', year: 2018, serial_number: 'TP480-0093' },
  },
  {
    id: 'a5', asset_tag: 'SW-2021-001', name: 'Cisco Catalyst 9300',
    category_id: 'c4', category_name: 'Network Switch', category_icon: 'hub',
    assigned_user_id: null, assigned_user_name: null,
    department_id: 'd4', department_name: 'Admin',
    location_id: 'l4', location_name: 'HQ Office',
    current_status: 'Active', purchase_cost: 6500.00,
    start_using_date: '2021-02-10',
    details: { model: 'Catalyst 9300', ip_address: '10.0.1.1', poe_ports: 48 },
  },
  {
    id: 'a6', asset_tag: 'LIC-ERP-01', name: 'SAP ERP License',
    category_id: 'c8', category_name: 'Software License', category_icon: 'description',
    assigned_user_id: null, assigned_user_name: null,
    department_id: 'd6', department_name: 'Finance',
    location_id: null, location_name: null,
    current_status: 'Active', purchase_cost: 25000.00,
    start_using_date: '2023-01-01',
    details: { vendor: 'SAP', license_key: 'VOL-ENT-8823', seats: 100 },
  },
];

let requests = [
  {
    id: 'r1', requested_by: 'u2', requested_by_name: 'Tran Ngoc A',
    asset_id: null, asset_name: null, asset_tag: null,
    type: 'New Equipment', priority: 'High',
    title: 'Testing PC for Line B',
    description: 'We need an additional QC PC for production line B.',
    status: 'New', assigned_to: null, assigned_to_name: null,
    created_at: '2026-04-18T09:00:00Z',
    department_id: 'd1'
  },
  {
    id: 'r2', requested_by: 'u3', requested_by_name: 'Le Hoang B',
    asset_id: 'a3', asset_name: 'iPad Pro 11"', asset_tag: 'MB-2024-002',
    type: 'Repair', priority: 'Medium',
    title: 'iPad Scanner Issue',
    description: 'Barcode scanner attachment not registering.',
    status: 'In Progress', assigned_to: 'u1', assigned_to_name: 'System Admin',
    created_at: '2026-04-17T11:00:00Z',
    department_id: 'd2'
  },
];

// ─── Filter By Role Helper ──────────────────────────
function filterByRole(items, user) {
  if (user.role === 'SuperAdmin') return items;
  if (user.role === 'Admin') return items.filter(i => i.department_id === user.department_id);
  // User
  return items.filter(i => i.assigned_user_id === user.id || i.requested_by === user.id);
}

// ─── Dashboard Routes ───────────────────────────────
router.get('/dashboard/stats', mockAuth, (req, res) => {
  const visibleAssets = filterByRole(assets, req.user);
  const active = visibleAssets.filter(a => a.current_status === 'Active');
  const totalValue = visibleAssets.reduce((s, a) => s + (a.purchase_cost || 0), 0);

  res.json({
    totalAssets: visibleAssets.length,
    totalValue,
    activePercentage: visibleAssets.length ? ((active.length / visibleAssets.length) * 100).toFixed(1) : 0,
    assetsToReplace: visibleAssets.filter(a => a.current_status === 'Wait Scrap').length,
  });
});

router.get('/dashboard/distribution', mockAuth, (req, res) => {
  const visibleAssets = filterByRole(assets, req.user);
  const deptMap = {};
  visibleAssets.forEach(a => {
    const dept = a.department_name || 'Unassigned';
    deptMap[dept] = (deptMap[dept] || 0) + 1;
  });
  const total = visibleAssets.length;
  const distribution = Object.entries(deptMap).map(([department, count]) => ({
    department, count, percentage: total ? ((count / total) * 100).toFixed(0) : 0,
  })).sort((a, b) => b.count - a.count);

  res.json(distribution);
});

router.get('/dashboard/alerts', mockAuth, (req, res) => {
  const visibleAssets = filterByRole(assets, req.user);
  const now = new Date();
  const eolAssets = visibleAssets.filter(a => {
    if (!a.start_using_date || a.current_status === 'Decommissioned') return false;
    const cat = categories.find(c => c.id === a.category_id);
    const startDate = new Date(a.start_using_date);
    const eolDate = new Date(startDate);
    eolDate.setFullYear(eolDate.getFullYear() + (cat?.default_eol_years || 5));
    return eolDate < now;
  });

  const alerts = [];
  if (eolAssets.length > 0) {
    alerts.push({
      type: 'warning', icon: 'schedule',
      message: `${eolAssets.length} device(s) past End-of-Life: ${eolAssets.map(a => a.name).join(', ')}. Recommend immediate replacement.`,
    });
  }

  const maintAssets = visibleAssets.filter(a => a.current_status === 'Maintenance');
  maintAssets.forEach(a => {
    alerts.push({
      type: 'info', icon: 'build',
      message: `${a.name} (${a.asset_tag}) currently under maintenance.`,
    });
  });

  res.json(alerts);
});

router.get('/dashboard/category-stats', mockAuth, (req, res) => {
  const visibleAssets = filterByRole(assets, req.user);
  const stats = {};
  visibleAssets.forEach(a => {
    if (!stats[a.category_name]) {
      stats[a.category_name] = { category: a.category_name, icon: a.category_icon, count: 0, total_value: 0 };
    }
    stats[a.category_name].count++;
    stats[a.category_name].total_value += a.purchase_cost || 0;
  });
  res.json(Object.values(stats).sort((a, b) => b.count - a.count));
});

// ─── Assets Routes ──────────────────────────────────
router.get('/assets', mockAuth, (req, res) => {
  let filtered = filterByRole(assets, req.user);
  const { search, category_id, status, page = 1, limit = 20 } = req.query;

  if (search) {
    const q = search.toLowerCase();
    filtered = filtered.filter(a =>
      a.name.toLowerCase().includes(q) || (a.asset_tag || '').toLowerCase().includes(q) ||
      JSON.stringify(a.details).toLowerCase().includes(q)
    );
  }
  if (category_id) filtered = filtered.filter(a => a.category_id === category_id);
  if (status && status !== 'All') filtered = filtered.filter(a => a.current_status === status);

  const total = filtered.length;
  const offset = (parseInt(page) - 1) * parseInt(limit);
  const data = filtered.slice(offset, offset + parseInt(limit));

  res.json({
    data,
    pagination: { page: parseInt(page), limit: parseInt(limit), total, totalPages: Math.ceil(total / parseInt(limit)) || 1 },
  });
});

router.get('/assets/:id', mockAuth, (req, res) => {
  const visibleAssets = filterByRole(assets, req.user);
  const asset = visibleAssets.find(a => a.id === req.params.id);
  if (!asset) return res.status(404).json({ error: 'Not found' });
  const cat = categories.find(c => c.id === asset.category_id);
  res.json({ ...asset, schema_template: cat?.schema_template, history: [] });
});

router.post('/assets', mockAuth, (req, res) => {
  // Only SuperAdmin or Admin can create assets
  if (req.user.role === 'User') return res.status(403).json({ error: 'Forbidden' });
  
  const cat = categories.find(c => c.id === req.body.category_id);
  const newAsset = {
    id: 'a' + Date.now(),
    asset_tag: `${(cat?.name || 'AST').substring(0, 2).toUpperCase()}-${new Date().getFullYear()}-${String(assets.length + 1).padStart(3, '0')}`,
    category_name: cat?.name || 'Unknown', category_icon: cat?.icon || 'inventory_2',
    assigned_user_name: users.find(u => u.id === req.body.assigned_user_id)?.name || null,
    department_id: req.user.role === 'Admin' ? req.user.department_id : req.body.department_id,
    department_name: departments.find(d => d.id === (req.user.role === 'Admin' ? req.user.department_id : req.body.department_id))?.name || null,
    location_name: locations.find(l => l.id === req.body.location_id)?.name || null,
    ...req.body,
    details: req.body.details || {},
    created_at: new Date().toISOString(),
  };
  assets.unshift(newAsset);
  res.status(201).json(newAsset);
});

router.put('/assets/:id', mockAuth, (req, res) => {
  const visibleAssets = filterByRole(assets, req.user);
  const idx = assets.findIndex(a => a.id === req.params.id);
  if (idx === -1 || !visibleAssets.find(a => a.id === req.params.id)) return res.status(404).json({ error: 'Not found or permission denied' });
  if (req.user.role === 'User') return res.status(403).json({ error: 'Forbidden' });

  const updated = { ...assets[idx], ...req.body };
  if (req.user.role === 'Admin') {
    updated.department_id = req.user.department_id; // Forced to stay in their dept
  }
  
  if (req.body.category_id) {
    const cat = categories.find(c => c.id === req.body.category_id);
    updated.category_name = cat?.name; updated.category_icon = cat?.icon;
  }
  if (req.body.assigned_user_id) updated.assigned_user_name = users.find(u => u.id === req.body.assigned_user_id)?.name;
  if (updated.department_id) updated.department_name = departments.find(d => d.id === updated.department_id)?.name;
  
  assets[idx] = updated;
  res.json(updated);
});

router.delete('/assets/:id', mockAuth, (req, res) => {
  if (req.user.role === 'Employee') return res.status(403).json({ error: 'Forbidden' });
  const visibleAssets = filterByRole(assets, req.user);
  const idx = assets.findIndex(a => a.id === req.params.id);
  if (idx === -1 || !visibleAssets.find(a => a.id === req.params.id)) return res.status(404).json({ error: 'Not found' });
  
  assets[idx].current_status = 'Decommissioned';
  assets.splice(idx, 1);
  res.json({ message: 'Asset soft-deleted' });
});

// ─── Reference Data ─────────────────────────────────
router.get('/categories', (req, res) => res.json(categories));
router.get('/departments', (req, res) => res.json(departments));
router.get('/locations', (req, res) => res.json(locations));
router.get('/users', mockAuth, (req, res) => res.json({ data: users }));

// ─── Requests ───────────────────────────────────────
router.get('/requests', mockAuth, (req, res) => {
  const visibleRequests = filterByRole(requests, req.user);
  const grouped = {
    new: visibleRequests.filter(r => r.status === 'New'),
    inProgress: visibleRequests.filter(r => r.status === 'In Progress'),
    resolved: visibleRequests.filter(r => r.status === 'Resolved'),
  };
  res.json({ data: visibleRequests, grouped, pagination: { page: 1, limit: 50, total: visibleRequests.length } });
});

router.post('/requests', mockAuth, (req, res) => {
  const newReq = {
    id: 'r' + Date.now(),
    requested_by: req.user.id,
    requested_by_name: req.user.name,
    department_id: req.user.department_id,
    status: 'New', created_at: new Date().toISOString(),
    ...req.body,
  };
  requests.unshift(newReq);
  res.status(201).json(newReq);
});

router.put('/requests/:id', mockAuth, (req, res) => {
  if (req.user.role === 'Employee') return res.status(403).json({ error: 'Employees cannot change status' });
  
  const visibleRequests = filterByRole(requests, req.user);
  const idx = requests.findIndex(r => r.id === req.params.id);
  if (idx === -1 || !visibleRequests.find(r => r.id === req.params.id)) return res.status(404).json({ error: 'Not found' });

  requests[idx] = { ...requests[idx], ...req.body };
  if (req.body.status === 'Resolved') requests[idx].resolved_at = new Date().toISOString();
  if (req.body.status === 'In Progress') {
      requests[idx].assigned_to = req.user.id;
      requests[idx].assigned_to_name = req.user.name;
  }
  res.json(requests[idx]);
});

// ─── Import (Mock) ──────────────────────────────────
router.post('/import/upload', mockAuth, upload.single('file'), (req, res) => {
  if (req.user.role !== 'SuperAdmin') return res.status(403).json({ error: 'Only SuperAdmin can import' });
  res.status(501).json({ error: 'Mock Import not fully implemented for RBAC. Works functionally in Live DB mode.' });
});

// ─── Auth (Mock Login) ──────────────────────────────
router.post('/auth/login', (req, res) => {
  // Quick Mock Login for demo: Look up user by email or pick a default if testing
  const { email } = req.body;
  const user = users.find(u => u.email === email) || users[0]; // fallback to admin
  const token = jwt.sign(
    { id: user.id, name: user.name, role: user.role, department_id: user.department_id },
    MOCK_JWT_SECRET,
    { expiresIn: '1d' }
  );
  res.json({ token, user });
});

router.get('/auth/users', (req, res) => {
  // Returns list of users for the demo login screen
  res.json(users);
});

// ─── Asset History & Transactions (mock) ────────────────
router.get('/assets/:id/history', mockAuth, (req, res) => {
  res.json({ data: [] });
});
router.get('/assets/:id/transactions', mockAuth, (req, res) => {
  res.json({ data: [] });
});
router.post('/assets/:id/checkout', mockAuth, (req, res) => {
  res.json({ message: 'Checkout recorded (mock)' });
});
router.post('/assets/:id/checkin', mockAuth, (req, res) => {
  res.json({ message: 'Checkin recorded (mock)' });
});

// ─── QR Code (mock) ─────────────────────────────────────
router.get('/assets/:id/qr/data', mockAuth, (req, res) => {
  const asset = assets.find(a => a.id === req.params.id);
  if (!asset) return res.status(404).json({ error: 'Not found' });
  // Return a simple placeholder QR SVG
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
    <rect width="200" height="200" fill="#060e20" rx="8"/>
    <rect x="20" y="20" width="60" height="60" fill="none" stroke="#4edea3" stroke-width="6"/>
    <rect x="120" y="20" width="60" height="60" fill="none" stroke="#4edea3" stroke-width="6"/>
    <rect x="20" y="120" width="60" height="60" fill="none" stroke="#4edea3" stroke-width="6"/>
    <rect x="36" y="36" width="28" height="28" fill="#4edea3"/>
    <rect x="136" y="36" width="28" height="28" fill="#4edea3"/>
    <rect x="36" y="136" width="28" height="28" fill="#4edea3"/>
    <text x="100" y="108" font-family="monospace" font-size="9" fill="#4edea3" text-anchor="middle">${asset.asset_tag}</text>
  </svg>`;
  res.json({ id: asset.id, asset_tag: asset.asset_tag, name: asset.name, qr_svg: svg, asset_url: `http://localhost:5173/assets/${asset.id}` });
});
router.get('/assets/:id/qr', mockAuth, (req, res) => {
  res.set('Content-Type', 'image/svg+xml');
  res.send(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#060e20" rx="8"/><text x="100" y="100" font-family="monospace" font-size="10" fill="#4edea3" text-anchor="middle">QR Mock</text></svg>`);
});
router.post('/assets/:id/qr/regenerate', mockAuth, (req, res) => {
  res.json({ message: 'QR regenerated (mock)' });
});

// ─── Bulk (mock) ─────────────────────────────────────────
router.post('/assets/bulk', mockAuth, (req, res) => {
  const { ids = [], action } = req.body;
  if (action === 'delete') {
    ids.forEach(id => {
      const idx = assets.findIndex(a => a.id === id);
      if (idx !== -1) assets.splice(idx, 1);
    });
  } else if (action === 'status_update' && req.body.status) {
    ids.forEach(id => {
      const a = assets.find(a => a.id === id);
      if (a) a.current_status = req.body.status;
    });
  }
  res.json({ affected: ids.length });
});

// ─── Audit Log (mock) ────────────────────────────────────
router.get('/audit', mockAuth, (req, res) => {
  res.json({ data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } });
});
router.get('/audit/export', mockAuth, (req, res) => {
  res.json([]);
});

// ─── Reports (mock) ──────────────────────────────────────
router.get('/reports/by-department', mockAuth, (req, res) => {
  const visibleAssets = filterByRole(assets, req.user);
  const map = {};
  visibleAssets.forEach(a => {
    const d = a.department_name || 'Unassigned';
    if (!map[d]) map[d] = { department: d, count: 0, total_value: 0 };
    map[d].count++;
    map[d].total_value += a.purchase_cost || 0;
  });
  res.json(Object.values(map));
});
router.get('/reports/by-status', mockAuth, (req, res) => {
  const visibleAssets = filterByRole(assets, req.user);
  const map = {};
  visibleAssets.forEach(a => {
    if (!map[a.current_status]) map[a.current_status] = { status: a.current_status, count: 0 };
    map[a.current_status].count++;
  });
  res.json(Object.values(map));
});
router.get('/reports/by-category', mockAuth, (req, res) => {
  const visibleAssets = filterByRole(assets, req.user);
  const map = {};
  visibleAssets.forEach(a => {
    const c = a.category_name || 'Unknown';
    if (!map[c]) map[c] = { category: c, count: 0, total_value: 0 };
    map[c].count++;
    map[c].total_value += a.purchase_cost || 0;
  });
  res.json(Object.values(map));
});
router.get('/reports/eol-forecast', mockAuth, (req, res) => {
  res.json([]);
});
router.get('/reports/cost-summary', mockAuth, (req, res) => {
  const visibleAssets = filterByRole(assets, req.user);
  const total = visibleAssets.reduce((s, a) => s + (a.purchase_cost || 0), 0);
  res.json([{ department: 'All', total_value: total, count: visibleAssets.length }]);
});

// ─── System Status (mock) ────────────────────────────────
router.get('/system/status', mockAuth, (req, res) => {
  res.json({
    database: { connected: false },
    email: { enabled: false, host: null },
    cron: { enabled: true, schedule: '0 8 * * *' },
    uptime: process.uptime(),
    mode: 'mock',
  });
});
router.post('/system/eol-scan', mockAuth, (req, res) => {
  res.json({ message: 'EOL scan triggered (mock)', count: 0 });
});

// ─── Profile (mock) ──────────────────────────────────────
router.get('/profile', mockAuth, (req, res) => {
  const u = users.find(u => u.id === req.user.id) || req.user;
  res.json({ ...u, assets_assigned: assets.filter(a => a.assigned_user_id === req.user.id) });
});
router.put('/profile', mockAuth, (req, res) => {
  const idx = users.findIndex(u => u.id === req.user.id);
  if (idx !== -1 && req.body.name) users[idx].name = req.body.name;
  res.json(users[idx] || req.user);
});
router.put('/profile/password', mockAuth, (req, res) => {
  res.json({ message: 'Password updated (mock)' });
});

// ─── Email Config (mock) ─────────────────────────────────
router.get('/email/config', mockAuth, (req, res) => {
  res.json({ host: null, port: 587, secure: false, user: null, from: null, is_enabled: false });
});
router.put('/email/config', mockAuth, (req, res) => {
  res.json({ message: 'Config saved (mock)' });
});
router.post('/email/config/test', mockAuth, (req, res) => {
  res.json({ message: 'Test email sent (console mock)', consoleMode: true });
});
router.get('/email/recipients', mockAuth, (req, res) => {
  res.json([]);
});
router.post('/email/recipients', mockAuth, (req, res) => {
  res.status(201).json({ id: 'er' + Date.now(), ...req.body });
});
router.put('/email/recipients/:id', mockAuth, (req, res) => {
  res.json({ id: req.params.id, ...req.body });
});
router.delete('/email/recipients/:id', mockAuth, (req, res) => {
  res.json({ message: 'Deleted (mock)' });
});

// ─── Licenses (mock) ─────────────────────────────────────
router.get('/licenses', mockAuth, (req, res) => {
  const licenseAssets = assets.filter(a => a.category_name === 'Software License');
  const now = new Date();
  const enriched = licenseAssets.map(l => {
    const expiry = l.warranty_expires ? new Date(l.warranty_expires) : null;
    const daysUntilExpiry = expiry ? Math.ceil((expiry - now) / (1000 * 60 * 60 * 24)) : null;
    let complianceStatus = 'compliant';
    if (!l.assigned_user_id && !l.department_id) complianceStatus = 'unassigned';
    else if (daysUntilExpiry !== null && daysUntilExpiry < 0) complianceStatus = 'expired';
    else if (daysUntilExpiry !== null && daysUntilExpiry < 30) complianceStatus = 'expiring_soon';
    return { ...l, daysUntilExpiry, complianceStatus };
  });
  const stats = {
    total: enriched.length,
    compliant: enriched.filter(l => l.complianceStatus === 'compliant').length,
    expiringSoon: enriched.filter(l => l.complianceStatus === 'expiring_soon').length,
    expired: enriched.filter(l => l.complianceStatus === 'expired').length,
    unassigned: enriched.filter(l => l.complianceStatus === 'unassigned').length,
  };
  res.json({ data: enriched, stats });
});

router.post('/licenses/sync-repair', mockAuth, (req, res) => {
  res.json({ success: true, message: 'Đã đồng bộ dữ liệu (Mock Mode)', fixed: 1 });
});

router.get('/licenses/summary', mockAuth, (req, res) => {
  const licenseAssets = assets.filter(a => a.category_name === 'Software License');
  const map = {};
  licenseAssets.forEach(l => {
    const d = l.department_name || 'Unassigned';
    if (!map[d]) map[d] = { department: d, total_licenses: 0, assigned: 0, expired: 0, expiring_soon: 0, total_cost: 0 };
    map[d].total_licenses++;
    if (l.assigned_user_id) map[d].assigned++;
    map[d].total_cost += l.purchase_cost || 0;
  });
  res.json(Object.values(map).map(r => ({
    ...r,
    utilization: r.total_licenses > 0 ? ((r.assigned / r.total_licenses) * 100).toFixed(0) : 0,
  })));
});

// ─── Users CRUD (mock) ───────────────────────────────────
router.get('/users/:id', mockAuth, (req, res) => {
  const u = users.find(u => u.id === req.params.id);
  if (!u) return res.status(404).json({ error: 'Not found' });
  res.json({ ...u, assigned_assets_count: assets.filter(a => a.assigned_user_id === req.params.id).length });
});
router.post('/users', mockAuth, (req, res) => {
  if (req.user.role !== 'SuperAdmin') return res.status(403).json({ error: 'Forbidden' });
  const newUser = { id: 'u' + Date.now(), is_active: true, created_at: new Date().toISOString(), ...req.body };
  users.push(newUser);
  res.status(201).json(newUser);
});
router.put('/users/:id', mockAuth, (req, res) => {
  if (req.user.role !== 'SuperAdmin') return res.status(403).json({ error: 'Forbidden' });
  const idx = users.findIndex(u => u.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  users[idx] = { ...users[idx], ...req.body };
  res.json(users[idx]);
});
router.delete('/users/:id', mockAuth, (req, res) => {
  if (req.user.role !== 'SuperAdmin') return res.status(403).json({ error: 'Forbidden' });
  const idx = users.findIndex(u => u.id === req.params.id);
  if (idx !== -1) users[idx].is_active = false;
  res.json({ message: 'User deactivated (mock)' });
});
router.put('/users/:id/reset-password', mockAuth, (req, res) => {
  res.json({ message: 'Password reset to "changeme" (mock)' });
});

// ─── Settings CRUD (mock) ────────────────────────────────
router.post('/categories', mockAuth, (req, res) => {
  const cat = { id: 'c' + Date.now(), ...req.body };
  categories.push(cat);
  res.status(201).json(cat);
});
router.put('/categories/:id', mockAuth, (req, res) => {
  const idx = categories.findIndex(c => c.id === req.params.id);
  if (idx !== -1) categories[idx] = { ...categories[idx], ...req.body };
  res.json(categories[idx] || req.body);
});
router.delete('/categories/:id', mockAuth, (req, res) => {
  const idx = categories.findIndex(c => c.id === req.params.id);
  if (idx !== -1) categories.splice(idx, 1);
  res.json({ message: 'Deleted (mock)' });
});
router.post('/locations', mockAuth, (req, res) => {
  const loc = { id: 'l' + Date.now(), ...req.body };
  locations.push(loc);
  res.status(201).json(loc);
});
router.put('/locations/:id', mockAuth, (req, res) => {
  const idx = locations.findIndex(l => l.id === req.params.id);
  if (idx !== -1) locations[idx] = { ...locations[idx], ...req.body };
  res.json(locations[idx] || req.body);
});
router.delete('/locations/:id', mockAuth, (req, res) => {
  const idx = locations.findIndex(l => l.id === req.params.id);
  if (idx !== -1) locations.splice(idx, 1);
  res.json({ message: 'Deleted (mock)' });
});
router.post('/departments', mockAuth, (req, res) => {
  const dept = { id: 'd' + Date.now(), ...req.body };
  departments.push(dept);
  res.status(201).json(dept);
});
router.put('/departments/:id', mockAuth, (req, res) => {
  const idx = departments.findIndex(d => d.id === req.params.id);
  if (idx !== -1) departments[idx] = { ...departments[idx], ...req.body };
  res.json(departments[idx] || req.body);
});
router.delete('/departments/:id', mockAuth, (req, res) => {
  const idx = departments.findIndex(d => d.id === req.params.id);
  if (idx !== -1) departments.splice(idx, 1);
  res.json({ message: 'Deleted (mock)' });
});

// ─── Dashboard Recent Allocations ────────────────────────
router.get('/dashboard/recent-allocations', mockAuth, (req, res) => {
  res.json([]);
});

// ─── Import mock ─────────────────────────────────────────
router.post('/import/parse', mockAuth, upload.single('file'), (req, res) => {
  res.json({ headers: ['name','asset_tag','category','status'], rows: [], total: 0 });
});
router.post('/import/execute', mockAuth, (req, res) => {
  res.json({ imported: 0, errors: [], message: 'Import not available in mock mode' });
});

// ─── Stock Mock (Phase A) ────────────────────────────────
router.get('/stock', mockAuth, (req, res) => {
  res.json({ data: [], pagination: { total: 0, page: 1, limit: 50, totalPages: 0 } });
});
router.get('/stock/alerts', mockAuth, (req, res) => {
  res.json({ data: [], count: 0 });
});
router.get('/stock/:id/transactions', mockAuth, (req, res) => {
  res.json({ data: [] });
});
router.post('/stock/receive', mockAuth, (req, res) => {
  res.json({ success: true, message: 'Stock received (mock)' });
});
router.post('/stock/issue', mockAuth, (req, res) => {
  res.json({ success: true, message: 'Stock issued (mock)' });
});
router.post('/stock/adjust', mockAuth, (req, res) => {
  res.json({ success: true, message: 'Stock adjusted (mock)' });
});

// ─── AI Routes ───────────────────────────────────────────
router.post('/ai/ocr', mockAuth, upload.single('image'), (req, res) => {
  res.json({ extracted: { name: 'Detected Device', serial_number: 'SN-MOCK-001' } });
});

module.exports = router;
