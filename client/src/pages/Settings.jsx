import { useState, useEffect, useCallback } from 'react';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import api from '../api';
import { useI18n } from '../i18n';

const TABS = [
  { key: 'categories', label: 'Danh mục', icon: 'category' },
  { key: 'locations', label: 'Vị trí', icon: 'location_on' },
  { key: 'departments', label: 'Phòng ban', icon: 'business' },
  { key: 'email', label: 'Email & Thông báo', icon: 'email' },
];

export default function Settings() {
  const { showToast } = useToast();
  const { user } = useAuth();
  const { t } = useI18n();
  const isSuperAdmin = user?.role === 'SuperAdmin';

  const TABS = [
    { key: 'categories',  label: t.settings?.categories  || 'Categories',       icon: 'category' },
    { key: 'locations',   label: t.settings?.locations   || 'Locations',         icon: 'location_on' },
    { key: 'departments', label: t.settings?.departments || 'Departments',       icon: 'business' },
    { key: 'email',       label: t.settings?.email       || 'Email & Alerts',    icon: 'email' },
    { key: 'ldap',        label: 'LDAP / Active Directory',                       icon: 'domain' },
    { key: 'system',      label: 'System & Database',                             icon: 'dns' },
  ];

  const [activeTab, setActiveTab] = useState('categories');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState({});
  const [factories, setFactories] = useState([]);

  const loadItems = useCallback(async () => {
    if (activeTab === 'email' || activeTab === 'ldap' || activeTab === 'system') { setLoading(false); return; }
    try {
      setLoading(true);
      let data;
      if (activeTab === 'categories') data = await api.getCategories();
      else if (activeTab === 'locations') data = await api.getLocations();
      else data = await api.getDepartments();
      setItems(Array.isArray(data) ? data : data.data || []);
      
      if (isSuperAdmin && factories.length === 0) {
        const facs = await api.getFactories();
        setFactories(Array.isArray(facs) ? facs : facs.data || []);
      }
    } catch (err) {
      showToast('Lỗi tải dữ liệu: ' + err.message, 'error');
    } finally { setLoading(false); }
  }, [activeTab, isSuperAdmin, factories.length]);

  useEffect(() => { loadItems(); }, [loadItems]);

  function openCreate() {
    setEditingItem(null);
    if (activeTab === 'categories') setForm({ name: '', icon: 'devices', default_eol_years: 5 });
    else if (activeTab === 'locations') setForm({ name: '', building: '', floor: '' });
    else setForm({ name: '' });
    setShowModal(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    try {
      if (editingItem) {
        await api.updateSetting(activeTab, editingItem.id, form);
        showToast(t.settings?.updateSuccess || 'Updated successfully', 'success');
      } else {
        await api.createSetting(activeTab, form);
        showToast(t.settings?.createSuccess || 'Created successfully', 'success');
      }
      setShowModal(false);
      loadItems();
    } catch (err) { showToast(t.common?.error + ': ' + err.message, 'error'); }
  }

  async function handleDelete(item) {
    if (!confirm(`${t.settings?.confirmDelete || 'Confirm delete'} "${item.name}"?`)) return;
    try {
      await api.deleteSetting(activeTab, item.id);
      showToast(`${t.settings?.deleteSuccess || 'Deleted'} "${item.name}"`, 'success');
      loadItems();
    } catch (err) { showToast(t.common?.error + ': ' + err.message, 'error'); }
  }

  function renderForm() {
    if (activeTab === 'categories') return (
      <>
        <div className="form-group">
          <label className="form-label">{t.settings?.catName || 'Category Name'}</label>
          <input className="form-input" required value={form.name || ''} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Laptop, Server..." />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div className="form-group">
            <label className="form-label">{t.settings?.icon || 'Icon'}</label>
            <input className="form-input" value={form.icon || ''} onChange={e => setForm({ ...form, icon: e.target.value })} placeholder="laptop_mac" />
          </div>
          <div className="form-group">
            <label className="form-label">{t.settings?.defaultEol || 'Default EOL (years)'}</label>
            <input className="form-input" type="number" min="1" max="20" value={form.default_eol_years || 5} onChange={e => setForm({ ...form, default_eol_years: parseInt(e.target.value) })} />
          </div>
        </div>
      </>
    );
    if (activeTab === 'locations') return (
      <>
        <div className="form-group">
          <label className="form-label">{t.settings?.locName || 'Location Name'}</label>
          <input className="form-input" required value={form.name || ''} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Floor 3 - Room 301" />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div className="form-group">
            <label className="form-label">{t.settings?.building || 'Building'}</label>
            <input className="form-input" value={form.building || ''} onChange={e => setForm({ ...form, building: e.target.value })} />
          </div>
          <div className="form-group">
            <label className="form-label">{t.settings?.floor || 'Floor'}</label>
            <input className="form-input" value={form.floor || ''} onChange={e => setForm({ ...form, floor: e.target.value })} />
          </div>
        </div>
        {isSuperAdmin && (
          <div className="form-group">
            <label className="form-label">Factory</label>
            <select className="form-select" required value={form.factory_id || ''} onChange={e => setForm({ ...form, factory_id: e.target.value })}>
              <option value="">— Select Factory —</option>
              {factories.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </div>
        )}
      </>
    );
    return (
      <>
        <div className="form-group">
          <label className="form-label">{t.settings?.deptName || 'Department Name'}</label>
          <input className="form-input" required value={form.name || ''} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="VD: IT Department" />
        </div>
        {isSuperAdmin && (
          <div className="form-group">
            <label className="form-label">Factory</label>
            <select className="form-select" required value={form.factory_id || ''} onChange={e => setForm({ ...form, factory_id: e.target.value })}>
              <option value="">— Select Factory —</option>
              {factories.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </div>
        )}
      </>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div className="page-header-actions">
          <div>
            <h1>{t.settings?.title || 'System Settings'}</h1>
            <p>{t.settings?.subtitle || 'Manage categories, locations, departments and email configurations'}</p>
          </div>
          {activeTab !== 'email' && activeTab !== 'ldap' && activeTab !== 'system' && (
            <button className="btn btn-primary" onClick={openCreate}>
              <span className="material-symbols-outlined">add</span> {t.settings?.add || 'Add New'}
            </button>
          )}
        </div>
      </div>

      <div className="tabs">
        {TABS.filter(tab => {
          if (tab.key === 'email' || tab.key === 'ldap' || tab.key === 'system') return isSuperAdmin;
          return true;
        }).map(tab => (
          <button key={tab.key} className={`tab ${activeTab === tab.key ? 'active' : ''}`} onClick={() => setActiveTab(tab.key)}>
            <span className="material-symbols-outlined" style={{ fontSize: 16, marginRight: 6 }}>{tab.icon}</span>{tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'email' ? (
        <EmailManagementTab showToast={showToast} t={t} />
      ) : activeTab === 'ldap' ? (
        <LDAPConfigTab showToast={showToast} />
      ) : activeTab === 'system' ? (
        <SystemTab showToast={showToast} />
      ) : loading ? (
        <div className="loading-center"><div className="spinner" /></div>
      ) : (
        <div className="data-table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t.settings?.name || 'Name'}</th>
                {activeTab === 'categories' && <th>{t.settings?.icon || 'Icon'}</th>}
                {activeTab === 'categories' && <th>{t.settings?.defaultEol || 'EOL'}</th>}
                {activeTab === 'locations' && <th>{t.settings?.building || 'Building'}</th>}
                {activeTab === 'locations' && <th>{t.settings?.floor || 'Floor'}</th>}
                {activeTab === 'departments' && <th>{t.settings?.approver || 'Approver'}</th>}
                {isSuperAdmin && activeTab !== 'categories' && activeTab !== 'departments' && <th>Factory</th>}
                <th style={{ textAlign: 'right' }}>{t.common?.actions || 'Actions'}</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr><td colSpan={4} style={{ textAlign: 'center', padding: 40 }}>{t.common?.noData || 'No data'}</td></tr>
              ) : items.map(item => (
                <tr key={item.id}>
                  <td style={{ fontWeight: 500 }}>
                    {activeTab === 'categories' && (
                      <span className="material-symbols-outlined" style={{ fontSize: 18, marginRight: 8, verticalAlign: 'middle', color: 'var(--primary)' }}>{item.icon || 'devices'}</span>
                    )}
                    {item.name}
                  </td>
                  {activeTab === 'categories' && <td className="mono">{item.icon || 'devices'}</td>}
                  {activeTab === 'categories' && <td>{item.default_eol_years || 5}</td>}
                  {activeTab === 'locations' && <td>{item.building || '—'}</td>}
                  {activeTab === 'locations' && <td>{item.floor || '—'}</td>}
                  {activeTab === 'departments' && (
                    <td>
                      <DeptApproverCell dept={item} onUpdated={loadItems} showToast={showToast} />
                    </td>
                  )}
                  {isSuperAdmin && activeTab !== 'categories' && activeTab !== 'departments' && (
                    <td>{factories.find(f => f.id === item.factory_id)?.name || item.factory_name || '—'}</td>
                  )}
                  <td style={{ textAlign: 'right' }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => { setEditingItem(item); setForm({ ...item }); setShowModal(true); }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 18 }}>edit</span>
                    </button>
                    <button className="btn btn-ghost btn-sm" onClick={() => handleDelete(item)} style={{ color: 'var(--tertiary)' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 18 }}>delete</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.125rem', marginBottom: 24 }}>
              {editingItem ? (t.settings?.update || 'Update') : (t.settings?.add || 'Add New')} {TABS.find(tab => tab.key === activeTab)?.label}
            </h3>
            <form onSubmit={handleSubmit}>
              {renderForm()}
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 24 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>{t.common?.cancel || 'Cancel'}</button>
                <button type="submit" className="btn btn-primary">{editingItem ? (t.settings?.update || 'Update') : (t.settings?.create || 'Create')}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Email Management Tab (separate component) ────────────────
function EmailManagementTab({ showToast, t }) {
  const [config, setConfig] = useState({ smtp_host: '', smtp_port: 587, smtp_secure: false, smtp_user: '', smtp_pass: '', smtp_from: '', is_enabled: false });
  const [recipients, setRecipients] = useState([]);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [testing, setTesting] = useState(false);
  const [scanRunning, setScanRunning] = useState(false);
  const [newRecipient, setNewRecipient] = useState({ email: '', name: '', notify_eol: true });
  const [addingRecipient, setAddingRecipient] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);

  useEffect(() => {
    Promise.all([loadConfig(), loadRecipients()]);
  }, []);

  async function loadConfig() {
    try {
      const data = await api.getEmailConfig();
      setConfig(prev => ({ ...prev, ...data }));
    } catch { /* ignore */ }
    finally { setLoadingConfig(false); }
  }

  async function loadRecipients() {
    try {
      const { data } = await api.getEmailRecipients();
      setRecipients(data || []);
    } catch { /* ignore */ }
  }

  async function handleSaveConfig(e) {
    e.preventDefault();
    setSavingConfig(true);
    try {
      await api.updateEmailConfig(config);
      showToast('✅ ' + (t.settings?.configSaved || 'Configuration saved'), 'success');
      loadConfig();
    } catch (err) {
      showToast(t.common?.error + ': ' + err.message, 'error');
    } finally { setSavingConfig(false); }
  }

  async function handleTestEmail() {
    if (!testEmail) return showToast(t.common?.error || 'Enter email', 'warning');
    setTesting(true);
    try {
      const result = await api.testEmailConfig(testEmail);
      showToast(result.consoleMode ? '⚠️ Console mode' : `✅ ${t.settings?.testSuccess || 'Test success'} ${testEmail}`, result.consoleMode ? 'warning' : 'success');
    } catch (err) {
      showToast((t.settings?.testFailed || 'Test failed') + ': ' + err.message, 'error');
    } finally { setTesting(false); }
  }

  async function handleAddRecipient(e) {
    e.preventDefault();
    setAddingRecipient(true);
    try {
      await api.addEmailRecipient(newRecipient);
      showToast('✅ ' + (t.settings?.updateSuccess || 'Added'), 'success');
      setNewRecipient({ email: '', name: '', notify_eol: true });
      setShowAddForm(false);
      loadRecipients();
    } catch (err) {
      showToast(t.common?.error + ': ' + err.message, 'error');
    } finally { setAddingRecipient(false); }
  }

  async function handleToggleRecipient(r) {
    try {
      await api.updateEmailRecipient(r.id, { ...r, is_active: !r.is_active });
      loadRecipients();
    } catch (err) { showToast(t.common?.error + ': ' + err.message, 'error'); }
  }

  async function handleDeleteRecipient(r) {
    if (!confirm(`${t.settings?.confirmDelete || 'Confirm'} "${r.email}"?`)) return;
    try {
      await api.deleteEmailRecipient(r.id);
      showToast(t.settings?.deleteSuccess || 'Deleted', 'success');
      loadRecipients();
    } catch (err) { showToast(t.common?.error + ': ' + err.message, 'error'); }
  }

  async function handleTriggerScan() {
    if (!confirm('Run scan?')) return;
    setScanRunning(true);
    try {
      const r = await api.triggerEolScan();
      showToast(`✅ ${t.settings?.triggerSuccess || 'Triggered'}: ${r.result?.count || 0}`, 'success');
    } catch (err) { showToast(t.common?.error + ': ' + err.message, 'error'); }
    finally { setScanRunning(false); }
  }

  if (loadingConfig) return <div className="loading-center"><div className="spinner" /></div>;

  const cardStyle = { background: 'var(--surface-1)', border: '1px solid var(--border)', borderRadius: 12, padding: 24, marginBottom: 24 };
  const labelStyle = { display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.04em' };

  return (
    <div style={{ maxWidth: 860 }}>

      {/* ── SMTP Config Card ── */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8, fontSize: '1rem' }}>
            <span className="material-symbols-outlined" style={{ fontSize: 20, color: 'var(--primary)' }}>dns</span>
            {t.settings?.emailConfig || 'SMTP Configuration'}
          </h3>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', margin: 0 }}>
            <span style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Enable Email</span>
            <div
              onClick={() => setConfig(c => ({ ...c, is_enabled: !c.is_enabled }))}
              style={{
                width: 44, height: 24, borderRadius: 12, cursor: 'pointer', transition: 'background 0.2s',
                background: config.is_enabled ? 'var(--primary)' : 'var(--surface-3)', position: 'relative',
              }}
            >
              <div style={{
                position: 'absolute', top: 3, left: config.is_enabled ? 23 : 3,
                width: 18, height: 18, borderRadius: 9, background: '#fff', transition: 'left 0.2s',
              }} />
            </div>
          </label>
        </div>

        <form onSubmit={handleSaveConfig}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 16, marginBottom: 16 }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label style={labelStyle}>{t.settings?.host || 'SMTP Host'}</label>
              <input className="form-input" value={config.smtp_host || ''} onChange={e => setConfig(c => ({ ...c, smtp_host: e.target.value }))} placeholder="smtp.gmail.com / smtp.office365.com" />
            </div>
            <div className="form-group" style={{ margin: 0, width: 100 }}>
              <label style={labelStyle}>{t.settings?.port || 'Port'}</label>
              <input className="form-input" type="number" value={config.smtp_port || 587} onChange={e => setConfig(c => ({ ...c, smtp_port: parseInt(e.target.value) }))} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label style={labelStyle}>{t.settings?.user || 'Username / Email'}</label>
              <input className="form-input" value={config.smtp_user || ''} onChange={e => setConfig(c => ({ ...c, smtp_user: e.target.value }))} placeholder="your@email.com" />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label style={labelStyle}>{t.settings?.pass || 'Password'}</label>
              <input className="form-input" type="password" value={config.smtp_pass || ''} onChange={e => setConfig(c => ({ ...c, smtp_pass: e.target.value }))} placeholder={config.has_password ? '••••••••' : ''} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 16, alignItems: 'end', marginBottom: 16 }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label style={labelStyle}>{t.settings?.from || 'From Address'}</label>
              <input className="form-input" value={config.smtp_from || ''} onChange={e => setConfig(c => ({ ...c, smtp_from: e.target.value }))} placeholder='"The Kinetic Vault" <no-reply@vault.local>' />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', paddingBottom: 10, whiteSpace: 'nowrap' }}>
              <input type="checkbox" checked={!!config.smtp_secure} onChange={e => setConfig(c => ({ ...c, smtp_secure: e.target.checked }))} />
              <span style={{ fontSize: '0.875rem' }}>SSL/TLS (port 465)</span>
            </label>
          </div>

          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <button type="submit" className="btn btn-primary" disabled={savingConfig}>
              {savingConfig ? <><div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> {t.common?.save || 'Saving...'}</> : <><span className="material-symbols-outlined" style={{ fontSize: 16 }}>save</span> {t.settings?.saveConfig || 'Save'}</>}
            </button>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>Test:</span>
            <input
              className="form-input"
              style={{ width: 220, height: 38 }}
              type="email"
              value={testEmail}
              onChange={e => setTestEmail(e.target.value)}
              placeholder="test@example.com"
            />
            <button type="button" className="btn btn-secondary" onClick={handleTestEmail} disabled={testing || !testEmail}>
              {testing ? <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> : <span className="material-symbols-outlined" style={{ fontSize: 16 }}>send</span>}
              {testing ? '...' : (t.settings?.testEmail || 'Send Test')}
            </button>
          </div>
        </form>

        <div style={{ marginTop: 16, fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', gap: 24 }}>
          <span>📧 Gmail: <code>smtp.gmail.com:587</code></span>
          <span>🏢 Office 365: <code>smtp.office365.com:587</code></span>
          <span>🧪 Mailtrap: <code>sandbox.smtp.mailtrap.io:2525</code></span>
        </div>
      </div>

      {/* ── Recipients Card ── */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8, fontSize: '1rem' }}>
            <span className="material-symbols-outlined" style={{ fontSize: 20, color: 'var(--primary)' }}>group</span>
            {t.settings?.recipients || 'Notification Recipients'}
            <span style={{ fontSize: '0.8rem', background: 'var(--surface-2)', color: 'var(--text-muted)', borderRadius: 20, padding: '2px 10px', marginLeft: 4 }}>
              {recipients.filter(r => r.is_active).length} active
            </span>
          </h3>
          <button className="btn btn-primary btn-sm" onClick={() => setShowAddForm(!showAddForm)}>
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>{showAddForm ? 'close' : 'add'}</span>
            {showAddForm ? (t.common?.close || 'Close') : (t.settings?.addRecipient || 'Add Recipient')}
          </button>
        </div>

        {/* Add Recipient Form */}
        {showAddForm && (
          <form onSubmit={handleAddRecipient} style={{ background: 'var(--surface-2)', borderRadius: 8, padding: 16, marginBottom: 20, border: '1px solid var(--primary)', borderStyle: 'dashed' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto auto', gap: 12, alignItems: 'end' }}>
              <div>
                <label style={labelStyle}>Email *</label>
                <input className="form-input" required type="email" value={newRecipient.email} onChange={e => setNewRecipient(p => ({ ...p, email: e.target.value }))} placeholder="user@company.com" />
              </div>
              <div>
                <label style={labelStyle}>{t.settings?.name || 'Name'}</label>
                <input className="form-input" value={newRecipient.name} onChange={e => setNewRecipient(p => ({ ...p, name: e.target.value }))} placeholder="Nguyễn Văn A" />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, paddingBottom: 10, cursor: 'pointer' }}>
                <input type="checkbox" checked={newRecipient.notify_eol} onChange={e => setNewRecipient(p => ({ ...p, notify_eol: e.target.checked }))} />
                <span style={{ fontSize: '0.8rem', whiteSpace: 'nowrap' }}>EOL Alert</span>
              </label>
              <button type="submit" className="btn btn-primary" disabled={addingRecipient} style={{ height: 38 }}>
                {addingRecipient ? <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> : (t.settings?.add || 'Add')}
              </button>
            </div>
          </form>
        )}

        {recipients.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-muted)' }}>
            <span className="material-symbols-outlined" style={{ fontSize: 40, display: 'block', marginBottom: 8 }}>inbox</span>
            {t.common?.noData || 'No data'}
          </div>
        ) : (
          <table className="data-table" style={{ margin: 0 }}>
            <thead>
              <tr>
                <th>Email</th>
                <th>{t.settings?.name || 'Name'}</th>
                <th style={{ textAlign: 'center' }}>EOL Alert</th>
                <th style={{ textAlign: 'center' }}>Status</th>
                <th style={{ textAlign: 'right' }}>{t.common?.actions || 'Actions'}</th>
              </tr>
            </thead>
            <tbody>
              {recipients.map(r => (
                <tr key={r.id} style={{ opacity: r.is_active ? 1 : 0.5 }}>
                  <td className="mono" style={{ fontSize: '0.9rem' }}>{r.email}</td>
                  <td>{r.name || '—'}</td>
                  <td style={{ textAlign: 'center' }}>
                    {r.notify_eol
                      ? <span style={{ color: '#10b981', fontSize: 13 }}>✓ {t.common?.yes || 'On'}</span>
                      : <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>— {t.common?.no || 'Off'}</span>}
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleToggleRecipient(r)}
                      style={{ fontSize: 12, padding: '2px 10px', color: r.is_active ? '#10b981' : 'var(--text-muted)' }}
                    >
                      {r.is_active ? `● ${t.settings?.recipientActive || 'Active'}` : `○ ${t.settings?.recipientDisabled || 'Disabled'}`}
                    </button>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => handleDeleteRecipient(r)} style={{ color: 'var(--tertiary)' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 17 }}>delete</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* ── EOL Scan Trigger ── */}
      <div style={{ ...cardStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h3 style={{ margin: '0 0 4px', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="material-symbols-outlined" style={{ fontSize: 20, color: '#f59e0b' }}>warning</span>
            {t.settings?.triggerScan || 'Run EOL Scan'}
          </h3>
          <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-muted)' }}>
            {t.settings?.cronNote || 'Cron job runs automatically every day at 08:00.'}
          </p>
        </div>
        <button className="btn btn-primary" onClick={handleTriggerScan} disabled={scanRunning} style={{ minWidth: 140, flexShrink: 0 }}>
          {scanRunning
            ? <><div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> {t.settings?.triggering || 'Running...'}</>
            : <><span className="material-symbols-outlined" style={{ fontSize: 16 }}>play_circle</span> {t.common?.start || 'Start'}</>}
        </button>
      </div>
    </div>
  );
}

// ─── Department Approver Cell ─────────────────────────────────────────────────
function DeptApproverCell({ dept, onUpdated, showToast }) {
  const [users, setUsers]     = useState([]);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving]   = useState(false);
  const [selected, setSelected] = useState(dept.superuser_id || '');

  useEffect(() => {
    if (editing && users.length === 0) {
      api.getDeptUsers().then(data => setUsers(Array.isArray(data) ? data : [])).catch(() => {});
    }
  }, [editing]);

  async function save() {
    setSaving(true);
    try {
      if (selected) await api.setDeptApprover(dept.id, selected);
      else          await api.clearDeptApprover(dept.id);
      showToast('✅ Updated approver', 'success');
      setEditing(false);
      onUpdated();
    } catch (err) { showToast('❌ ' + err.message, 'error'); }
    finally { setSaving(false); }
  }

  if (!editing) {
    return (
      <div style={{ display:'flex', alignItems:'center', gap:8 }}>
        {dept.superuser_name ? (
          <span style={{ fontSize:'0.82rem', display:'flex', alignItems:'center', gap:5 }}>
            <span className="material-symbols-outlined" style={{ fontSize:14, color:'var(--primary)' }}>verified_user</span>
            <span style={{ fontWeight:500 }}>{dept.superuser_name}</span>
            <span style={{ fontSize:'0.7rem', color:'var(--text-muted)' }}>({dept.superuser_email})</span>
          </span>
        ) : (
          <span style={{ fontSize:'0.8rem', color:'var(--text-muted)', fontStyle:'italic' }}>—</span>
        )}
        <button className="btn btn-ghost btn-sm" onClick={() => setEditing(true)} style={{ padding:'2px 8px', fontSize:'0.72rem' }}>
          <span className="material-symbols-outlined" style={{ fontSize:14 }}>edit</span>
        </button>
      </div>
    );
  }

  return (
    <div style={{ display:'flex', gap:6, alignItems:'center' }}>
      <select className="form-select" style={{ fontSize:'0.8rem', padding:'4px 8px', minWidth:180 }}
        value={selected} onChange={e => setSelected(e.target.value)}>
        <option value="">—</option>
        {users.map(u => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
      </select>
      <button className="btn btn-primary btn-sm" onClick={save} disabled={saving} style={{ padding:'4px 10px', fontSize:'0.75rem' }}>
        {saving ? '...' : '✓'}
      </button>
      <button className="btn btn-ghost btn-sm" onClick={() => setEditing(false)} style={{ padding:'4px 8px' }}>
        <span className="material-symbols-outlined" style={{ fontSize:14 }}>close</span>
      </button>
    </div>
  );
}

// ─── LDAP / Active Directory Configuration Tab ────────────────────────────────
function LDAPConfigTab({ showToast }) {
  const DEFAULT = {
    enabled: false,
    url: 'ldap://your-dc.company.local:389',
    baseDN: 'DC=company,DC=local',
    bindDN: 'CN=svc-vault,OU=ServiceAccounts,DC=company,DC=local',
    bindPassword: '',
    userSearchBase: 'OU=Users,DC=company,DC=local',
    userSearchFilter: '(&(objectClass=person)(sAMAccountName={{username}}))',
    groupSearchBase: 'OU=Groups,DC=company,DC=local',
    roleMapping: {
      groupSuperAdmin: 'IT-KineticVault-Admin',
      groupAdmin:      'IT-KineticVault-Manager',
      groupUser:       'Domain Users',
    },
    tlsRejectUnauth: true,
    timeout: 5000,
    companyDomain: 'company.local',
  };

  const [config, setConfig]   = useState(DEFAULT);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving]   = useState(false);
  const [testing, setTesting] = useState(false);
  const [status, setStatus]   = useState(null); // { connected, reason, url }

  useEffect(() => { loadConfig(); }, []);

  async function loadConfig() {
    try {
      const data = await api.getLdapConfig();
      setConfig(prev => ({ ...prev, ...data, roleMapping: { ...DEFAULT.roleMapping, ...data.roleMapping } }));
    } catch { /* use defaults */ }
    finally { setLoading(false); }
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.saveLdapConfig(config);
      showToast('✅ LDAP configuration saved', 'success');
    } catch (err) {
      showToast('❌ ' + err.message, 'error');
    } finally { setSaving(false); }
  }

  async function handleTest() {
    setTesting(true);
    setStatus(null);
    try {
      const result = await api.testLdapConnection();
      setStatus(result);
      showToast(result.connected ? '✅ LDAP connected successfully!' : `⚠️ ${result.reason}`, result.connected ? 'success' : 'warning');
    } catch (err) {
      setStatus({ connected: false, reason: err.message });
      showToast('❌ ' + err.message, 'error');
    } finally { setTesting(false); }
  }

  const set = (field) => (e) => {
    const val = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setConfig(c => ({ ...c, [field]: val }));
  };
  const setRole = (field) => (e) =>
    setConfig(c => ({ ...c, roleMapping: { ...c.roleMapping, [field]: e.target.value } }));

  const cardStyle = { background: 'var(--surface-1)', border: '1px solid var(--border)', borderRadius: 12, padding: 24, marginBottom: 20 };
  const labelStyle = { display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 5, textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 600 };

  if (loading) return <div className="loading-center"><div className="spinner" /></div>;

  return (
    <div style={{ maxWidth: 860 }}>

      {/* ── Header Banner ── */}
      <div style={{ ...cardStyle, background: 'linear-gradient(135deg,rgba(103,80,164,0.12),rgba(103,80,164,0.04))', border: '1px solid rgba(103,80,164,0.25)', marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ margin: '0 0 4px', display: 'flex', alignItems: 'center', gap: 10, fontSize: '1rem' }}>
              <span className="material-symbols-outlined" style={{ color: 'var(--primary)', fontSize: 22 }}>domain</span>
              Active Directory / LDAP Integration
            </h3>
            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Đồng bộ tài khoản domain doanh nghiệp. Người dùng đăng nhập bằng username + mật khẩu Windows.
            </p>
          </div>

          {/* Enable toggle */}
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', flexShrink: 0 }}>
            <span style={{ fontSize: '0.875rem', fontWeight: 600, color: config.enabled ? 'var(--primary)' : 'var(--text-muted)' }}>
              {config.enabled ? '● Enabled' : '○ Disabled'}
            </span>
            <div
              onClick={() => setConfig(c => ({ ...c, enabled: !c.enabled }))}
              style={{
                width: 48, height: 26, borderRadius: 13, cursor: 'pointer', transition: 'background 0.2s',
                background: config.enabled ? 'var(--primary)' : 'var(--surface-3)', position: 'relative',
              }}
            >
              <div style={{
                position: 'absolute', top: 4, left: config.enabled ? 26 : 4,
                width: 18, height: 18, borderRadius: 9, background: '#fff', transition: 'left 0.2s',
              }} />
            </div>
          </label>
        </div>

        {/* Status indicator */}
        {status && (
          <div style={{
            marginTop: 16, padding: '10px 14px', borderRadius: 8, fontSize: '0.85rem',
            background: status.connected ? 'rgba(16,185,129,0.1)' : 'rgba(248,113,113,0.1)',
            border: `1px solid ${status.connected ? 'rgba(16,185,129,0.3)' : 'rgba(248,113,113,0.3)'}`,
            color: status.connected ? '#10b981' : '#f87171',
            display: 'flex', alignItems: 'center', gap: 8,
          }}>
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
              {status.connected ? 'check_circle' : 'error'}
            </span>
            {status.connected ? `Connected to ${status.url || config.url}` : `Connection failed: ${status.reason}`}
          </div>
        )}
      </div>

      <form onSubmit={handleSave}>

        {/* ── Connection Settings ── */}
        <div style={cardStyle}>
          <h4 style={{ margin: '0 0 16px', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="material-symbols-outlined" style={{ fontSize: 18, color: 'var(--primary)' }}>dns</span>
            Kết nối LDAP Server
          </h4>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 16, marginBottom: 16 }}>
            <div>
              <label style={labelStyle}>LDAP URL</label>
              <input className="form-input" value={config.url} onChange={set('url')}
                placeholder="ldap://your-dc.company.local:389 hoặc ldaps://... (port 636)" />
            </div>
            <div style={{ width: 130 }}>
              <label style={labelStyle}>Timeout (ms)</label>
              <input className="form-input" type="number" value={config.timeout} onChange={set('timeout')} min="1000" max="30000" step="1000" />
            </div>
          </div>

          <div style={{ marginBottom: 16 }}>
            <label style={labelStyle}>Base DN (Distinguished Name gốc)</label>
            <input className="form-input" value={config.baseDN} onChange={set('baseDN')}
              placeholder="DC=company,DC=local" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
            <div>
              <label style={labelStyle}>Bind DN (Service Account)</label>
              <input className="form-input" value={config.bindDN} onChange={set('bindDN')}
                placeholder="CN=svc-vault,OU=ServiceAccounts,DC=company,DC=local" />
            </div>
            <div>
              <label style={labelStyle}>Bind Password</label>
              <input className="form-input" type="password" value={config.bindPassword} onChange={set('bindPassword')}
                placeholder={config.bindPassword === '••••••••' ? '••••••••' : 'Mật khẩu service account'} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div>
              <label style={labelStyle}>Company Domain</label>
              <input className="form-input" value={config.companyDomain} onChange={set('companyDomain')}
                placeholder="company.local" />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingTop: 22 }}>
              <input type="checkbox" id="tls" checked={!!config.tlsRejectUnauth} onChange={set('tlsRejectUnauth')} />
              <label htmlFor="tls" style={{ fontSize: '0.875rem', cursor: 'pointer', margin: 0 }}>
                Verify TLS certificate (bỏ chọn nếu dùng self-signed)
              </label>
            </div>
          </div>
        </div>

        {/* ── User Search Settings ── */}
        <div style={cardStyle}>
          <h4 style={{ margin: '0 0 16px', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="material-symbols-outlined" style={{ fontSize: 18, color: '#FF9800' }}>manage_search</span>
            Cấu hình tìm kiếm người dùng
          </h4>

          <div style={{ marginBottom: 16 }}>
            <label style={labelStyle}>User Search Base</label>
            <input className="form-input" value={config.userSearchBase} onChange={set('userSearchBase')}
              placeholder="OU=Users,DC=company,DC=local" />
          </div>
          <div style={{ marginBottom: 4 }}>
            <label style={labelStyle}>User Search Filter</label>
            <input className="form-input" value={config.userSearchFilter} onChange={set('userSearchFilter')}
              placeholder="(&(objectClass=person)(sAMAccountName={{username}}))" />
            <p style={{ margin: '6px 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Dùng <code>{'{{username}}'}</code> làm placeholder. Với AD: <code>{'(sAMAccountName={{username}})'}</code>. Với OpenLDAP: <code>{'(uid={{username}})'}</code>
            </p>
          </div>
        </div>

        {/* ── Role Mapping ── */}
        <div style={cardStyle}>
          <h4 style={{ margin: '0 0 6px', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="material-symbols-outlined" style={{ fontSize: 18, color: '#4CAF50' }}>manage_accounts</span>
            Phân quyền theo nhóm AD (Role Mapping)
          </h4>
          <p style={{ margin: '0 0 16px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Điền tên nhóm (CN) trong Active Directory tương ứng với từng vai trò trong hệ thống.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
            <div>
              <label style={{ ...labelStyle, color: '#9C27B0' }}>
                <span className="material-symbols-outlined" style={{ fontSize: 14, verticalAlign: 'middle' }}>shield</span>
                {' '}SuperAdmin Group
              </label>
              <input className="form-input" value={config.roleMapping.groupSuperAdmin} onChange={setRole('groupSuperAdmin')}
                placeholder="IT-KineticVault-Admin" />
              <p style={{ margin: '4px 0 0', fontSize: '0.72rem', color: 'var(--text-muted)' }}>Toàn quyền hệ thống</p>
            </div>
            <div>
              <label style={{ ...labelStyle, color: '#FF9800' }}>
                <span className="material-symbols-outlined" style={{ fontSize: 14, verticalAlign: 'middle' }}>admin_panel_settings</span>
                {' '}Admin / Manager Group
              </label>
              <input className="form-input" value={config.roleMapping.groupAdmin} onChange={setRole('groupAdmin')}
                placeholder="IT-KineticVault-Manager" />
              <p style={{ margin: '4px 0 0', fontSize: '0.72rem', color: 'var(--text-muted)' }}>Quản lý phòng ban</p>
            </div>
            <div>
              <label style={{ ...labelStyle, color: '#2196F3' }}>
                <span className="material-symbols-outlined" style={{ fontSize: 14, verticalAlign: 'middle' }}>person</span>
                {' '}Standard User Group
              </label>
              <input className="form-input" value={config.roleMapping.groupUser} onChange={setRole('groupUser')}
                placeholder="Domain Users" />
              <p style={{ margin: '4px 0 0', fontSize: '0.72rem', color: 'var(--text-muted)' }}>Nhân viên thông thường</p>
            </div>
          </div>

          <div style={{ marginTop: 16, padding: '10px 14px', borderRadius: 8, background: 'rgba(33,150,243,0.07)', border: '1px solid rgba(33,150,243,0.2)', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            💡 Khi người dùng đăng nhập lần đầu qua LDAP, tài khoản sẽ tự động được tạo với role tương ứng nhóm AD. Đăng nhập lần sau sẽ cập nhật role nếu nhóm thay đổi.
          </div>
        </div>

        {/* ── Actions ── */}
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving
              ? <><div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> Saving...</>
              : <><span className="material-symbols-outlined" style={{ fontSize: 16 }}>save</span> Save Configuration</>}
          </button>

          <button type="button" className="btn btn-secondary" onClick={handleTest} disabled={testing || !config.url}>
            {testing
              ? <><div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> Testing...</>
              : <><span className="material-symbols-outlined" style={{ fontSize: 16 }}>wifi_tethering</span> Test Connection</>}
          </button>

          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginLeft: 4 }}>
            Cấu hình được lưu ngay lập tức, không cần khởi động lại server.
          </span>
        </div>

      </form>
    </div>
  );
}

// ─── System & Database Tab ────────────────────────────────────────────────────
function SystemTab({ showToast }) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [compacting, setCompacting] = useState(false);

  useEffect(() => {
    loadStats();
  }, []);

  async function loadStats() {
    try {
      setLoading(true);
      setStats(await api.getDbStats());
    } catch (err) {
      showToast('Lỗi tải thông số hệ thống: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleCompact() {
    if (!confirm('Tiến hành dọn dẹp và tối ưu hóa CSDL (VACUUM)? Tiến trình có thể mất vài giây.')) return;
    try {
      setCompacting(true);
      const res = await api.compactDb();
      showToast('✅ ' + res.message, 'success');
      loadStats();
    } catch (err) {
      showToast('❌ Lỗi: ' + err.message, 'error');
    } finally {
      setCompacting(false);
    }
  }

  if (loading) return <div className="loading-center"><div className="spinner" /></div>;

  return (
    <div className="card" style={{ maxWidth: 800, margin: '0 auto' }}>
      <div className="chart-title" style={{ marginBottom: 20 }}>
        <span className="material-symbols-outlined icon-sm">dns</span>
        System & Database Stats
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16, marginBottom: 30 }}>
        <div style={{ background:'var(--surface-1)', padding:16, borderRadius:8, border:'1px solid var(--border)' }}>
          <div style={{ fontSize:'0.75rem', color:'var(--text-muted)', marginBottom:4 }}>Tài sản (Assets)</div>
          <div style={{ fontSize:'1.25rem', fontWeight:600 }}>{stats?.assets?.toLocaleString() || 0}</div>
        </div>
        <div style={{ background:'var(--surface-1)', padding:16, borderRadius:8, border:'1px solid var(--border)' }}>
          <div style={{ fontSize:'0.75rem', color:'var(--text-muted)', marginBottom:4 }}>Vật tư (Stock)</div>
          <div style={{ fontSize:'1.25rem', fontWeight:600 }}>{stats?.stock_items?.toLocaleString() || 0}</div>
        </div>
        <div style={{ background:'var(--surface-1)', padding:16, borderRadius:8, border:'1px solid var(--border)' }}>
          <div style={{ fontSize:'0.75rem', color:'var(--text-muted)', marginBottom:4 }}>Yêu cầu (Requests)</div>
          <div style={{ fontSize:'1.25rem', fontWeight:600 }}>{stats?.requests?.toLocaleString() || 0}</div>
        </div>
        <div style={{ background:'var(--surface-1)', padding:16, borderRadius:8, border:'1px solid var(--border)' }}>
          <div style={{ fontSize:'0.75rem', color:'var(--text-muted)', marginBottom:4 }}>Tài liệu (Documents)</div>
          <div style={{ fontSize:'1.25rem', fontWeight:600 }}>{stats?.documents?.toLocaleString() || 0}</div>
        </div>
        <div style={{ background:'var(--surface-1)', padding:16, borderRadius:8, border:'1px solid var(--border)' }}>
          <div style={{ fontSize:'0.75rem', color:'var(--text-muted)', marginBottom:4 }}>Onboarding</div>
          <div style={{ fontSize:'1.25rem', fontWeight:600 }}>{stats?.employee_requests?.toLocaleString() || 0}</div>
        </div>
        <div style={{ background:'var(--primary-container)', padding:16, borderRadius:8, border:'1px solid var(--primary)' }}>
          <div style={{ fontSize:'0.75rem', color:'var(--primary)', marginBottom:4 }}>Dung lượng Database</div>
          <div style={{ fontSize:'1.25rem', fontWeight:600, color:'var(--primary)' }}>{stats?.db_size || 'N/A'}</div>
        </div>
      </div>

      <div style={{ background: 'var(--surface-2)', padding: 20, borderRadius: 12 }}>
        <h4 style={{ marginBottom: 8, fontSize: '0.9rem', display:'flex', alignItems:'center', gap:6 }}>
          <span className="material-symbols-outlined" style={{ fontSize:18 }}>storage</span>
          Tối ưu hóa Database (Compact)
        </h4>
        <p style={{ fontSize: '0.8rem', color: 'var(--on-surface-variant)', lineHeight: 1.5, marginBottom: 16 }}>
          Hệ thống Kinetic Vault sử dụng PostgreSQL, mặc định đã có cơ chế tự động dọn dẹp (Autovacuum) 
          nên dung lượng thực tế gần như không có giới hạn (chỉ phụ thuộc vào ổ cứng server).<br/>
          Chức năng <strong>Compact</strong> (VACUUM thủ công) chỉ cần thiết sau khi bạn vừa xóa một lượng 
          rất lớn dữ liệu cùng lúc để giải phóng dung lượng trống nhanh hơn.
        </p>
        <button className="btn btn-secondary" onClick={handleCompact} disabled={compacting}>
          {compacting ? (
            <><div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }}/> Đang tối ưu...</>
          ) : (
            <><span className="material-symbols-outlined" style={{ fontSize:18 }}>cleaning_services</span> Compact Database</>
          )}
        </button>
      </div>
    </div>
  );
}
