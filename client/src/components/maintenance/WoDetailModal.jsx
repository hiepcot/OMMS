import { useState, useEffect } from 'react';
import { useI18n } from '../../i18n';

export default function WoDetailModal({ wo, onClose, api, showToast, onRefresh }) {
  const { t } = useI18n();
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [resolution, setResolution] = useState(wo.resolution || '');
  const [rootCause, setRootCause] = useState(wo.root_cause || '');
  const [actionTaken, setActionTaken] = useState(wo.action_taken || '');
  const [downtimeMinutes, setDowntimeMinutes] = useState(wo.downtime_minutes || 0);
  const [cost, setCost] = useState(wo.cost || 0);
  const [partsUsed, setPartsUsed] = useState(wo.parts_used || '');
  const [parts, setParts] = useState([]);
  const [stockItems, setStockItems] = useState([]);
  const [checklists, setChecklists] = useState([]);
  const [executions, setExecutions] = useState([]);
  const [partForm, setPartForm] = useState({ stock_item_id:'', quantity:1, unit_cost:0, notes:'' });
  const [checklistId, setChecklistId] = useState('');
  const [checklistItems, setChecklistItems] = useState([]);
  const [checklistResults, setChecklistResults] = useState({});

  useEffect(() => {
    api.getWoComments(wo.id).then(setComments).catch(() => {});
    api.getWorkOrderParts?.(wo.id).then(setParts).catch(() => {});
    api.getWorkOrderChecklistExecutions?.(wo.id).then(setExecutions).catch(() => {});
    api.getChecklists?.().then(setChecklists).catch(() => {});
    api.getStock?.({ limit: 500 }).then(rows => setStockItems(Array.isArray(rows) ? rows : (rows.data || []))).catch(() => {});
  }, [wo.id]);

  useEffect(() => {
    if (!checklistId) {
      setChecklistItems([]);
      setChecklistResults({});
      return;
    }
    api.getChecklistItems(checklistId).then(items => {
      setChecklistItems(items);
      setChecklistResults(Object.fromEntries(items.map(item => [
        item.id,
        { result: 'pass', value: '', notes: '' },
      ])));
    }).catch(() => {});
  }, [checklistId]);

  async function addComment() {
    if (!newComment.trim()) return;
    try {
      await api.addWoComment(wo.id, newComment);
      setNewComment('');
      const c = await api.getWoComments(wo.id);
      setComments(c);
    } catch(err) { showToast(err.message, 'error'); }
  }

  async function saveDetails() {
    try {
      await api.updateWorkOrder(wo.id, {
        resolution,
        root_cause: rootCause,
        action_taken: actionTaken,
        downtime_minutes: Number(downtimeMinutes) || 0,
        cost: Number(cost),
        parts_used: partsUsed,
      });
      showToast(t.maintenance?.woUpdated || 'Work order updated', 'success');
      onRefresh();
    } catch(err) { showToast(err.message, 'error'); }
  }

  async function consumePart(e) {
    e.preventDefault();
    if (!partForm.stock_item_id) return;
    try {
      await api.consumeWorkOrderPart(wo.id, {
        stock_item_id: partForm.stock_item_id,
        quantity: Number(partForm.quantity),
        unit_cost: Number(partForm.unit_cost) || 0,
        notes: partForm.notes,
      });
      setPartForm({ stock_item_id:'', quantity:1, unit_cost:0, notes:'' });
      const rows = await api.getWorkOrderParts(wo.id);
      setParts(rows);
      showToast('Part consumed', 'success');
      onRefresh();
    } catch(err) { showToast(err.message, 'error'); }
  }

  async function runChecklist(e) {
    e.preventDefault();
    if (!checklistId) return;
    try {
      await api.createWorkOrderChecklistExecution(wo.id, {
        checklist_id: checklistId,
        results: checklistItems.map(item => ({
          item_id: item.id,
          label: item.label,
          item_type: item.item_type,
          ...(checklistResults[item.id] || { result: 'pass', value: '', notes: '' }),
        })),
      });
      setChecklistId('');
      setChecklistItems([]);
      setChecklistResults({});
      const rows = await api.getWorkOrderChecklistExecutions(wo.id);
      setExecutions(rows);
      showToast('Checklist recorded', 'success');
    } catch(err) { showToast(err.message, 'error'); }
  }

  const stColor = { Pending:'var(--warning)', 'In Progress':'var(--info)', Completed:'var(--success)', Cancelled:'var(--text-muted)' };
  const priColor = { Critical:'var(--danger)', High:'#ff9800', Medium:'var(--info)', Low:'var(--text-muted)' };

  return (
    <div className="modal-overlay">
      <div className="modal-content" style={{ maxWidth:700, maxHeight:'85vh', overflow:'auto' }}>
        <div className="modal-header">
          <h2>WO-{wo.id}: {wo.title}</h2>
          <button className="btn-close" onClick={onClose}>&times;</button>
        </div>

        {/* Info Grid */}
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:20 }}>
          <div style={{ padding:12, background:'var(--surface-2)', borderRadius:8 }}>
            <div style={{ fontSize:'0.75rem', color:'var(--text-muted)' }}>{t.maintenance?.woAsset || 'Asset'}</div>
            <div style={{ fontWeight:600 }}>{wo.asset_name} <span style={{ color:'var(--text-muted)', fontSize:'0.8rem' }}>{wo.asset_tag}</span></div>
          </div>
          <div style={{ padding:12, background:'var(--surface-2)', borderRadius:8 }}>
            <div style={{ fontSize:'0.75rem', color:'var(--text-muted)' }}>{t.maintenance?.woAssigned || 'Assigned'}</div>
            <div style={{ fontWeight:600 }}>{wo.assigned_to_name || 'Unassigned'}</div>
          </div>
          <div style={{ padding:12, background:'var(--surface-2)', borderRadius:8 }}>
            <div style={{ fontSize:'0.75rem', color:'var(--text-muted)' }}>{t.maintenance?.woStatus || 'Status'}</div>
            <span className="badge" style={{ background:stColor[wo.status], color:'#fff' }}>{wo.status}</span>
          </div>
          <div style={{ padding:12, background:'var(--surface-2)', borderRadius:8 }}>
            <div style={{ fontSize:'0.75rem', color:'var(--text-muted)' }}>{t.maintenance?.woPriority || 'Priority'}</div>
            <span className="badge" style={{ background:priColor[wo.priority], color:'#fff' }}>{wo.priority}</span>
          </div>
        </div>

        {wo.description && <div style={{ marginBottom:16, padding:12, background:'var(--surface-2)', borderRadius:8 }}>
          <div style={{ fontSize:'0.75rem', color:'var(--text-muted)', marginBottom:4 }}>{t.maintenance?.description || 'Description'}</div>
          <div>{wo.description}</div>
        </div>}

        {/* Resolution & Cost */}
        <div style={{ marginBottom:20, padding:16, border:'1px solid var(--border)', borderRadius:8 }}>
          <h3 style={{ fontSize:'0.9rem', marginBottom:12 }}>{t.maintenance?.resolutionDetails || 'Resolution & Cost'}</h3>
          <div className="form-group">
            <label className="form-label">{t.maintenance?.resolution || 'Resolution Notes'}</label>
            <textarea className="form-input" rows="2" value={resolution} onChange={e => setResolution(e.target.value)} />
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
            <div className="form-group">
              <label className="form-label">Root Cause</label>
              <textarea className="form-input" rows="2" value={rootCause} onChange={e => setRootCause(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Action Taken</label>
              <textarea className="form-input" rows="2" value={actionTaken} onChange={e => setActionTaken(e.target.value)} />
            </div>
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
            <div className="form-group">
              <label className="form-label">{t.maintenance?.cost || 'Cost ($)'}</label>
              <input type="number" className="form-input" min="0" step="0.01" value={cost} onChange={e => setCost(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Downtime (min)</label>
              <input type="number" className="form-input" min="0" step="1" value={downtimeMinutes} onChange={e => setDowntimeMinutes(e.target.value)} />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">{t.maintenance?.partsUsed || 'Parts Used Notes'}</label>
            <input type="text" className="form-input" value={partsUsed} onChange={e => setPartsUsed(e.target.value)} />
          </div>
          <button className="btn btn-primary btn-sm" onClick={saveDetails}>
            <span className="material-symbols-outlined icon-sm">save</span> {t.common?.save || 'Save'}
          </button>
        </div>

        <div style={{ marginBottom:20, padding:16, border:'1px solid var(--border)', borderRadius:8 }}>
          <h3 style={{ fontSize:'0.9rem', marginBottom:12 }}>Spare Parts</h3>
          <form onSubmit={consumePart} style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(110px, 1fr))', gap:8, alignItems:'end', marginBottom:12 }}>
            <div className="form-group">
              <label className="form-label">Item</label>
              <select className="form-select" value={partForm.stock_item_id} onChange={e => setPartForm({...partForm, stock_item_id:e.target.value})}>
                <option value="">Select stock item</option>
                {stockItems.map(item => (
                  <option key={item.id} value={item.id}>{item.name} ({item.quantity_on_hand || 0} {item.unit || 'PCS'})</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Qty</label>
              <input type="number" className="form-input" min="0.001" step="0.001" value={partForm.quantity} onChange={e => setPartForm({...partForm, quantity:e.target.value})} />
            </div>
            <div className="form-group">
              <label className="form-label">Unit Cost</label>
              <input type="number" className="form-input" min="0" step="0.01" value={partForm.unit_cost} onChange={e => setPartForm({...partForm, unit_cost:e.target.value})} />
            </div>
            <button className="btn btn-primary btn-sm" type="submit" disabled={!partForm.stock_item_id}>
              <span className="material-symbols-outlined icon-sm">inventory_2</span>
            </button>
          </form>
          {parts.length > 0 ? (
            <div style={{ maxHeight:130, overflow:'auto' }}>
              {parts.map(part => (
                <div key={part.id} style={{ display:'flex', justifyContent:'space-between', gap:10, padding:'7px 0', borderTop:'1px solid var(--border)' }}>
                  <span>{part.item_name} <span style={{ color:'var(--text-muted)' }}>{part.asset_tag}</span></span>
                  <span>{Number(part.quantity).toLocaleString()} {part.unit || 'PCS'} - ${Number(part.total_cost || 0).toLocaleString()}</span>
                </div>
              ))}
            </div>
          ) : <div style={{ color:'var(--text-muted)', fontSize:'0.85rem' }}>No spare parts consumed</div>}
        </div>

        <div style={{ marginBottom:20, padding:16, border:'1px solid var(--border)', borderRadius:8 }}>
          <h3 style={{ fontSize:'0.9rem', marginBottom:12 }}>Checklist Runs</h3>
          <form onSubmit={runChecklist} style={{ display:'flex', gap:8, marginBottom:12 }}>
            <select className="form-select" value={checklistId} onChange={e => setChecklistId(e.target.value)}>
              <option value="">Select checklist</option>
              {checklists.map(cl => <option key={cl.id} value={cl.id}>{cl.title}</option>)}
            </select>
            <button className="btn btn-primary btn-sm" type="submit" disabled={!checklistId}>
              <span className="material-symbols-outlined icon-sm">checklist</span>
            </button>
          </form>
          {checklistItems.length > 0 && (
            <div style={{ marginBottom:12, borderTop:'1px solid var(--border)' }}>
              {checklistItems.map(item => {
                const current = checklistResults[item.id] || { result:'pass', value:'', notes:'' };
                return (
                  <div key={item.id} style={{ display:'grid', gridTemplateColumns:'minmax(160px,1fr) 120px minmax(100px,160px)', gap:8, alignItems:'center', padding:'8px 0', borderBottom:'1px solid var(--border)' }}>
                    <div>
                      <div style={{ fontWeight:500 }}>{item.label}</div>
                      <div style={{ color:'var(--text-muted)', fontSize:'0.75rem' }}>{item.item_type || 'pass_fail'}{item.unit ? ` (${item.unit})` : ''}</div>
                    </div>
                    <select className="form-select" value={current.result} onChange={e => setChecklistResults(prev => ({ ...prev, [item.id]: { ...current, result:e.target.value } }))}>
                      <option value="pass">Pass</option>
                      <option value="fail">Fail</option>
                      <option value="na">N/A</option>
                    </select>
                    <input
                      className="form-input"
                      placeholder={item.item_type === 'measurement' ? 'Value' : 'Note'}
                      value={current.value}
                      onChange={e => setChecklistResults(prev => ({ ...prev, [item.id]: { ...current, value:e.target.value } }))}
                    />
                  </div>
                );
              })}
            </div>
          )}
          {executions.length > 0 ? executions.map(ex => (
            <div key={ex.id} style={{ display:'flex', justifyContent:'space-between', gap:10, padding:'7px 0', borderTop:'1px solid var(--border)' }}>
              <span>{ex.checklist_title || `Checklist ${ex.checklist_id}`}</span>
              <span style={{ color: ex.failed_count > 0 ? 'var(--danger)' : 'var(--success)', fontWeight:600 }}>
                {ex.status} - {ex.passed_count || 0}/{(ex.passed_count || 0) + (ex.failed_count || 0)} pass
              </span>
            </div>
          )) : <div style={{ color:'var(--text-muted)', fontSize:'0.85rem' }}>No checklist runs recorded</div>}
        </div>

        {/* Comments */}
        <div style={{ borderTop:'1px solid var(--border)', paddingTop:16 }}>
          <h3 style={{ fontSize:'0.9rem', marginBottom:12 }}>
            <span className="material-symbols-outlined icon-sm" style={{ verticalAlign:'middle' }}>chat</span>{' '}
            {t.maintenance?.comments || 'Activity Log'} ({comments.length})
          </h3>
          <div style={{ maxHeight:200, overflow:'auto', marginBottom:12 }}>
            {comments.map(c => (
              <div key={c.id} style={{ padding:'8px 12px', marginBottom:8, background:'var(--surface-2)', borderRadius:8, fontSize:'0.85rem' }}>
                <div style={{ display:'flex', justifyContent:'space-between', marginBottom:4 }}>
                  <strong>{c.user_name}</strong>
                  <span style={{ color:'var(--text-muted)', fontSize:'0.75rem' }}>{new Date(c.created_at).toLocaleString()}</span>
                </div>
                <div>{c.comment}</div>
              </div>
            ))}
            {comments.length === 0 && <div style={{ color:'var(--text-muted)', textAlign:'center', padding:16 }}>No comments yet</div>}
          </div>
          <div style={{ display:'flex', gap:8 }}>
            <input className="form-input" placeholder={t.maintenance?.addComment || 'Add a comment...'} value={newComment}
              onChange={e => setNewComment(e.target.value)} onKeyDown={e => e.key === 'Enter' && addComment()} />
            <button className="btn btn-primary btn-sm" onClick={addComment} disabled={!newComment.trim()}>
              <span className="material-symbols-outlined icon-sm">send</span>
            </button>
          </div>
        </div>

        <div className="modal-actions" style={{ marginTop:20 }}>
          <button className="btn btn-ghost" onClick={onClose}>{t.common?.close || 'Close'}</button>
        </div>
      </div>
    </div>
  );
}
