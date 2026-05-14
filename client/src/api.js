const API_BASE = import.meta.env.VITE_API_URL || '/api';

function getAuthHeaders() {
  const token = localStorage.getItem('vault_token');
  const factoryId = localStorage.getItem('vault_factory_id');
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (factoryId && factoryId !== 'null' && factoryId !== 'undefined') headers['X-Factory-Id'] = factoryId;
  return headers;
}

async function request(endpoint, options = {}) {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    headers: getAuthHeaders(),
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || 'Request failed');
  }
  return res.json();
}

function unwrapData(response) {
  return response?.success && response.data !== undefined ? response.data : response;
}

export const api = {
  // ─── Auth ───────────────────────────────────────────────
  login: (email, password) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  loginLdap: (username, password) =>
    request('/auth/login/ldap', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  getLdapStatus: () => request('/auth/ldap/status'),
  getMe: () => request('/auth/me'),

  // ─── Dashboard ──────────────────────────────────────────
  getStats: () => request('/dashboard/stats'),
  getDistribution: () => request('/dashboard/distribution'),
  getAlerts: () => request('/dashboard/alerts'),
  getCategoryStats: () => request('/dashboard/category-stats'),

  // ─── Assets ─────────────────────────────────────────────
  getAssets: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/assets${qs ? `?${qs}` : ''}`);
  },
  getAsset: (id) => request(`/assets/${id}`),
  createAsset: (data) =>
    request('/assets', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateAsset: (id, data) =>
    request(`/assets/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteAsset: (id) =>
    request(`/assets/${id}`, { method: 'DELETE' }),
  getDecommissionedAssets: (params = {}) => {
    const qs = new URLSearchParams({ ...params, show_decommissioned: 'true' }).toString();
    return request(`/assets?${qs}`);
  },
  getAssetHistory: (id) => request(`/assets/${id}/history`),

  // ─── Reference Data ────────────────────────────────────
  getCategories: () => request('/categories').then(unwrapData),
  getDepartments: () => request('/departments').then(unwrapData),
  getLocations: () => request('/locations').then(unwrapData),
  getFactories: () => request('/factories'),

  // Item Master
  getItems: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/items${qs ? `?${qs}` : ''}`);
  },
  getItem: (id) => request(`/items/${id}`),
  createItem: (data) =>
    request('/items', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateItem: (id, data) =>
    request(`/items/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteItem: (id) =>
    request(`/items/${id}`, { method: 'DELETE' }),

  // ─── Users ──────────────────────────────────────────────
  getUserList: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/users${qs ? `?${qs}` : ''}`);
  },
  // Alias used by AssetForm
  getUsers: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/users${qs ? `?${qs}` : ''}`);
  },
  getUser: (id) => request(`/users/${id}`),
  createUser: (data) =>
    request('/users', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateUser: (id, data) =>
    request(`/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  // ⚠️ Offboarding Personnel
  offboardPersonnel: (id) =>
    fetch(`${API_BASE}/assets/${id}/offboard`, {
      method: 'POST',
      headers: getAuthHeaders(),
    }).then(async res => {
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(err.error || 'Offboarding failed');
      }
      return res.json();
    }),
  resetPassword: (id) =>
    request(`/users/${id}/reset-password`, { method: 'PUT' }),

  // Employees
  getEmployees: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/employees${qs ? `?${qs}` : ''}`);
  },
  getEmployee: (id) => request(`/employees/${id}`),
  createEmployee: (data) =>
    request('/employees', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateEmployee: (id, data) =>
    request(`/employees/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  transferEmployee: (id, data) =>
    request(`/employees/${id}/transfer`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  deleteEmployee: (id, data = {}) =>
    request(`/employees/${id}`, {
      method: 'DELETE',
      body: JSON.stringify(data),
    }),

  // ─── Profile ────────────────────────────────────────────
  updateProfile: (data) =>
    request('/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  changePassword: (data) =>
    request('/profile/password', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  // ─── Settings CRUD ──────────────────────────────────────
  createSetting: (type, data) =>
    request(`/${type}`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateSetting: (type, id, data) =>
    request(`/${type}/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteSetting: (type, id) =>
    request(`/${type}/${id}`, { method: 'DELETE' }),

  // ─── Requests ──────────────────────────────────────────
  getRequests: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/requests${qs ? `?${qs}` : ''}`);
  },
  getRequest: (id) => request(`/requests/${id}`),
  createRequest: (data) =>
    request('/requests', { method: 'POST', body: JSON.stringify(data) }),
  updateRequest: (id, data) =>
    request(`/requests/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  createRequestWorkOrder: (id, data = {}) =>
    request(`/requests/${id}/work-order`, { method: 'POST', body: JSON.stringify(data) }),
  // Workflow actions
  approveRequest:     (id, note)   => request(`/requests/${id}/approve`,  { method: 'POST', body: JSON.stringify({ note }) }),
  rejectRequest:      (id, reason) => request(`/requests/${id}/reject`,   { method: 'POST', body: JSON.stringify({ reason }) }),
  forwardRequest:     (id, data)   => request(`/requests/${id}/forward`,  { method: 'POST', body: JSON.stringify(data) }),
  resolveRequest:     (id, note)   => request(`/requests/${id}/resolve`,  { method: 'POST', body: JSON.stringify({ note }) }),
  commentRequest:     (id, note)   => request(`/requests/${id}/comment`,  { method: 'POST', body: JSON.stringify({ note }) }),
  getRequestWorkflow: (id)         => request(`/requests/${id}/workflow`),
  // Department approver management
  getDeptUsers:      ()               => request('/departments/users'),
  setDeptApprover:   (deptId, userId) => request(`/departments/${deptId}/approver`, { method: 'PUT', body: JSON.stringify({ user_id: userId }) }),
  clearDeptApprover: (deptId)         => request(`/departments/${deptId}/approver`, { method: 'PUT', body: JSON.stringify({ user_id: null }) }),


  // ─── Import ─────────────────────────────────────────────
  uploadImport: async (file) => {
    const token = localStorage.getItem('vault_token');
    const factoryId = localStorage.getItem('vault_factory_id');
    const formData = new FormData();
    formData.append('file', file);
    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (factoryId) headers['X-Factory-Id'] = factoryId;

    const res = await fetch(`${API_BASE}/import/upload`, {
      method: 'POST',
      headers,
      body: formData,
    });
    if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.error || 'Upload failed'); }
    return res.json();
  },
  // Alias used by ImportWizard
  uploadFile: async (file) => {
    const token = localStorage.getItem('vault_token');
    const factoryId = localStorage.getItem('vault_factory_id');
    const formData = new FormData();
    formData.append('file', file);
    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (factoryId) headers['X-Factory-Id'] = factoryId;

    const res = await fetch(`${API_BASE}/import/upload`, {
      method: 'POST',
      headers,
      body: formData,
    });
    if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.error || 'Upload failed'); }
    return res.json();
  },
  previewImport: (data) =>
    request('/import/preview', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  commitImport: (data) =>
    request('/import/commit', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // ─── Check-in / Check-out ───────────────────────────────
  checkoutAsset: (id, data) =>
    request(`/assets/${id}/checkout`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  checkinAsset: (id, data) =>
    request(`/assets/${id}/checkin`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  transferAsset: (id, data) =>
    request(`/assets/${id}/transfer`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  returnAsset: (id, data = {}) =>
    request(`/assets/${id}/return`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  markAssetLost: (id, data = {}) =>
    request(`/assets/${id}/lost`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  markAssetDamaged: (id, data = {}) =>
    request(`/assets/${id}/damaged`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  confirmAssetHandover: (assetId, assignmentId, data = {}) =>
    request(`/assets/${assetId}/assignments/${assignmentId}/handover`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getAssetTransactions: (id) => request(`/assets/${id}/transactions`),

  // ─── QR Code ────────────────────────────────────────────
  getAssetQrData: (id) => request(`/assets/${id}/qr/data`),
  regenerateAssetQr: (id) =>
    request(`/assets/${id}/qr/regenerate`, { method: 'POST' }),
  // Direct SVG URL (use in <img src=...>)
  getAssetQrUrl: (id) => `/api/assets/${id}/qr`,

  // ─── Bulk Operations ────────────────────────────────────
  bulkAction: (ids, action, payload = {}) =>
    request('/assets/bulk', {
      method: 'POST',
      body: JSON.stringify({ ids, action, payload }),
    }),

  // ─── Export ─────────────────────────────────────────────
  exportAssets: (params = {}, format = 'csv') => {
    const qs = new URLSearchParams({ ...params, format }).toString();
    const token = localStorage.getItem('vault_token');
    return fetch(`/api/assets/export?${qs}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).then(async (res) => {
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const cd = res.headers.get('Content-Disposition') || '';
      const match = cd.match(/filename="(.+?)"/);
      a.download = match ? match[1] : `assets-export.${format}`;
      a.href = url;
      document.body.appendChild(a);
      a.click();
      URL.revokeObjectURL(url);
      document.body.removeChild(a);
    });
  },

  // ─── Audit Log ──────────────────────────────────────────
  getAuditLog: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/audit${qs ? `?${qs}` : ''}`);
  },
  exportAuditLog: (params = {}) => {
    const qs = new URLSearchParams({ ...params }).toString();
    const token = localStorage.getItem('vault_token');
    return fetch(`/api/audit/export?${qs}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).then(async (res) => {
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
      a.href = url;
      document.body.appendChild(a);
      a.click();
      URL.revokeObjectURL(url);
      document.body.removeChild(a);
    });
  },

  // ─── Reports ────────────────────────────────────────────
  getReportByDepartment: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/reports/by-department${q ? '?' + q : ''}`);
  },
  getReportByStatus:     (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/reports/by-status${q ? '?' + q : ''}`);
  },
  getReportByCategory:   (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/reports/by-category${q ? '?' + q : ''}`);
  },
  getEolForecast:        (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/reports/eol-forecast${q ? '?' + q : ''}`);
  },
  getCostSummary:        (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/reports/cost-summary${q ? '?' + q : ''}`);
  },
  getReportSummary:      (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/reports/summary${q ? '?' + q : ''}`);
  },
  getReportSchedules:    () => request('/reports/schedules'),
  createReportSchedule:  (data) => request('/reports/schedules', { method: 'POST', body: JSON.stringify(data) }),
  updateReportSchedule:  (id, data) => request(`/reports/schedules/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  sendReportScheduleNow: (id) => request(`/reports/schedules/${id}/send-now`, { method: 'POST' }),
  exportReports: async (params = {}) => {
    const q = new URLSearchParams(params).toString();
    const token = localStorage.getItem('vault_token');
    const factoryId = localStorage.getItem('vault_factory_id');
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (factoryId && factoryId !== 'null' && factoryId !== 'undefined') headers['X-Factory-Id'] = factoryId;
    const res = await fetch(`/api/reports/export${q ? '?' + q : ''}`, { headers });
    if (!res.ok) throw new Error('Export failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const cd = res.headers.get('Content-Disposition') || '';
    const match = cd.match(/filename="(.+?)"/);
    a.download = match ? match[1] : `report.${params.format === 'xlsx' ? 'xlsx' : 'csv'}`;
    a.href = url;
    document.body.appendChild(a);
    a.click();
    URL.revokeObjectURL(url);
    document.body.removeChild(a);
  },

  // ─── System / Automation (Phase 3) ──────────────────────
  triggerEolScan: () =>
    request('/system/eol-scan', { method: 'POST' }),
  getSystemStatus: () => request('/system/status'),

  // ─── Email Config (Phase 3) ──────────────────────────────
  getEmailConfig: () => request('/email/config'),
  updateEmailConfig: (data) =>
    request('/email/config', { method: 'PUT', body: JSON.stringify(data) }),
  testEmailConfig: (to) =>
    request('/email/config/test', { method: 'POST', body: JSON.stringify({ to }) }),

  // ─── Email Recipients (Phase 3) ──────────────────────────
  getEmailRecipients: () => request('/email/recipients'),
  addEmailRecipient: (data) =>
    request('/email/recipients', { method: 'POST', body: JSON.stringify(data) }),
  updateEmailRecipient: (id, data) =>
    request(`/email/recipients/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteEmailRecipient: (id) =>
    request(`/email/recipients/${id}`, { method: 'DELETE' }),

  // ─── License Compliance (Phase 4) ───────────────────────
  getLicenses: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/licenses${q ? '?' + q : ''}`);
  },
  getLicenseSummary: () => request('/licenses/summary'),
  getLicenseSoftwareSummary: () => request('/licenses/software-summary'),
  getSoftwareCatalog: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/licenses/software${q ? '?' + q : ''}`);
  },
  createSoftwareCatalog: (data) =>
    request('/licenses/software', { method: 'POST', body: JSON.stringify(data) }),
  getLicenseEntitlements: () => request('/licenses/entitlements'),
  createLicenseEntitlement: (data) =>
    request('/licenses/entitlements', { method: 'POST', body: JSON.stringify(data) }),
  getLicenseCompliance: () => request('/licenses/compliance'),
  repairLicenseData: () => request('/licenses/sync-repair', { method: 'POST' }),

  // ─── Stock / Warehouse (Phase A) ──────────────────────────
  getStock: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/stock${q ? '?' + q : ''}`);
  },
  getStockAlerts: () => request('/stock/alerts'),
  getLowStockReport: () => request('/stock/reports/low-stock'),
  getStockAgingReport: () => request('/stock/reports/aging'),
  getStockIntegrity: () => request('/stock/integrity'),
  getStockTransactions: (id) => request(`/stock/${id}/transactions`),
  receiveStock: (data) =>
    request('/stock/receive', { method: 'POST', body: JSON.stringify(data) }),
  issueStock: (data) =>
    request('/stock/issue', { method: 'POST', body: JSON.stringify(data) }),
  adjustStock: (data) =>
    request('/stock/adjust', { method: 'POST', body: JSON.stringify(data) }),
  returnStock: (data) =>
    request('/stock/return', { method: 'POST', body: JSON.stringify(data) }),
  transferStock: (data) =>
    request('/stock/transfer', { method: 'POST', body: JSON.stringify(data) }),
  recalculateStockBalances: () =>
    request('/stock/recalculate-balances', { method: 'POST' }),
  reverseStockTransaction: (id, reason) =>
    request(`/stock/transactions/${id}/reverse`, { method: 'POST', body: JSON.stringify({ reason }) }),

  // Procurement (Phase 5)
  getProcurementVendors: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/procurement/vendors${q ? '?' + q : ''}`);
  },
  createProcurementVendor: (data) =>
    request('/procurement/vendors', { method: 'POST', body: JSON.stringify(data) }),
  getCostCenters: () => request('/procurement/cost-centers'),
  createCostCenter: (data) =>
    request('/procurement/cost-centers', { method: 'POST', body: JSON.stringify(data) }),
  getPurchaseRequests: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/procurement/purchase-requests${q ? '?' + q : ''}`);
  },
  createPurchaseRequest: (data) =>
    request('/procurement/purchase-requests', { method: 'POST', body: JSON.stringify(data) }),
  approvePurchaseRequest: (id, data = {}) =>
    request(`/procurement/purchase-requests/${id}/approve`, { method: 'POST', body: JSON.stringify(data) }),
  getPurchaseOrders: () => request('/procurement/purchase-orders'),
  createPurchaseOrder: (data) =>
    request('/procurement/purchase-orders', { method: 'POST', body: JSON.stringify(data) }),
  receivePurchaseOrder: (id, data) =>
    request(`/procurement/purchase-orders/${id}/receipts`, { method: 'POST', body: JSON.stringify(data) }),

  // ─── LDAP / Active Directory ─────────────────────────────────────
  getLdapConfig:  ()       => request('/ldap/config'),
  saveLdapConfig: (data)   => request('/ldap/config', { method: 'PUT', body: JSON.stringify(data) }),
  testLdapConnection: ()   => request('/ldap/test', { method: 'POST' }),
  getLdapFullStatus: ()    => request('/ldap/status'),

  // ─── Document Library ─────────────────────────────────────────────
  getDocuments:       (params = {}) => { const qs = new URLSearchParams(params).toString(); return request(`/documents${qs ? '?' + qs : ''}`); },
  downloadDoc:        (id)          => request(`/documents/${id}/download`, { method: 'POST' }),
  deleteDocument:     (id)          => request(`/documents/${id}`, { method: 'DELETE' }),
  updateDocument:     (id, data)    => request(`/documents/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  getImportTemplate:  ()            => `${API_BASE}/documents/template`,
  uploadDocument: async (file, meta) => {
    const token     = localStorage.getItem('vault_token');
    const factoryId = localStorage.getItem('vault_factory_id');
    const form = new FormData();
    form.append('file', file);
    Object.entries(meta || {}).forEach(([k, v]) => form.append(k, v));
    const headers = {};
    if (token)     headers['Authorization'] = `Bearer ${token}`;
    if (factoryId && factoryId !== 'null') headers['X-Factory-Id'] = factoryId;
    const res = await fetch(`${API_BASE}/documents`, { method: 'POST', headers, body: form });
    if (!res.ok) { const e = await res.json().catch(() => ({ error: res.statusText })); throw new Error(e.error); }
    return res.json();
  },

  // ─── Employee Onboarding Requests ─────────────────────────────────
  getEmployeeRequests:    ()       => request('/employee-requests'),
  createEmployeeRequest:  (data)   => request('/employee-requests', { method: 'POST', body: JSON.stringify(data) }),
  updateEmployeeRequest:  (id, d)  => request(`/employee-requests/${id}`, { method: 'PUT', body: JSON.stringify(d) }),
  deleteEmployeeRequest:  (id)     => request(`/employee-requests/${id}`, { method: 'DELETE' }),
  // Smart offboarding helpers
  lookupEmployee:      (q)      => request(`/employee-requests/lookup?q=${encodeURIComponent(q)}`),
  getAssetsByEmail:    (email)  => request(`/employee-requests/assets-by-email?email=${encodeURIComponent(email)}`),
  getAssignableOnboardingAssets: () => request('/employee-requests/assignable-assets'),
  // Complete onboarding: IT provides email + provisioned_software → triggers auto user + O365 license creation
  completeEmployeeRequest: (id, { email, provisioned_software, assigned_asset_ids, it_notes }) =>
    request(`/employee-requests/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ status: 'Completed', email, provisioned_software, assigned_asset_ids, it_notes }),
    }),
  // Active users list (users with email, status=Active)
  getActiveUsers: (params = {}) => {
    const qs = new URLSearchParams({ ...params, status: 'Active' }).toString();
    return request(`/users?${qs}`);
  },
  // ─── Staff Roster (headcount + license tracking) ──────────────────────────
  getStaff:          (params = {}) => { const qs = new URLSearchParams(params).toString(); return request(`/staff${qs ? '?' + qs : ''}`); },
  getStaffDepts:     ()            => request('/staff/departments'),
  createStaff:       (data)        => request('/staff', { method: 'POST', body: JSON.stringify(data) }),
  updateStaff:       (id, data)    => request(`/staff/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteStaff:       (id, reason)  => request(`/staff/${id}`, { method: 'DELETE', body: JSON.stringify({ reason }) }),
  syncStaffFromAssets: ()           => request('/staff/sync-from-assets', { method: 'POST' }),
  importStaff: async (file) => {
    const token = localStorage.getItem('vault_token');
    const factoryId = localStorage.getItem('vault_factory_id');
    const form = new FormData();
    form.append('file', file);
    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (factoryId && factoryId !== 'null') headers['X-Factory-Id'] = factoryId;
    const res = await fetch(`${API_BASE}/staff/import`, { method: 'POST', headers, body: form });
    if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.error || 'Import failed'); }
    return res.json();
  },
  // ─── System ───────────────────────────────────────────────────────
  getDbStats:             ()       => request('/system/db-stats'),
  compactDb:              ()       => request('/system/compact-db', { method: 'POST' }),

  // ─── Maintenance & Repair (CMMS) ────────────────────────────────────
  getMaintenanceStats:    ()       => request('/maintenance/stats'),
  getMaintenanceReportSummary: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/maintenance/reports/summary${q ? '?' + q : ''}`);
  },
  getWorkOrders:          (q = '') => request(`/maintenance/work-orders${q}`),
  createWorkOrder:        (data)   => request('/maintenance/work-orders', { method: 'POST', body: JSON.stringify(data) }),
  updateWorkOrder:        (id, d)  => request(`/maintenance/work-orders/${id}`, { method: 'PUT', body: JSON.stringify(d) }),
  deleteWorkOrder:        (id)     => request(`/maintenance/work-orders/${id}`, { method: 'DELETE' }),
  getWorkOrderParts:      (id)     => request(`/maintenance/work-orders/${id}/parts`),
  consumeWorkOrderPart:   (id, d)  => request(`/maintenance/work-orders/${id}/parts`, { method: 'POST', body: JSON.stringify(d) }),
  getWorkOrderChecklistExecutions: (id) => request(`/maintenance/work-orders/${id}/checklist-executions`),
  createWorkOrderChecklistExecution: (id, d) => request(`/maintenance/work-orders/${id}/checklist-executions`, { method: 'POST', body: JSON.stringify(d) }),
  getWoComments:          (id)     => request(`/maintenance/work-orders/${id}/comments`),
  addWoComment:           (id, c)  => request(`/maintenance/work-orders/${id}/comments`, { method: 'POST', body: JSON.stringify({ comment: c }) }),
  getSchedules:           ()       => request('/maintenance/schedules'),
  createSchedule:         (data)   => request('/maintenance/schedules', { method: 'POST', body: JSON.stringify(data) }),
  updateSchedule:         (id, d)  => request(`/maintenance/schedules/${id}`, { method: 'PUT', body: JSON.stringify(d) }),
  deleteSchedule:         (id)     => request(`/maintenance/schedules/${id}`, { method: 'DELETE' }),
  getIncidents:           (q = '') => request(`/maintenance/incidents${q}`),
  createIncident:         (data)   => request('/maintenance/incidents', { method: 'POST', body: JSON.stringify(data) }),
  updateIncident:         (id, d)  => request(`/maintenance/incidents/${id}`, { method: 'PUT', body: JSON.stringify(d) }),
  createIncidentWorkOrder:(id, d = {}) => request(`/maintenance/incidents/${id}/work-order`, { method: 'POST', body: JSON.stringify(d) }),
  deleteIncident:         (id)     => request(`/maintenance/incidents/${id}`, { method: 'DELETE' }),

  // ─── Checklists ──────────────────────────────────────────────────────
  getChecklists:          ()           => request('/maintenance/checklists'),
  createChecklist:        (data)       => request('/maintenance/checklists', { method: 'POST', body: JSON.stringify(data) }),
  updateChecklist:        (id, d)      => request(`/maintenance/checklists/${id}`, { method: 'PUT', body: JSON.stringify(d) }),
  deleteChecklist:        (id)         => request(`/maintenance/checklists/${id}`, { method: 'DELETE' }),
  getChecklistItems:      (id)         => request(`/maintenance/checklists/${id}/items`),
  addChecklistItem:       (id, data)   => request(`/maintenance/checklists/${id}/items`, { method: 'POST', body: JSON.stringify(typeof data === 'string' ? { label: data } : data) }),
  updateChecklistItem:    (clId, itId, d) => request(`/maintenance/checklists/${clId}/items/${itId}`, { method: 'PUT', body: JSON.stringify(d) }),
  deleteChecklistItem:    (clId, itId) => request(`/maintenance/checklists/${clId}/items/${itId}`, { method: 'DELETE' }),

  // ─── Budget Forecasting ───────────────────────────────────────────────────
  getBudgetAnalysis:    (threshold = 0.5) => request(`/budget/analyze?threshold=${threshold}`),
  generateBudget:       (data)           => request('/budget/generate', { method: 'POST', body: JSON.stringify(data) }),
  getBudgetForecasts:   ()               => request('/budget/forecasts'),
  updateBudgetItem:     (id, data)       => request(`/budget/items/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateForecastStatus: (id, status)     => request(`/budget/forecasts/${id}/status`, { method: 'PUT', body: JSON.stringify({ status }) }),
  updateAssetBudgetFields: (id, data)    => request(`/budget/assets/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

  // ─── Reports ─────────────────────────────────────────────────────────────
  getReportByDepartment: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/reports/by-department${q ? '?' + q : ''}`);
  },
  getReportByStatus:     (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/reports/by-status${q ? '?' + q : ''}`);
  },
  getReportByCategory:   (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/reports/by-category${q ? '?' + q : ''}`);
  },
  getEolForecast:        (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/reports/eol-forecast${q ? '?' + q : ''}`);
  },
  getCostSummary:        (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/reports/cost-summary${q ? '?' + q : ''}`);
  },
};

export default api;
