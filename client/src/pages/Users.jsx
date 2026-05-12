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
  const [activeUsers, setActiveUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeLoading, setActiveLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState('');
  const [filterDept, setFilterDept] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [factories, setFactories] = useState([]);
  const [form, setForm] = useState({ name: '', email: '', role: 'User', department_id: '', factory_id: '', status: 'Active' });
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const [activePagination, setActivePagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const [activeSearch, setActiveSearch] = useState('');
  const [activeDept, setActiveDept] = useState('');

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
    if (activeTab === 'active') loadActiveUsers();
  }, [activeTab, activeSearch, activeDept, activePagination.page]);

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
  async function loadActiveUsers() {
    try {
      setActiveLoading(true);
      const params = { page: activePagination.page, limit: 25, status: 'Active' };
      if (activeSearch) params.search = activeSearch;
      if (activeDept) params.department_id = activeDept;
      const data = await api.getUserList(params);
      // Only users with email (có email = có tài khoản hệ thống/O365)
      setActiveUsers((data.data || []).filter(u => u.email));
      if (data.pagination) setActivePagination(p => ({ ...p, ...data.pagination }));
    } catch (err) { showToast('Lỗi tải danh sách: ' + err.message, 'error'); }
    finally { setActiveLoading(false); }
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
      if (editingUser) { await api.updateUser(editingUser.id, form); showToast(`Đã cập nhật ${form.name}`, 'success'); }
      else { await api.createUser(form); showToast(`Đã tạo ${form.name}`, 'success'); }
      setShowModal(false); loadUsers();
    } catch (err) { showToast(t.common?.error + ': ' + err.message, 'error'); }
  }
  async function openOffboard(u) {
    setOffboardingUser(u);
    setOffboardLoading(true);
    try {
      const res = await api.getAssets({ assigned_user_id: u.id, limit: 100 });
      setOffboardAssets(res.data || []);
    } catch (err) {
      showToast('Lỗi tải danh sách tài sản: ' + err.message, 'error');
    } finally {
      setOffboardLoading(false);
    }
  }

  async function confirmOffboard() {
    try {
      setOffboardLoading(true);
      await api.deleteUser(offboardingUser.id);
      showToast(`Đã hoàn tất Offboarding cho ${offboardingUser.name}`, 'success');
      setOffboardingUser(null);
      loadUsers();
      if (activeTab === 'active') loadActiveUsers();
    } catch (err) {
      showToast(t.common?.error + ': ' + err.message, 'error');
    } finally {
      setOffboardLoading(false);
    }
  }
  async function handleResetPassword(u) {
    if (!confirm(`Reset mật khẩu về "changeme" cho ${u.name}?`)) return;
    try { await api.resetPassword(u.id); showToast(`Đã reset mật khẩu cho ${u.name}`, 'success'); }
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
            <h1>{activeTab==='users' ? (t.users?.title || 'User Management') : '👥 Active Users & Licenses'}</h1>
            <p>{activeTab==='users' ? (t.users?.subtitle || 'Manage user accounts') : 'Danh sách nhân viên đang active — mỗi email = 1 license MS Office 365'}</p>
          </div>
          {activeTab==='users' && (
            <button className="btn btn-primary" onClick={openCreate}>
              <span className="material-symbols-outlined">person_add</span> {t.users?.addUser || 'Add User'}
            </button>
          )}
        </div>
        {/* Tab bar */}
        <div style={{display:'flex',gap:8,marginTop:16}}>
          <button style={tabBtn('users')} onClick={()=>setActiveTab('users')}>
            <span className="material-symbols-outlined" style={{fontSize:16}}>manage_accounts</span>
            Tất cả Users
          </button>
          <button style={tabBtn('active')} onClick={()=>setActiveTab('active')}>
            <span className="material-symbols-outlined" style={{fontSize:16}}>badge</span>
            Active Users
            <span style={{marginLeft:4,padding:'1px 7px',borderRadius:999,fontSize:'0.72rem',
              background:activeTab==='active'?'rgba(255,255,255,0.25)':'var(--surface-container)',color:'inherit'}}>
              {activeUsers.length || ''}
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
              <input placeholder={t.users?.search || 'Search...'} value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <select className="form-select" style={{ width: 'auto', minWidth: 140 }} value={filterRole} onChange={e => setFilterRole(e.target.value)}>
              <option value="">{t.users?.allRoles || 'All Roles'}</option>
              {AVAILABLE_ROLES.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
            <select className="form-select" style={{ width: 'auto', minWidth: 160 }} value={filterDept} onChange={e => setFilterDept(e.target.value)}>
              <option value="">{t.users?.allDepts || 'All Departments'}</option>
              {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>

          {loading ? <div className="loading-center"><div className="spinner" /></div> : (
            <div className="data-table-wrapper">
              <table className="data-table">
                <thead><tr>
                  <th>{t.users?.user || 'User'}</th>
                  <th>{t.users?.email || 'Email'}</th>
                  <th>{t.users?.role || 'Role'}</th>
                  <th>{t.users?.department || 'Department'}</th>
                  {currentUser?.role === 'SuperAdmin' && <th>Factory</th>}
                  <th>{t.users?.status || 'Status'}</th>
                  <th style={{ textAlign: 'right' }}>{t.users?.actions || 'Actions'}</th>
                </tr></thead>
                <tbody>
                  {users.length === 0
                    ? <tr><td colSpan={6} style={{ textAlign: 'center', padding: 40 }}>{t.users?.noUsers || 'No users'}</td></tr>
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
                          <button className="btn btn-ghost btn-sm" onClick={() => openEdit(u)} title="Chỉnh sửa"><span className="material-symbols-outlined" style={{ fontSize: 18 }}>edit</span></button>
                          <button className="btn btn-ghost btn-sm" onClick={() => handleResetPassword(u)} title="Reset password"><span className="material-symbols-outlined" style={{ fontSize: 18 }}>lock_reset</span></button>
                          {u.id !== currentUser?.id && (
                            <button className="btn btn-ghost btn-sm" onClick={() => openOffboard(u)} title="Offboard (Vô hiệu hóa & Thu hồi)" style={{ color: 'var(--tertiary)' }}><span className="material-symbols-outlined" style={{ fontSize: 18 }}>person_off</span></button>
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
              <span style={{ display: 'flex', alignItems: 'center', fontSize: '0.875rem', color: 'var(--on-surface-variant)' }}>Trang {pagination.page} / {pagination.totalPages}</span>
              <button className="btn btn-ghost btn-sm" disabled={pagination.page >= pagination.totalPages} onClick={() => setPagination(p => ({ ...p, page: p.page + 1 }))}><span className="material-symbols-outlined">chevron_right</span></button>
            </div>
          )}
        </div>
      )}

      {/* ═══ TAB: ACTIVE USERS (có email = có tài khoản + O365) ═══ */}
      {activeTab==='active' && (
        <div>
          {/* Stats bar */}
          <div className="stats-grid" style={{gridTemplateColumns:'repeat(3,1fr)',marginBottom:20}}>
            {[
              { label:'Active Users', value:activeUsers.length, color:'#4edea3', icon:'group' },
              { label:'MS Office 365', value:activeUsers.length, color:'#60a5fa', icon:'mail' },
              { label:'Hạn đến 31/12/'+ new Date().getFullYear(), value: activeUsers.length + ' licenses', color:'#fbbf24', icon:'event' },
            ].map(s=>(
              <div key={s.label} className="stat-card">
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                  <div>
                    <div className="stat-label">{s.label}</div>
                    <div className="stat-value" style={{color:s.color,fontSize:'1.5rem'}}>{s.value}</div>
                  </div>
                  <span className="material-symbols-outlined" style={{fontSize:28,color:s.color,opacity:0.6}}>{s.icon}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Filters */}
          <div style={{display:'flex',gap:12,marginBottom:20,flexWrap:'wrap'}}>
            <div className="search-bar" style={{maxWidth:300}}>
              <span className="material-symbols-outlined icon">search</span>
              <input placeholder="Tìm theo tên hoặc email..." value={activeSearch} onChange={e=>{setActiveSearch(e.target.value);setActivePagination(p=>({...p,page:1}))}} />
            </div>
            <select className="form-select" style={{width:'auto',minWidth:160}} value={activeDept} onChange={e=>{setActiveDept(e.target.value);setActivePagination(p=>({...p,page:1}))}}>
              <option value="">Tất cả phòng ban</option>
              {departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <button className="btn btn-secondary btn-sm" onClick={loadActiveUsers} style={{marginLeft:'auto'}}>
              <span className="material-symbols-outlined icon-sm">refresh</span> Làm mới
            </button>
          </div>

          {activeLoading ? <div className="loading-center"><div className="spinner"/></div> : activeUsers.length===0 ? (
            <div style={{textAlign:'center',padding:'60px 0',color:'var(--text-muted)'}}>
              <span className="material-symbols-outlined" style={{fontSize:48,display:'block',marginBottom:12,opacity:0.3}}>group</span>
              <p>Chưa có Active User nào có email</p>
              <p style={{fontSize:'0.82rem',opacity:0.7}}>Hoàn thành Onboarding để tự động thêm nhân viên vào đây</p>
            </div>
          ) : (
            <div className="data-table-wrapper">
              <table className="data-table">
                <thead><tr>
                  <th>Nhân viên</th>
                  <th>Email / Tài khoản</th>
                  <th>Phòng ban</th>
                  <th>Role</th>
                  <th style={{textAlign:'center'}}>
                    <span style={{display:'inline-flex',alignItems:'center',gap:4}}>
                      <span className="material-symbols-outlined" style={{fontSize:14,color:'#60a5fa'}}>mail</span>
                      MS Office 365
                    </span>
                  </th>
                  <th>Trạng thái</th>
                  <th style={{textAlign:'right'}}>Thao tác</th>
                </tr></thead>
                <tbody>
                  {activeUsers.map(u => (
                    <tr key={u.id}>
                      <td>
                        <div style={{display:'flex',alignItems:'center',gap:10}}>
                          <div style={{width:34,height:34,borderRadius:'50%',flexShrink:0,background:'linear-gradient(135deg,#4edea3,#60a5fa)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'0.8rem',fontWeight:700,color:'#fff'}}>
                            {u.name?.charAt(0)||'U'}
                          </div>
                          <div>
                            <div style={{fontWeight:600}}>{u.name}</div>
                            <div style={{fontSize:'0.72rem',color:'var(--text-muted)'}}>Tham gia: {new Date(u.created_at).toLocaleDateString('vi-VN')}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="mono" style={{fontSize:'0.82rem',color:'var(--primary)'}}>{u.email}</div>
                      </td>
                      <td>{u.department_name||<span style={{color:'var(--outline)'}}>—</span>}</td>
                      <td><span className={`badge ${u.role==='SuperAdmin'?'badge-active':u.role==='Admin'?'badge-in-progress':u.role==='SuperUser'?'badge-maintenance':'badge-storage'}`}>{u.role}</span></td>
                      <td style={{textAlign:'center'}}>
                        {u.email ? (
                          <div>
                            <span style={{display:'inline-flex',alignItems:'center',gap:4,fontSize:'0.72rem',padding:'3px 10px',borderRadius:999,background:'rgba(96,165,250,0.1)',color:'#60a5fa',fontWeight:600}}>
                              <span className="material-symbols-outlined" style={{fontSize:12}}>check_circle</span>
                              O365 Active
                            </span>
                            <div style={{fontSize:'0.65rem',color:'var(--text-muted)',marginTop:2}}>
                              Hạn: 31/12/{new Date().getFullYear()}
                            </div>
                          </div>
                        ) : <span style={{color:'var(--outline)'}}>—</span>}
                      </td>
                      <td><span className="badge badge-active">Active</span></td>
                      <td style={{textAlign:'right'}}>
                        <button className="btn btn-ghost btn-sm" onClick={()=>openEdit(u)} title="Chỉnh sửa"><span className="material-symbols-outlined" style={{fontSize:18}}>edit</span></button>
                        <button className="btn btn-ghost btn-sm" onClick={()=>handleResetPassword(u)} title="Reset mật khẩu"><span className="material-symbols-outlined" style={{fontSize:18}}>lock_reset</span></button>
                        {u.id !== currentUser?.id && (
                          <button className="btn btn-ghost btn-sm" onClick={()=>openOffboard(u)} title="Offboard (Vô hiệu hóa & Thu hồi)" style={{color:'var(--tertiary)'}}>
                            <span className="material-symbols-outlined" style={{fontSize:18}}>person_off</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.125rem', marginBottom: 24 }}>
              {editingUser ? 'Cập nhật User' : 'Tạo User mới'}
            </h3>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label">Họ và tên</label>
                <input className="form-input" required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Email</label>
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
                  <label className="form-label">Phòng ban</label>
                  <select className="form-select" value={form.department_id} onChange={e => setForm({ ...form, department_id: e.target.value })}>
                    <option value="">— Chọn —</option>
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
                  <label className="form-label">Trạng thái</label>
                  <select className="form-select" value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>
              {!editingUser && (
                <div className="info-card" style={{ background: 'rgba(78,222,163,0.06)', marginBottom: 16 }}>
                  <p style={{ fontSize: '0.8125rem', color: 'var(--on-surface-variant)' }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 14, verticalAlign: 'middle' }}>info</span> Mật khẩu mặc định: <strong>changeme</strong>
                  </p>
                </div>
              )}
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary">{editingUser ? 'Cập nhật' : 'Tạo'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* ═══ OFFBOARDING MODAL ═══ */}
      {offboardingUser && (
        <div className="modal-overlay" onClick={() => !offboardLoading && setOffboardingUser(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: 600 }}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="material-symbols-outlined" style={{ color: 'var(--error)' }}>person_off</span>
                <h3>Offboarding: {offboardingUser.name}</h3>
              </div>
              <button className="btn btn-ghost" onClick={() => setOffboardingUser(null)} disabled={offboardLoading}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            
            <div className="modal-body" style={{ padding: '24px' }}>
              <div style={{ marginBottom: 16, padding: 16, background: 'rgba(248,113,113,0.08)', borderRadius: 8, border: '1px solid rgba(248,113,113,0.2)' }}>
                <div style={{ display: 'flex', gap: 8, color: 'var(--error)' }}>
                  <span className="material-symbols-outlined">warning</span>
                  <strong>Lưu ý quan trọng</strong>
                </div>
                <div style={{ marginTop: 8, fontSize: '0.875rem', color: 'var(--on-surface-variant)' }}>
                  Hành động này sẽ thu hồi toàn bộ tài sản và License của nhân viên. Cụ thể:
                  <ul style={{ paddingLeft: 20, marginTop: 8, lineHeight: 1.6 }}>
                    <li>Thu hồi <strong>{offboardAssets.length}</strong> thiết bị về kho IT (trạng thái: In Storage).</li>
                    {offboardingUser.email && (
                      <li>Hủy 1 License MS Office 365 (thu hồi email {offboardingUser.email}).</li>
                    )}
                    <li>Vô hiệu hóa tài khoản đăng nhập của nhân viên này trên toàn hệ thống.</li>
                  </ul>
                </div>
              </div>

              <h4 style={{ marginBottom: 8, fontSize: '0.9375rem' }}>Danh sách thiết bị sẽ thu hồi</h4>
              {offboardLoading ? <div className="spinner-sm" style={{ margin: '20px auto' }} /> : (
                offboardAssets.length > 0 ? (
                  <div style={{ maxHeight: 200, overflowY: 'auto', border: '1px solid var(--surface-container-highest)', borderRadius: 8 }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Thiết bị</th>
                          <th>Tag</th>
                          <th>Danh mục</th>
                        </tr>
                      </thead>
                      <tbody>
                        {offboardAssets.map(a => (
                          <tr key={a.id}>
                            <td style={{ fontWeight: 500 }}>{a.name}</td>
                            <td className="mono" style={{ fontSize: '0.8125rem' }}>{a.asset_tag}</td>
                            <td style={{ fontSize: '0.8125rem', color: 'var(--on-surface-variant)' }}>{a.category_name}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div style={{ padding: 20, textAlign: 'center', background: 'var(--surface-container)', borderRadius: 8, fontSize: '0.875rem', color: 'var(--on-surface-variant)' }}>
                    Nhân viên này hiện không giữ thiết bị nào.
                  </div>
                )
              )}

              <div style={{ marginTop: 24, display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
                <button className="btn btn-secondary" onClick={() => setOffboardingUser(null)} disabled={offboardLoading}>Hủy bỏ</button>
                <button className="btn btn-primary" style={{ background: 'var(--error)', borderColor: 'var(--error)' }} onClick={confirmOffboard} disabled={offboardLoading}>
                  {offboardLoading ? <div className="spinner-sm" /> : <><span className="material-symbols-outlined icon-sm">person_off</span> Xác nhận Offboard</>}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
