import { useState, useEffect } from 'react';
import api from '../api';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import KpiCards from '../components/maintenance/KpiCards';
import IncidentsTab from '../components/maintenance/IncidentsTab';
import WoDetailModal from '../components/maintenance/WoDetailModal';
import ChecklistsTab from '../components/maintenance/ChecklistsTab';
import AssetCombobox from '../components/maintenance/AssetCombobox';

const statusColors = { Pending:'var(--warning)', 'In Progress':'var(--info)', Completed:'var(--success)', Cancelled:'var(--text-muted)' };
const priorityColors = { Critical:'var(--danger)', High:'#ff9800', Medium:'var(--info)', Low:'var(--text-muted)' };

export default function Maintenance() {
  const { showToast } = useToast();
  const { user } = useAuth();
  const { t } = useI18n();
  const isAdmin = ['SuperAdmin','Admin','SuperUser'].includes(user?.role);

  const [activeTab, setActiveTab] = useState('work_orders');
  const [stats, setStats] = useState(null);
  const [workOrders, setWorkOrders] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [assets, setAssets] = useState([]);
  const [users, setUsers] = useState([]);
  const [checklists, setChecklists] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [filterType, setFilterType] = useState('');

  // Modals
  const [showWoForm, setShowWoForm] = useState(false);
  const [showSchedForm, setShowSchedForm] = useState(false);
  const [editingWo, setEditingWo] = useState(null);
  const [editingSched, setEditingSched] = useState(null);
  const [detailWo, setDetailWo] = useState(null);

  const [woForm, setWoForm] = useState({ asset_id:'', title:'', description:'', type:'Repair', priority:'Medium', assigned_to:'', scheduled_date:'' });
  const [schedForm, setSchedForm] = useState({ asset_id:'', title:'', description:'', frequency_days:30, next_run_date:'', type:'Preventive', checklist_id:'', line_name:'' });

  useEffect(() => { loadStats(); loadRefData(); }, []);
  useEffect(() => { fetchData(); }, [activeTab, filterStatus, filterPriority, filterType]);

  async function loadStats() {
    try { const s = await api.getMaintenanceStats(); setStats(s); } catch(e) {}
  }

  async function loadRefData() {
    if (isAdmin) {
      try {
        const [a, u, c] = await Promise.all([api.getAssets({ limit:1000 }), api.getUsers(), api.getChecklists()]);
        setAssets(Array.isArray(a) ? a : (a.data || []));
        setUsers(Array.isArray(u) ? u : (u.data || []));
        setChecklists(Array.isArray(c) ? c : []);
      } catch(e) {}
    }
  }

  async function fetchData() {
    setLoading(true);
    try {
      if (activeTab === 'work_orders') {
        const params = new URLSearchParams();
        if (filterStatus) params.set('status', filterStatus);
        if (filterPriority) params.set('priority', filterPriority);
        if (filterType) params.set('type', filterType);
        if (search) params.set('search', search);
        const qs = params.toString();
        setWorkOrders(await api.getWorkOrders(qs ? `?${qs}` : ''));
      } else if (activeTab === 'schedules') {
        setSchedules(await api.getSchedules());
      } else if (activeTab === 'incidents') {
        setIncidents(await api.getIncidents());
      }
    } catch(err) {
      showToast(t.errors?.loadFailed || 'Load failed', 'error');
    } finally { setLoading(false); }
  }

  function refreshAll() { fetchData(); loadStats(); }

  // ─── Work Order Actions ──────────────────────────────
  async function submitWo(e) {
    e.preventDefault();
    try {
      if (editingWo) {
        await api.updateWorkOrder(editingWo.id, woForm);
        showToast(t.maintenance?.woUpdated || 'Work Order updated', 'success');
      } else {
        await api.createWorkOrder(woForm);
        showToast(t.maintenance?.woCreated || 'Work Order created', 'success');
      }
      setShowWoForm(false); setEditingWo(null); refreshAll();
    } catch(err) { showToast(err.message, 'error'); }
  }

  async function changeWoStatus(id, newStatus) {
    try {
      await api.updateWorkOrder(id, { status: newStatus });
      setWorkOrders(prev => prev.map(wo => wo.id === id ? { ...wo, status: newStatus } : wo));
      showToast('Status updated', 'success');
      loadStats();
    } catch(err) { showToast(err.message, 'error'); }
  }

  async function deleteWo(id) {
    if (!confirm(t.common?.confirm || 'Are you sure?')) return;
    try {
      await api.deleteWorkOrder(id);
      setWorkOrders(prev => prev.filter(w => w.id !== id));
      showToast(t.common?.deleteSuccess || 'Deleted', 'success');
      loadStats();
    } catch(err) { showToast(err.message, 'error'); }
  }

  // ─── Schedule Actions ────────────────────────────────
  async function submitSched(e) {
    e.preventDefault();
    try {
      if (editingSched) {
        await api.updateSchedule(editingSched.id, schedForm);
        showToast(t.maintenance?.schedUpdated || 'Schedule updated', 'success');
      } else {
        await api.createSchedule(schedForm);
        showToast(t.maintenance?.schedCreated || 'Schedule created', 'success');
      }
      setShowSchedForm(false); setEditingSched(null); refreshAll();
    } catch(err) { showToast(err.message, 'error'); }
  }

  async function deleteSched(id) {
    if (!confirm(t.common?.confirm || 'Are you sure?')) return;
    try {
      await api.deleteSchedule(id);
      setSchedules(prev => prev.filter(s => s.id !== id));
      showToast('Deleted', 'success'); loadStats();
    } catch(err) { showToast(err.message, 'error'); }
  }

  function openEditWo(wo) {
    setEditingWo(wo);
    setWoForm({ asset_id:wo.asset_id, title:wo.title, description:wo.description||'', type:wo.type, priority:wo.priority, assigned_to:wo.assigned_to||'', scheduled_date:wo.scheduled_date||'' });
    setShowWoForm(true);
  }

  function openNewWo() {
    setEditingWo(null);
    setWoForm({ asset_id:'', title:'', description:'', type:'Repair', priority:'Medium', assigned_to:'', scheduled_date:'' });
    setShowWoForm(true);
  }

  function openEditSched(s) {
    setEditingSched(s);
    setSchedForm({ asset_id:s.asset_id, title:s.title, description:s.description||'', frequency_days:s.frequency_days, next_run_date:s.next_run_date?.split('T')[0]||'', type:s.type || 'Preventive', checklist_id:s.checklist_id || '', line_name:s.line_name || '' });
    setShowSchedForm(true);
  }

  function openNewSched() {
    setEditingSched(null);
    setSchedForm({ asset_id:'', title:'', description:'', frequency_days:30, next_run_date:'', type:'Preventive', checklist_id:'', line_name:'' });
    setShowSchedForm(true);
  }

  const isOverdue = (d) => new Date(d) <= new Date();

  const tabs = [
    { key:'work_orders', icon:'build', label: t.maintenance?.workOrdersTab || 'Work Orders' },
    { key:'schedules', icon:'calendar_month', label: t.maintenance?.schedulesTab || 'PM Schedules' },
    { key:'incidents', icon:'report', label: t.maintenance?.incidentsTab || 'Incidents' },
    { key:'checklists', icon:'checklist', label: t.maintenance?.checklistsTab || 'Checklists' },
  ];

  return (
    <div>
      <div className="page-header">
        <div className="page-header-actions">
          <div>
            <h1>{t.nav?.maintenance || 'Maintenance & Repair'}</h1>
            <p>{t.maintenance?.subtitle || 'CMMS Module — IT Operations & Maintenance Management'}</p>
          </div>
          {isAdmin && activeTab === 'work_orders' && (
            <button className="btn btn-primary" onClick={openNewWo}>
              <span className="material-symbols-outlined">add</span> {t.maintenance?.createWo || 'Create Work Order'}
            </button>
          )}
          {isAdmin && activeTab === 'schedules' && (
            <button className="btn btn-primary" onClick={openNewSched}>
              <span className="material-symbols-outlined">add</span> {t.maintenance?.newSched || 'New PM Schedule'}
            </button>
          )}
        </div>
      </div>

      {/* KPI Dashboard */}
      <KpiCards stats={stats} />

      {/* Tabs */}
      <div className="tabs">
        {tabs.map(tb => (
          <button key={tb.key} className={`tab ${activeTab === tb.key ? 'active' : ''}`} onClick={() => setActiveTab(tb.key)}>
            <span className="material-symbols-outlined icon-sm">{tb.icon}</span> {tb.label}
          </button>
        ))}
      </div>

      {/* Filters for Work Orders */}
      {activeTab === 'work_orders' && (
        <div style={{ display:'flex', gap:12, marginBottom:16, flexWrap:'wrap', alignItems:'center' }}>
          <div style={{ position:'relative', flex:'1 1 200px' }}>
            <span className="material-symbols-outlined" style={{ position:'absolute', left:10, top:'50%', transform:'translateY(-50%)', color:'var(--text-muted)', fontSize:18 }}>search</span>
            <input className="form-input" style={{ paddingLeft:36 }} placeholder={t.maintenance?.searchWo || 'Search work orders...'}
              value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === 'Enter' && fetchData()} />
          </div>
          <select className="form-select" style={{ width:140 }} value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
            <option value="">{t.maintenance?.allStatuses || 'All Status'}</option>
            <option value="Pending">Pending</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
          </select>
          <select className="form-select" style={{ width:140 }} value={filterPriority} onChange={e => setFilterPriority(e.target.value)}>
            <option value="">{t.maintenance?.allPriorities || 'All Priority'}</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
          <select className="form-select" style={{ width:140 }} value={filterType} onChange={e => setFilterType(e.target.value)}>
            <option value="">{t.maintenance?.allTypes || 'All Types'}</option>
            <option value="Repair">Repair</option>
            <option value="Preventive">Preventive</option>
            <option value="Inspection">Inspection</option>
          </select>
          {(filterStatus || filterPriority || filterType || search) && (
            <button className="btn btn-ghost btn-sm" onClick={() => { setSearch(''); setFilterStatus(''); setFilterPriority(''); setFilterType(''); }}>
              <span className="material-symbols-outlined icon-sm">clear</span> {t.common?.clear || 'Clear'}
            </button>
          )}
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="loading-center"><div className="spinner" /></div>
      ) : activeTab === 'work_orders' ? (
        <div className="card">
          <table className="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>{t.maintenance?.woAsset || 'Asset'}</th>
                <th>{t.maintenance?.woTitle || 'Title / Issue'}</th>
                <th>{t.maintenance?.woType || 'Type'}</th>
                <th>{t.maintenance?.woPriority || 'Priority'}</th>
                <th>{t.maintenance?.woAssigned || 'Assigned To'}</th>
                <th>{t.maintenance?.woStatus || 'Status'}</th>
                <th>{t.maintenance?.woCost || 'Cost'}</th>
                <th>{t.maintenance?.woDate || 'Date'}</th>
                {isAdmin && <th style={{ width:140 }}>{t.common?.actions || 'Actions'}</th>}
              </tr>
            </thead>
            <tbody>
              {workOrders.map(wo => (
                <tr key={wo.id} style={{ cursor:'pointer' }} onClick={() => setDetailWo(wo)}>
                  <td><strong>WO-{wo.id}</strong></td>
                  <td>
                    <div style={{ fontWeight:600 }}>{wo.asset_name}</div>
                    <div style={{ fontSize:'0.75rem', color:'var(--text-muted)' }}>{wo.asset_tag}</div>
                  </td>
                  <td>
                    <div style={{ fontWeight:500 }}>{wo.title}</div>
                    <div style={{ fontSize:'0.8rem', color:'var(--text-muted)', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis', maxWidth:200 }}>{wo.description}</div>
                  </td>
                  <td><span className="badge" style={{ background:'var(--surface-2)' }}>{wo.type}</span></td>
                  <td><span className="badge" style={{ background:priorityColors[wo.priority], color:'#fff' }}>{wo.priority}</span></td>
                  <td>{wo.assigned_to_name || <span style={{ color:'var(--text-muted)' }}>{t.maintenance?.unassigned || 'Unassigned'}</span>}</td>
                  <td onClick={e => e.stopPropagation()}>
                    {isAdmin ? (
                      <select className="form-select" style={{ padding:'2px 8px', fontSize:'0.8rem', height:'auto', color:statusColors[wo.status], fontWeight:600 }}
                        value={wo.status} onChange={e => changeWoStatus(wo.id, e.target.value)}>
                        <option value="Pending">Pending</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Completed">Completed</option>
                        <option value="Cancelled">Cancelled</option>
                      </select>
                    ) : (
                      <span style={{ color:statusColors[wo.status], fontWeight:600 }}>{wo.status}</span>
                    )}
                  </td>
                  <td>{wo.cost > 0 ? `$${Number(wo.cost).toLocaleString()}` : '—'}</td>
                  <td><div style={{ fontSize:'0.8rem' }}>{new Date(wo.created_at).toLocaleDateString()}</div></td>
                  {isAdmin && (
                    <td onClick={e => e.stopPropagation()}>
                      <div style={{ display:'flex', gap:4 }}>
                        <button className="btn btn-ghost btn-sm" onClick={() => openEditWo(wo)} title="Edit">
                          <span className="material-symbols-outlined icon-sm">edit</span>
                        </button>
                        <button className="btn btn-ghost btn-sm" onClick={() => setDetailWo(wo)} title="Details">
                          <span className="material-symbols-outlined icon-sm">visibility</span>
                        </button>
                        {wo.status !== 'Completed' && (
                          <button className="btn btn-ghost btn-sm" style={{ color:'var(--danger)' }} onClick={() => deleteWo(wo.id)}>
                            <span className="material-symbols-outlined icon-sm">delete</span>
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
              {workOrders.length === 0 && (
                <tr><td colSpan={10} style={{ textAlign:'center', padding:40, color:'var(--text-muted)' }}>
                  <span className="material-symbols-outlined" style={{ fontSize:48, display:'block', marginBottom:8, opacity:0.3 }}>build</span>
                  {t.maintenance?.noWorkOrders || 'No work orders found'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      ) : activeTab === 'schedules' ? (
        <div className="card">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t.maintenance?.woAsset || 'Asset'}</th>
                <th>{t.maintenance?.schedTitle || 'Task Title'}</th>
                <th>{t.maintenance?.woType || 'Type'}</th>
                <th>{t.maintenance?.description || 'Description'}</th>
                <th>{t.maintenance?.schedFreq || 'Frequency'}</th>
                <th>Checklist</th>
                <th>{t.maintenance?.schedNext || 'Next Run Date'}</th>
                <th>{t.maintenance?.schedStatus || 'Status'}</th>
                {isAdmin && <th>{t.common?.actions || 'Actions'}</th>}
              </tr>
            </thead>
            <tbody>
              {schedules.map(sch => {
                const overdue = isOverdue(sch.next_run_date);
                return (
                  <tr key={sch.id}>
                    <td>
                      <div style={{ fontWeight:600 }}>{sch.asset_name}</div>
                      <div style={{ fontSize:'0.75rem', color:'var(--text-muted)' }}>{sch.asset_tag}</div>
                    </td>
                    <td style={{ fontWeight:500 }}>{sch.title}</td>
                    <td><span className="badge" style={{ background:'var(--surface-2)' }}>{sch.type || 'Preventive'}</span></td>
                    <td style={{ fontSize:'0.85rem', color:'var(--text-muted)', maxWidth:200, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{sch.description || '—'}</td>
                    <td>{t.maintenance?.everyDays ? t.maintenance.everyDays.replace('{n}', sch.frequency_days) : `Every ${sch.frequency_days} days`}</td>
                    <td>{sch.checklist_title || 'â€”'}</td>
                    <td>
                      <span className="badge" style={{ background: overdue ? 'var(--danger)' : 'var(--info)', color:'#fff' }}>
                        {overdue && <span className="material-symbols-outlined icon-sm" style={{ fontSize:14, marginRight:4, verticalAlign:'middle' }}>warning</span>}
                        {new Date(sch.next_run_date).toLocaleDateString()}
                      </span>
                    </td>
                    <td>
                      {overdue
                        ? <span style={{ color:'var(--danger)', fontWeight:600 }}>{t.maintenance?.overdue || '⚠ Overdue'}</span>
                        : <span style={{ color:'var(--success)', fontWeight:600 }}>{t.maintenance?.onTrack || '✓ On Track'}</span>
                      }
                    </td>
                    {isAdmin && (
                      <td>
                        <div style={{ display:'flex', gap:4 }}>
                          <button className="btn btn-ghost btn-sm" onClick={() => openEditSched(sch)}>
                            <span className="material-symbols-outlined icon-sm">edit</span>
                          </button>
                          <button className="btn btn-ghost btn-sm" style={{ color:'var(--danger)' }} onClick={() => deleteSched(sch.id)}>
                            <span className="material-symbols-outlined icon-sm">delete</span>
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
              {schedules.length === 0 && (
                <tr><td colSpan={9} style={{ textAlign:'center', padding:40, color:'var(--text-muted)' }}>
                  <span className="material-symbols-outlined" style={{ fontSize:48, display:'block', marginBottom:8, opacity:0.3 }}>calendar_month</span>
                  {t.maintenance?.noSchedules || 'No PM schedules found'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      ) : activeTab === 'incidents' ? (
        <IncidentsTab incidents={incidents} assets={assets} users={users} isAdmin={isAdmin} onRefresh={refreshAll} api={api} showToast={showToast} />
      ) : (
        <ChecklistsTab isAdmin={isAdmin} showToast={showToast} />
      )}

      {/* WO Form Modal */}
      {showWoForm && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth:600 }}>
            <div className="modal-header">
              <h2>{editingWo ? (t.maintenance?.editWo || 'Edit Work Order') : (t.maintenance?.createWo || 'Create Work Order')}</h2>
              <button className="btn-close" onClick={() => setShowWoForm(false)}>&times;</button>
            </div>
            <form onSubmit={submitWo}>
              <div className="form-group">
                <label className="form-label">{t.maintenance?.formAsset || 'Target Asset'} *</label>
                <AssetCombobox
                  assets={assets}
                  value={woForm.asset_id}
                  onChange={(id) => setWoForm({...woForm, asset_id: id})}
                  placeholder={t.maintenance?.selectAsset || '-- Search asset by name or tag --'}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">{t.maintenance?.woTitle || 'Title / Issue'} *</label>
                <input type="text" className="form-input" required value={woForm.title} onChange={e => setWoForm({...woForm, title:e.target.value})} placeholder={t.maintenance?.titlePlaceholder || 'e.g. Screen broken'} />
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
                <div className="form-group">
                  <label className="form-label">{t.maintenance?.woType || 'Type'}</label>
                  <select className="form-select" value={woForm.type} onChange={e => setWoForm({...woForm, type:e.target.value})}>
                    <option value="Repair">{t.maintenance?.typeRepair || 'Repair'}</option>
                    <option value="Preventive">{t.maintenance?.typePreventive || 'Preventive'}</option>
                    <option value="Inspection">{t.maintenance?.typeInspection || 'Inspection'}</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">{t.maintenance?.woPriority || 'Priority'}</label>
                  <select className="form-select" value={woForm.priority} onChange={e => setWoForm({...woForm, priority:e.target.value})}>
                    <option value="Critical">{t.priority?.Critical || 'Critical'}</option>
                    <option value="High">{t.priority?.High || 'High'}</option>
                    <option value="Medium">{t.priority?.Medium || 'Medium'}</option>
                    <option value="Low">{t.priority?.Low || 'Low'}</option>
                  </select>
                </div>
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
                <div className="form-group">
                  <label className="form-label">{t.maintenance?.assignTo || 'Assign To Technician'}</label>
                  <select className="form-select" value={woForm.assigned_to} onChange={e => setWoForm({...woForm, assigned_to:e.target.value})}>
                    <option value="">{t.maintenance?.unassigned || '-- Unassigned --'}</option>
                    {users.map(u => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">{t.maintenance?.scheduledDate || 'Scheduled Date'}</label>
                  <input type="date" className="form-input" value={woForm.scheduled_date} onChange={e => setWoForm({...woForm, scheduled_date:e.target.value})} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">{t.maintenance?.description || 'Description / Notes'}</label>
                <textarea className="form-input" rows="3" value={woForm.description} onChange={e => setWoForm({...woForm, description:e.target.value})} />
              </div>
              <div className="modal-actions" style={{ marginTop:20 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowWoForm(false)}>{t.common?.cancel || 'Cancel'}</button>
                <button type="submit" className="btn btn-primary">{t.common?.save || 'Save'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Schedule Form Modal */}
      {showSchedForm && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth:500 }}>
            <div className="modal-header">
              <h2>{editingSched ? (t.maintenance?.editSched || 'Edit Schedule') : (t.maintenance?.newSched || 'New PM Schedule')}</h2>
              <button className="btn-close" onClick={() => setShowSchedForm(false)}>&times;</button>
            </div>
            <form onSubmit={submitSched}>
              <div className="form-group">
                <label className="form-label">{t.maintenance?.formAsset || 'Target Asset'} *</label>
                <AssetCombobox
                  assets={assets}
                  value={schedForm.asset_id}
                  onChange={(id) => setSchedForm({...schedForm, asset_id: id})}
                  placeholder={t.maintenance?.selectAsset || '-- Search asset by name or tag --'}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">{t.maintenance?.schedTitle || 'Task Title'} *</label>
                <input type="text" className="form-input" required value={schedForm.title} onChange={e => setSchedForm({...schedForm, title:e.target.value})} placeholder={t.maintenance?.schedTitlePlaceholder || 'e.g. Clean dust filter'} />
              </div>
              <div className="form-group">
                <label className="form-label">{t.maintenance?.description || 'Description'}</label>
                <textarea className="form-input" rows="2" value={schedForm.description} onChange={e => setSchedForm({...schedForm, description:e.target.value})} />
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
                <div className="form-group">
                  <label className="form-label">{t.maintenance?.woType || 'Type'}</label>
                  <select className="form-select" value={schedForm.type} onChange={e => setSchedForm({...schedForm, type:e.target.value})}>
                    <option value="Preventive">Preventive</option>
                    <option value="Inspection">Inspection</option>
                    <option value="Calibration">Calibration</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Checklist</label>
                  <select className="form-select" value={schedForm.checklist_id} onChange={e => setSchedForm({...schedForm, checklist_id:e.target.value})}>
                    <option value="">None</option>
                    {checklists.map(cl => <option key={cl.id} value={cl.id}>{cl.title}</option>)}
                  </select>
                </div>
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
                <div className="form-group">
                  <label className="form-label">{t.maintenance?.freqDays || 'Frequency (Days)'} *</label>
                  <input type="number" className="form-input" required min="1" value={schedForm.frequency_days} onChange={e => setSchedForm({...schedForm, frequency_days:e.target.value})} />
                </div>
                <div className="form-group">
                  <label className="form-label">{t.maintenance?.firstRunDate || 'Next Run Date'} *</label>
                  <input type="date" className="form-input" required value={schedForm.next_run_date} onChange={e => setSchedForm({...schedForm, next_run_date:e.target.value})} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Line</label>
                <input type="text" className="form-input" value={schedForm.line_name} onChange={e => setSchedForm({...schedForm, line_name:e.target.value})} />
              </div>
              <div className="modal-actions" style={{ marginTop:20 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowSchedForm(false)}>{t.common?.cancel || 'Cancel'}</button>
                <button type="submit" className="btn btn-primary">{t.common?.save || 'Save'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WO Detail Modal */}
      {detailWo && (
        <WoDetailModal wo={detailWo} onClose={() => setDetailWo(null)} api={api} showToast={showToast} onRefresh={refreshAll} />
      )}
    </div>
  );
}
