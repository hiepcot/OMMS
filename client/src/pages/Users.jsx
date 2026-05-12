import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useI18n } from '../i18n';
import api from '../api';

const ALL_ROLES = ['SuperAdmin', 'Admin', 'SuperUser', 'User'];

export default function Users() {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState('users');
  const [users, setUsers] = useState([]);
  const [emailList, setEmailList] = useState([]);
  const [emailLoading, setEmailLoading] = useState(false);
  const [emailPagination, setEmailPagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const [emailSearch, setEmailSearch] = useState('');
  const [emailDept, setEmailDept] = useState('');
  const [emailStatus, setEmailStatus] = useState('Active');

  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState('');
  const [filterDept, setFilterDept] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [factories, setFactories] = useState([]);
  const [form, setForm] = useState({ name: '', email: '', role: 'User', department_id: '', factory_id: '', status: 'Active' });
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });

  // ── Offboarding State
  const [offboardingUser, setOffboardingUser] = useState(null);
  const [offboardAssets, setOffboardAssets] = useState([]);
  const [offboardLoading, setOffboardLoading] = useState(false);

  const AVAILABLE_ROLES = currentUser?.role === 'SuperAdmin' ? ALL_ROLES : ALL_ROLES.filter(r => r !== 'SuperAdmin');

  useEffect(() => {
    loadUsers();
    loadDepartments();
    if (currentUser?.role === 'SuperAdmin') loadFactories();
  }, [search, filterRole, filterDept, pagination.page]);

  useEffect(() => {
    if (activeTab === 'emails') loadEmailList();
  }, [activeTab, emailSearch, emailDept, emailStatus, emailPagination.page]);

  async function loadFactories() {
    try { const d = await api.getFactories(); setFactories(Array.isArray(d) ? d : d.data || []); } catch {}
  }
  async function loadDepartments() {
    try { const d = await api.getDepartments(); setDepartments(Array.isArray(d) ? d : d.data || []); } catch {}
  }
  async function loadUsers() {
    try {
      setLoading(true);
      const params = { page: pagination.page, limit: 20 };
      if (search) params.search = search;
      if (filterRole) params.role = filterRole;
      if (filterDept) params.department_id = filterDept;
      const data = await api.getUserList(params);
      setUsers(data.data || []);
      if (data.pagination) setPagination(p => ({ ...p, ...data.pagination }));
    } catch (err) { showToast(t.errors?.loadFailed + ': ' + err.message, 'error'); }
    finally { setLoading(false); }
  }
  async function loadEmailList() {
    try {
      setEmailLoading(true);
      const params = { page: emailPagination.page, limit: 25, is_personnel: true };
      if (emailStatus) params.status = emailStatus;
      if (emailSearch) params.search = emailSearch;
      if (emailDept) params.department_id = emailDept;
      const data = await api.getAssets(params);
      setEmailList(data.data || []);
      if (data.pagination) setEmailPagination(p => ({ ...p, ...data.pagination }));
    } catch (err) { showToast(t('common.error') + ': ' + err.message, 'error'); }
    finally { setEmailLoading(false); }
  }

  function openCreate() {
    setEditingUser(null);
    setForm({ name: '', email: '', role: 'User', department_id: '', factory_id: '', status: 'Active' });
    setShowModal(true);
  }
  function openEdit(u) {
    setEditingUser(u);
    setForm({ name: u.name, email: u.email, role: u.role, department_id: u.department_id || '', factory_id: u.factory_id || '', status: u.status || 'Active' });
    setShowModal(true);
  }
  async function handleSubmit(e) {
    e.preventDefault();
    try {
      if (editingUser) { 
        await api.updateUser(editingUser.id, form); 
        showToast(`✅ ${t('users.updated')}: ${form.name}`, 'success'); 
      }
      else { 
        await api.createUser(form); 
        showToast(`✅ ${t('users.created')}: ${form.name}`, 'success'); 
      }
      setShowModal(false); loadUsers();
    } catch (err) { showToast(t.common?.error + ': ' + err.message, 'error'); }
  }

  async function handleDeleteUser(u) {
    if (!confirm(`${t('users.confirmDeactivate')} ${u.name}?`)) return;
    try {
      await api.deleteUser(u.id);
      showToast(`✅ ${t('users.deactivated')}: ${u.name}`, 'success');
      loadUsers();
    } catch (err) {
      showToast(t.common?.error + ': ' + err.message, 'error');
    }
  }

  async function handleResetPassword(u) {
    if (!confirm(`${t('users.confirmReset')} ${u.name}?`)) return;
    try { 
      await api.resetPassword(u.id); 
      showToast(`✅ ${t('users.resetDone')}: ${u.name}`, 'success'); 
    }
    catch (err) { showToast(t.common?.error + ': ' + err.message, 'error'); }
  }

  const tabBtn = (id) => ({
    padding:'8px 20px', borderRadius:8, border:'none', cursor:'pointer', fontWeight:600, fontSize:'0.85rem',
    background: activeTab===id ? 'var(--primary)' : 'var(--surface-2)',
    color: activeTab===id ? 'var(--on-primary)' : 'var(--on-surface-variant)',
    transition:'all 150ms', display:'flex', alignItems:'center', gap:6,
  });

  return (
    <div>
      <div className="page-header">
        <div className="page-header-actions">
          <div>
            <h1>{activeTab==='users' ? t('users.title') : `📧 ${t('users.emailListTitle')}`}</h1>
            <p>{activeTab==='users' ? t('users.subtitle') : t('users.emailListSubtitle')}</p>
          </div>
          {activeTab==='users' && (
            <button className="btn btn-primary" onClick={openCreate}>
              <span className="material-symbols-outlined">person_add</span> {t('users.addUser')}
            </button>
          )}
        </div>
        {/* Tab bar */}
        <div style={{display:'flex',gap:8,marginTop:16}}>
          <button style={tabBtn('users')} onClick={()=>setActiveTab('users')}>
            <span className="material-symbols-outlined" style={{fontSize:16}}>manage_accounts</span>
            {t('users.allUsers')}
          </button>
          <button style={tabBtn('emails')} onClick={()=>setActiveTab('emails')}>
            <span className="material-symbols-outlined" style={{fontSize:16}}>mail</span>
            {t('users.emailList')}
            <span style={{marginLeft:4,padding:'1px 7px',borderRadius:999,fontSize:'0.72rem',
              background:activeTab==='emails'?'rgba(255,255,255,0.25)':'var(--surface-container)',color:'inherit'}}>
              {emailPagination.total || ''}
            </span>
          </button>
        </div>
      </div>

      {/* ═══ TAB: ALL USERS ═══ */}
      {activeTab==='users' && (
        <div>
          {/* Filters */}
          <div style={{ display: 'flex', gap: 12, marginBottom: 24, flexWrap: 'wrap' }}>
            <div className="search-bar" style={{ maxWidth: 300 }}>
              <span className="material-symbols-outlined icon">search</span>
              <input placeholder={t('users.search')} value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <select className="form-select" style={{ width: 'auto', minWidth: 140 }} value={filterRole} onChange={e => setFilterRole(e.target.value)}>
              <option value="">{t('users.allRoles')}</option>
              {AVAILABLE_ROLES.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
            <select className="form-select" style={{ width: 'auto', minWidth: 160 }} value={filterDept} onChange={e => setFilterDept(e.target.value)}>
              <option value="">{t('users.allDepts')}</option>
              {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>

          {loading ? <div className="loading-center"><div className="spinner" /></div> : (
            <div className="data-table-wrapper">
              <table className="data-table">
                <thead><tr>
                  <th>{t('users.user')}</th>
                  <th>{t('users.email')}</th>
                  <th>{t('users.role')}</th>
                  <th>{t('users.department')}</th>
                  {currentUser?.role === 'SuperAdmin' && <th>Factory</th>}
                  <th>{t('users.status')}</th>
                  <th style={{ textAlign: 'right' }}>{t('users.actions')}</th>
                </tr></thead>
                <tbody>
                  {users.length === 0
                    ? <tr><td colSpan={6} style={{ textAlign: 'center', padding: 40 }}>{t('users.noUsers')}</td></tr>
                    : users.map(u => (
                      <tr key={u.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div style={{ width:32,height:32,borderRadius:'50%',flexShrink:0,background:'linear-gradient(135deg,var(--primary),var(--primary-container))',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'0.75rem',fontWeight:700,color:'var(--on-primary)' }}>
                              {u.name?.charAt(0)||'U'}
                            </div>
                            <span style={{ fontWeight: 500 }}>{u.name}</span>
                          </div>
                        </td>
                        <td className="mono">{u.email}</td>
                        <td><span className={`badge ${u.role==='SuperAdmin'?'badge-active':u.role==='Admin'?'badge-in-progress':u.role==='SuperUser'?'badge-maintenance':'badge-storage'}`}>{u.role}</span></td>
                        <td>{u.department_name || '—'}</td>
                        {currentUser?.role === 'SuperAdmin' && <td>{u.factory_name || '—'}</td>}
                        <td><span className={`badge ${u.status==='Active'?'badge-active':'badge-scrap'}`}>{u.status||'Active'}</span></td>
                        <td style={{ textAlign: 'right' }}>
                          <button className="btn btn-ghost btn-sm" onClick={() => openEdit(u)} title={t('users.editTitle')}><span className="material-symbols-outlined" style={{ fontSize: 18 }}>edit</span></button>
                          <button className="btn btn-ghost btn-sm" onClick={() => handleResetPassword(u)} title={t('users.resetPass')}><span className="material-symbols-outlined" style={{ fontSize: 18 }}>lock_reset</span></button>
                          {u.id !== currentUser?.id && (
                            <button className="btn btn-ghost btn-sm" onClick={() => handleDeleteUser(u)} title={t('users.deactivateTitle')} style={{ color: 'var(--error)' }}><span className="material-symbols-outlined" style={{ fontSize: 18 }}>person_off</span></button>
                          )}
                        </td>
                      </tr>
                    ))
                  }
                </tbody>
              </table>
            </div>
          )}
          {pagination.totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 24 }}>
              <button className="btn btn-ghost btn-sm" disabled={pagination.page <= 1} onClick={() => setPagination(p => ({ ...p, page: p.page - 1 }))}><span className="material-symbols-outlined">chevron_left</span></button>
              <span style={{ display: 'flex', alignItems: 'center', fontSize: '0.875rem', color: 'var(--on-surface-variant)' }}>{t('users.page')} {pagination.page} / {pagination.totalPages}</span>
              <button className="btn btn-ghost btn-sm" disabled={pagination.page >= pagination.totalPages} onClick={() => setPagination(p => ({ ...p, page: p.page + 1 }))}><span className="material-symbols-outlined">chevron_right</span></button>
            </div>
          )}
        </div>
      )}

      {/* ═══ TAB: EMAIL LIST (PERSONNEL) ═══ */}
      {activeTab==='emails' && (
        <div>
          {/* Filters */}
          <div style={{display:'flex',gap:12,marginBottom:20,flexWrap:'wrap'}}>
            <div className="search-bar" style={{maxWidth:300}}>
              <span className="material-symbols-outlined icon">search</span>
              <input placeholder={t('users.searchEmail')} value={emailSearch} onChange={e=>{setEmailSearch(e.target.value);setEmailPagination(p=>({...p,page:1}))}} />
            </div>
            <select className="form-select" style={{width:'auto',minWidth:140}} value={emailStatus} onChange={e=>{setEmailStatus(e.target.value);setEmailPagination(p=>({...p,page:1}))}}>
              <option value="">{t('users.allStatuses')}</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="Terminated">Terminated</option>
            </select>
            <select className="form-select" style={{width:'auto',minWidth:160}} value={emailDept} onChange={e=>{setEmailDept(e.target.value);setEmailPagination(p=>({...p,page:1}))}}>
              <option value="">{t('users.allDepts')}</option>
              {departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <button className="btn btn-secondary btn-sm" onClick={loadEmailList} style={{marginLeft:'auto'}}>
              <span className="material-symbols-outlined icon-sm">refresh</span>
            </button>
          </div>

          {emailLoading ? <div className="loading-center"><div className="spinner" /></div> : (
            <div className="data-table-wrapper">
              <table className="data-table">
                <thead><tr>
                  <th>{t('users.employee')}</th>
                  <th>{t('users.email')}</th>
                  <th>{t('users.department')}</th>
                  <th>{t('users.position')}</th>
                  <th style={{textAlign:'center'}}>O365 License</th>
                  <th>{t('users.status')}</th>
                  <th style={{textAlign:'right'}}>{t('users.actions')}</th>
                </tr></thead>
                <tbody>
                  {emailList.length === 0 ? <tr><td colSpan={7} style={{textAlign:'center',padding:40}}>{t('users.noData')}</td></tr> : emailList.map(u => (
                    <tr key={u.id}>
                      <td>
                        <div style={{display:'flex',alignItems:'center',gap:10}}>
                          <div style={{width:34,height:34,borderRadius:'50%',flexShrink:0,background:'linear-gradient(135deg,#4edea3,#60a5fa)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'0.8rem',fontWeight:700,color:'#fff'}}>
                            {u.name?.charAt(0)||'E'}
                          </div>
                          <div>
                            <div style={{fontWeight:600}}>{u.name}</div>
                            <div style={{fontSize:'0.72rem',color:'var(--text-muted)'}}>{t('users.joinDate')}: {new Date(u.employee_start_date || u.created_at).toLocaleDateString(t('common.locale'))}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="mono" style={{fontSize:'0.82rem',color:'var(--primary)'}}>{u.employee_email || <span style={{color:'var(--outline)'}}>—</span>}</div>
                      </td>
                      <td>{u.department_name||<span style={{color:'var(--outline)'}}>—</span>}</td>
                      <td><span className="badge badge-storage">{u.employee_position || '—'}</span></td>
                      <td style={{textAlign:'center'}}>
                        {u.employee_email ? (
                          <span style={{display:'inline-flex',alignItems:'center',gap:4,fontSize:'0.72rem',padding:'3px 10px',borderRadius:999,background:'rgba(96,165,250,0.1)',color:'#60a5fa',fontWeight:600}}>
                            <span className="material-symbols-outlined" style={{fontSize:12}}>check_circle</span> Yes
                          </span>
                        ) : <span style={{color:'var(--outline)'}}>—</span>}
                      </td>
                      <td><span className={`badge ${u.current_status==='Active'?'badge-active':u.current_status==='Inactive'?'badge-maintenance':'badge-scrap'}`}>{u.current_status}</span></td>
                      <td style={{textAlign:'right'}}>
                        <button className="btn btn-ghost btn-sm" onClick={()=>window.location.href=`/assets/${u.id}`} title={t('users.details')}><span className="material-symbols-outlined" style={{fontSize:18}}>open_in_new</span></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {emailPagination.totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 24 }}>
              <button className="btn btn-ghost btn-sm" disabled={emailPagination.page <= 1} onClick={() => setEmailPagination(p => ({ ...p, page: p.page - 1 }))}><span className="material-symbols-outlined">chevron_left</span></button>
              <span style={{ display: 'flex', alignItems: 'center', fontSize: '0.875rem', color: 'var(--on-surface-variant)' }}>{t('users.page')} {emailPagination.page} / {emailPagination.totalPages}</span>
              <button className="btn btn-ghost btn-sm" disabled={emailPagination.page >= emailPagination.totalPages} onClick={() => setEmailPagination(p => ({ ...p, page: p.page + 1 }))}><span className="material-symbols-outlined">chevron_right</span></button>
            </div>
          )}
        </div>
      )}

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.125rem', marginBottom: 24 }}>
              {editingUser ? t('users.updateUser') : t('users.createUser')}
            </h3>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label">{t('users.fullName')}</label>
                <input className="form-input" required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">{t('users.email')}</label>
                <input className="form-input" type="email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} disabled={!!editingUser} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <div className="form-group">
                  <label className="form-label">Role</label>
                  <select className="form-select" value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>
                    {AVAILABLE_ROLES.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">{t('users.department')}</label>
                  <select className="form-select" value={form.department_id} onChange={e => setForm({ ...form, department_id: e.target.value })}>
                    <option value="">{t('users.select')}</option>
                    {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                {currentUser?.role === 'SuperAdmin' && (
                  <div className="form-group">
                    <label className="form-label">Factory</label>
                    <select className="form-select" required value={form.factory_id} onChange={e => setForm({ ...form, factory_id: e.target.value })}>
                      <option value="">— Select Factory —</option>
                      {factories.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                    </select>
                  </div>
                )}
                <div className="form-group">
                  <label className="form-label">{t('users.status')}</label>
                  <select className="form-select" value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>
              {!editingUser && (
                <div className="info-card" style={{ background: 'rgba(78,222,163,0.06)', marginBottom: 16 }}>
                  <p style={{ fontSize: '0.8125rem', color: 'var(--on-surface-variant)' }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 14, verticalAlign: 'middle' }}>info</span> {t('users.defaultPass')}: <strong>changeme</strong>
                  </p>
                </div>
              )}
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>{t('users.cancel')}</button>
                <button type="submit" className="btn btn-primary">{editingUser ? t('users.update') : t('users.create')}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
