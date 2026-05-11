import { useState, useEffect } from 'react';
import { useI18n } from '../../i18n';

export default function WoDetailModal({ wo, onClose, api, showToast, onRefresh }) {
  const { t } = useI18n();
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [resolution, setResolution] = useState(wo.resolution || '');
  const [cost, setCost] = useState(wo.cost || 0);
  const [partsUsed, setPartsUsed] = useState(wo.parts_used || '');

  useEffect(() => {
    api.getWoComments(wo.id).then(setComments).catch(() => {});
  }, [wo.id]);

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
      await api.updateWorkOrder(wo.id, { resolution, cost: Number(cost), parts_used: partsUsed });
      showToast(t.maintenance?.woUpdated || 'Work order updated', 'success');
      onRefresh();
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
              <label className="form-label">{t.maintenance?.cost || 'Cost ($)'}</label>
              <input type="number" className="form-input" min="0" step="0.01" value={cost} onChange={e => setCost(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">{t.maintenance?.partsUsed || 'Parts Used'}</label>
              <input type="text" className="form-input" value={partsUsed} onChange={e => setPartsUsed(e.target.value)} />
            </div>
          </div>
          <button className="btn btn-primary btn-sm" onClick={saveDetails}>
            <span className="material-symbols-outlined icon-sm">save</span> {t.common?.save || 'Save'}
          </button>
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
