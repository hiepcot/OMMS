import { useState } from 'react';
import { useI18n } from '../../i18n';
import AssetCombobox from './AssetCombobox';

const sevColors = { Critical:'var(--danger)', High:'#ff9800', Medium:'var(--info)', Low:'var(--text-muted)' };
const stColors = { Open:'var(--warning)', Investigating:'var(--info)', Resolved:'var(--success)', Closed:'var(--text-muted)' };

export default function IncidentsTab({ incidents, assets, users, isAdmin, onRefresh, api, showToast }) {
  const { t } = useI18n();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title:'', description:'', severity:'Medium', asset_id:'', assigned_to:'', line_name:'', downtime_minutes:'' });

  async function submit(e) {
    e.preventDefault();
    try {
      await api.createIncident(form);
      showToast(t.maintenance?.incidentCreated || 'Incident reported', 'success');
      setShowForm(false);
      onRefresh();
    } catch(err) { showToast(err.message, 'error'); }
  }

  async function updateStatus(id, status) {
    try {
      await api.updateIncident(id, { status });
      showToast('Updated', 'success');
      onRefresh();
    } catch(err) { showToast(err.message, 'error'); }
  }

  async function deleteInc(id) {
    if (!confirm(t.common?.confirm || 'Confirm?')) return;
    try { await api.deleteIncident(id); showToast('Deleted', 'success'); onRefresh(); }
    catch(err) { showToast(err.message, 'error'); }
  }

  async function createWorkOrder(incident) {
    try {
      await api.createIncidentWorkOrder(incident.id);
      showToast('Work order created', 'success');
      onRefresh();
    } catch(err) { showToast(err.message, 'error'); }
  }

  return (
    <>
      {isAdmin && (
        <div style={{ marginBottom: 16, display:'flex', justifyContent:'flex-end' }}>
          <button className="btn btn-primary" onClick={() => { setForm({ title:'', description:'', severity:'Medium', asset_id:'', assigned_to:'', line_name:'', downtime_minutes:'' }); setShowForm(true); }}>
            <span className="material-symbols-outlined">add</span> {t.maintenance?.reportIncident || 'Report Incident'}
          </button>
        </div>
      )}
      <div className="card">
        <table className="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>{t.maintenance?.incTitle || 'Incident'}</th>
              <th>{t.maintenance?.incSeverity || 'Severity'}</th>
              <th>{t.maintenance?.woAsset || 'Asset'}</th>
              <th>{t.maintenance?.incReporter || 'Reporter'}</th>
              <th>{t.maintenance?.woAssigned || 'Assigned'}</th>
              <th>{t.maintenance?.woStatus || 'Status'}</th>
              <th>{t.maintenance?.incDowntime || 'Downtime'}</th>
              {isAdmin && <th>{t.common?.actions || 'Actions'}</th>}
            </tr>
          </thead>
          <tbody>
            {incidents.map(inc => (
              <tr key={inc.id}>
                <td><strong>INC-{inc.id}</strong></td>
                <td>
                  <div style={{ fontWeight:500 }}>{inc.title}</div>
                  <div style={{ fontSize:'0.8rem', color:'var(--text-muted)', maxWidth:200, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{inc.description}</div>
                </td>
                <td><span className="badge" style={{ background:sevColors[inc.severity], color:'#fff' }}>{inc.severity}</span></td>
                <td>{inc.asset_name || '—'}</td>
                <td>{inc.reported_by_name || '—'}</td>
                <td>{inc.assigned_to_name || <span style={{ color:'var(--text-muted)' }}>—</span>}</td>
                <td>
                  {isAdmin ? (
                    <select className="form-select" style={{ padding:'2px 8px', fontSize:'0.8rem', height:'auto', color:stColors[inc.status], fontWeight:600 }}
                      value={inc.status} onChange={e => updateStatus(inc.id, e.target.value)}>
                      <option value="Open">Open</option>
                      <option value="Investigating">Investigating</option>
                      <option value="Resolved">Resolved</option>
                      <option value="Closed">Closed</option>
                    </select>
                  ) : (
                    <span style={{ color:stColors[inc.status], fontWeight:600 }}>{inc.status}</span>
                  )}
                </td>
                <td>{inc.downtime_minutes ? `${inc.downtime_minutes} min` : '—'}</td>
                {isAdmin && (
                  <td>
                    <div style={{ display:'flex', gap:4 }}>
                      {!inc.work_order_id && inc.asset_id && (
                        <button className="btn btn-ghost btn-sm" onClick={() => createWorkOrder(inc)} title="Create work order">
                          <span className="material-symbols-outlined icon-sm">build</span>
                        </button>
                      )}
                      {inc.work_order_id && <span className="badge" style={{ background:'var(--surface-2)' }}>WO-{inc.work_order_id}</span>}
                      <button className="btn btn-ghost btn-sm" style={{ color:'var(--danger)' }} onClick={() => deleteInc(inc.id)}>
                        <span className="material-symbols-outlined icon-sm">delete</span>
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {incidents.length === 0 && (
              <tr><td colSpan={9} style={{ textAlign:'center', padding:40, color:'var(--text-muted)' }}>{t.maintenance?.noIncidents || 'No incidents reported'}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {showForm && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth:550 }}>
            <div className="modal-header">
              <h2>{t.maintenance?.reportIncident || 'Report Incident'}</h2>
              <button className="btn-close" onClick={() => setShowForm(false)}>&times;</button>
            </div>
            <form onSubmit={submit}>
              <div className="form-group">
                <label className="form-label">{t.maintenance?.incTitle || 'Incident Title'} *</label>
                <input type="text" className="form-input" required value={form.title} onChange={e => setForm({...form, title:e.target.value})} />
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
                <div className="form-group">
                  <label className="form-label">{t.maintenance?.incSeverity || 'Severity'}</label>
                  <select className="form-select" value={form.severity} onChange={e => setForm({...form, severity:e.target.value})}>
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">{t.maintenance?.woAsset || 'Asset'}</label>
                  <AssetCombobox
                    assets={assets}
                    value={form.asset_id}
                    onChange={(id) => setForm({...form, asset_id: id})}
                    placeholder={t.maintenance?.selectAsset || '-- Search asset --'}
                  />
                </div>
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
                <div className="form-group">
                  <label className="form-label">Line</label>
                  <input type="text" className="form-input" value={form.line_name || ''} onChange={e => setForm({...form, line_name:e.target.value})} />
                </div>
                <div className="form-group">
                  <label className="form-label">Downtime (min)</label>
                  <input type="number" className="form-input" min="0" step="1" value={form.downtime_minutes || ''} onChange={e => setForm({...form, downtime_minutes:e.target.value})} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">{t.maintenance?.assignTo || 'Assign To'}</label>
                <select className="form-select" value={form.assigned_to} onChange={e => setForm({...form, assigned_to:e.target.value})}>
                  <option value="">—</option>
                  {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">{t.maintenance?.description || 'Description'}</label>
                <textarea className="form-input" rows="3" value={form.description} onChange={e => setForm({...form, description:e.target.value})} />
              </div>
              <div className="modal-actions" style={{ marginTop:20 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)}>{t.common?.cancel || 'Cancel'}</button>
                <button type="submit" className="btn btn-primary">{t.common?.save || 'Save'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
