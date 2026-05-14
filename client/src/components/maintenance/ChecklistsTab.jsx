import { useState, useEffect } from 'react';
import { useI18n } from '../../i18n';
import api from '../../api';   // default export

const catColors = {
  General:      'var(--text-muted)',
  'Daily Check':'var(--info)',
  'Weekly PM':  '#8b5cf6',
  'Monthly PM': '#0ea5e9',
  'Quarterly PM':'#f59e0b',
  'DR/BCP':     'var(--danger)',
  Security:     'var(--success)',
};

// ─── Item Editor Modal ────────────────────────────────────────────────────────
function ItemEditor({ checklist, onClose, showToast }) {
  const [items, setItems]     = useState([]);
  const [itemForm, setItemForm] = useState({ label:'', item_type:'pass_fail', unit:'', min_value:'', max_value:'' });
  const [loading, setLoading]  = useState(true);

  useEffect(() => {
    api.getChecklistItems(checklist.id)
      .then(setItems)
      .catch(e => showToast(e.message, 'error'))
      .finally(() => setLoading(false));
  }, [checklist.id]);

  async function addItem() {
    if (!itemForm.label.trim()) return;
    try {
      const item = await api.addChecklistItem(checklist.id, itemForm);
      setItems(prev => [...prev, item]);
      setItemForm({ label:'', item_type:'pass_fail', unit:'', min_value:'', max_value:'' });
    } catch(e) { showToast(e.message, 'error'); }
  }

  async function deleteItem(itemId) {
    try {
      await api.deleteChecklistItem(checklist.id, itemId);
      setItems(prev => prev.filter(i => i.id !== itemId));
    } catch(e) { showToast(e.message, 'error'); }
  }

  return (
    <div className="modal-overlay">
      <div className="modal-content" style={{ maxWidth: 820 }}>
        <div className="modal-header">
          <h2>
            <span className="material-symbols-outlined icon-sm" style={{ verticalAlign:'middle', marginRight:6 }}>checklist</span>
            {checklist.title}
          </h2>
          <button className="btn-close" onClick={onClose}>&times;</button>
        </div>

        <div style={{ display:'flex', gap:8, marginBottom:12 }}>
          <span style={{ padding:'3px 12px', borderRadius:12, fontSize:'0.78rem', fontWeight:700,
            background:(catColors[checklist.category]||'var(--border)')+'33',
            color: catColors[checklist.category]||'var(--text-muted)' }}>
            {checklist.category}
          </span>
        </div>

        {checklist.description && (
          <p style={{ fontSize:'0.85rem', color:'var(--text-muted)', marginBottom:16 }}>{checklist.description}</p>
        )}

        <h3 style={{ fontSize:'0.88rem', marginBottom:8, color:'var(--text-muted)' }}>
          STEPS ({items.length})
        </h3>

        {loading ? <div style={{ textAlign:'center', padding:24 }}><div className="spinner" /></div> : (
          <div style={{ maxHeight:280, overflowY:'auto', marginBottom:12 }}>
            {items.map((item, idx) => (
              <div key={item.id} style={{ display:'flex', alignItems:'center', gap:10,
                padding:'9px 12px', marginBottom:4, background:'var(--surface-2)', borderRadius:8 }}>
                <span style={{ minWidth:24, height:24, borderRadius:'50%', background:'var(--surface-3)',
                  display:'flex', alignItems:'center', justifyContent:'center',
                  fontSize:'0.72rem', fontWeight:700, color:'var(--text-muted)' }}>{idx+1}</span>
                <span style={{ flex:1 }}>{item.label}</span>
                <span className="badge" style={{ background:'var(--surface-3)', color:'var(--text-muted)' }}>
                  {item.item_type || 'pass_fail'}{item.unit ? ` - ${item.unit}` : ''}
                </span>
                <button className="btn btn-ghost btn-sm" style={{ color:'var(--danger)', padding:'2px 6px' }}
                  onClick={() => deleteItem(item.id)}>
                  <span className="material-symbols-outlined icon-sm">delete</span>
                </button>
              </div>
            ))}
            {items.length === 0 && (
              <div style={{ textAlign:'center', padding:32, color:'var(--text-muted)' }}>
                <span className="material-symbols-outlined" style={{ fontSize:40, display:'block', opacity:0.3, marginBottom:8 }}>playlist_add</span>
                No steps yet — add your first step below
              </div>
            )}
          </div>
        )}

        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(110px, 1fr))', gap:8, alignItems:'end' }}>
          <input className="form-input" placeholder="Add a step..."
            value={itemForm.label} onChange={e => setItemForm({...itemForm, label:e.target.value})}
            onKeyDown={e => e.key === 'Enter' && addItem()} />
          <select className="form-select" value={itemForm.item_type} onChange={e => setItemForm({...itemForm, item_type:e.target.value})}>
            <option value="pass_fail">Pass/Fail</option>
            <option value="measurement">Measurement</option>
            <option value="text">Text</option>
          </select>
          <input className="form-input" placeholder="Unit" value={itemForm.unit} onChange={e => setItemForm({...itemForm, unit:e.target.value})} />
          <input className="form-input" type="number" placeholder="Min" value={itemForm.min_value} onChange={e => setItemForm({...itemForm, min_value:e.target.value})} />
          <input className="form-input" type="number" placeholder="Max" value={itemForm.max_value} onChange={e => setItemForm({...itemForm, max_value:e.target.value})} />
          <button className="btn btn-primary btn-sm" onClick={addItem} disabled={!itemForm.label.trim()}>
            <span className="material-symbols-outlined icon-sm">add</span>
          </button>
        </div>

        <div className="modal-actions" style={{ marginTop:20 }}>
          <button className="btn btn-ghost" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

// ─── Main ChecklistsTab ───────────────────────────────────────────────────────
export default function ChecklistsTab({ isAdmin, showToast }) {
  const { t } = useI18n();
  const [checklists, setChecklists] = useState([]);
  const [loading, setLoading]       = useState(true);
  const [showForm, setShowForm]     = useState(false);
  const [editItem, setEditItem]     = useState(null);
  const [filterCat, setFilterCat]   = useState('');
  const [form, setForm]             = useState({ title:'', description:'', category:'General' });

  const categories = ['General','Daily Check','Weekly PM','Monthly PM','Quarterly PM','DR/BCP','Security'];

  useEffect(() => { loadChecklists(); }, []);

  async function loadChecklists() {
    setLoading(true);
    try { setChecklists(await api.getChecklists()); }
    catch(e) { showToast(e.message, 'error'); }
    finally { setLoading(false); }
  }

  async function submit(e) {
    e.preventDefault();
    try {
      await api.createChecklist(form);
      showToast('Checklist created', 'success');
      setShowForm(false);
      setForm({ title:'', description:'', category:'General' });
      loadChecklists();
    } catch(e) { showToast(e.message, 'error'); }
  }

  async function deleteChecklist(id) {
    if (!confirm('Delete this checklist and all its steps?')) return;
    try { await api.deleteChecklist(id); showToast('Deleted', 'success'); loadChecklists(); }
    catch(e) { showToast(e.message, 'error'); }
  }

  const filtered = filterCat ? checklists.filter(c => c.category === filterCat) : checklists;

  return (
    <>
      {/* Toolbar */}
      <div style={{ display:'flex', gap:12, marginBottom:16, alignItems:'center', flexWrap:'wrap' }}>
        <select className="form-select" style={{ width:160 }} value={filterCat} onChange={e => setFilterCat(e.target.value)}>
          <option value="">All Categories</option>
          {categories.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <div style={{ flex:1 }} />
        {isAdmin && (
          <button className="btn btn-primary" onClick={() => { setForm({ title:'', description:'', category:'General' }); setShowForm(true); }}>
            <span className="material-symbols-outlined">add</span>
            {t.maintenance?.newChecklist || 'New Checklist'}
          </button>
        )}
      </div>

      {/* Category filter pills */}
      {checklists.length > 0 && (
        <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginBottom:16 }}>
          {categories.map(cat => {
            const count = checklists.filter(c => c.category === cat).length;
            if (!count) return null;
            return (
              <button key={cat} onClick={() => setFilterCat(filterCat === cat ? '' : cat)}
                style={{ padding:'3px 12px', borderRadius:20, cursor:'pointer', fontSize:'0.78rem', fontWeight:600,
                  border:`1px solid ${catColors[cat]||'var(--border)'}`,
                  background: filterCat === cat ? (catColors[cat]||'var(--border)') : 'transparent',
                  color: filterCat === cat ? '#fff' : (catColors[cat]||'var(--text-muted)') }}>
                {cat} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* Card Grid */}
      {loading ? (
        <div className="loading-center"><div className="spinner" /></div>
      ) : (
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(290px,1fr))', gap:16 }}>
          {filtered.map(cl => (
            <div key={cl.id} className="card" style={{ padding:0, overflow:'hidden', cursor:'pointer',
              transition:'transform 0.15s, box-shadow 0.15s' }}
              onClick={() => setEditItem(cl)}
              onMouseEnter={e => { e.currentTarget.style.transform='translateY(-3px)'; e.currentTarget.style.boxShadow='0 8px 24px rgba(0,0,0,0.3)'; }}
              onMouseLeave={e => { e.currentTarget.style.transform='none'; e.currentTarget.style.boxShadow=''; }}>
              {/* Top color bar */}
              <div style={{ height:4, background: catColors[cl.category]||'var(--border)' }} />
              <div style={{ padding:16 }}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:8 }}>
                  <h3 style={{ fontSize:'0.92rem', fontWeight:600, margin:0, flex:1, marginRight:8 }}>{cl.title}</h3>
                  <span style={{ padding:'2px 10px', borderRadius:12, fontSize:'0.7rem', fontWeight:700, whiteSpace:'nowrap',
                    background:(catColors[cl.category]||'var(--border)')+'22',
                    color: catColors[cl.category]||'var(--text-muted)' }}>
                    {cl.category}
                  </span>
                </div>

                {cl.description && (
                  <p style={{ fontSize:'0.8rem', color:'var(--text-muted)', marginBottom:12,
                    overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                    {cl.description}
                  </p>
                )}

                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                  <span style={{ fontSize:'0.8rem', color:'var(--text-muted)', display:'flex', alignItems:'center', gap:4 }}>
                    <span className="material-symbols-outlined" style={{ fontSize:15 }}>checklist</span>
                    {cl.item_count || 0} steps
                  </span>
                  <div style={{ display:'flex', gap:4 }} onClick={e => e.stopPropagation()}>
                    <button className="btn btn-ghost btn-sm" title="Edit steps" onClick={() => setEditItem(cl)}>
                      <span className="material-symbols-outlined icon-sm">edit_note</span>
                    </button>
                    {isAdmin && (
                      <button className="btn btn-ghost btn-sm" style={{ color:'var(--danger)' }} onClick={() => deleteChecklist(cl.id)}>
                        <span className="material-symbols-outlined icon-sm">delete</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}

          {filtered.length === 0 && (
            <div style={{ gridColumn:'1/-1', textAlign:'center', padding:48, color:'var(--text-muted)' }}>
              <span className="material-symbols-outlined" style={{ fontSize:56, display:'block', marginBottom:8, opacity:0.25 }}>checklist</span>
              <div style={{ fontWeight:500 }}>{t.maintenance?.noChecklists || 'No checklists found'}</div>
              {isAdmin && (
                <button className="btn btn-primary" style={{ marginTop:16 }}
                  onClick={() => { setForm({ title:'', description:'', category:'General' }); setShowForm(true); }}>
                  <span className="material-symbols-outlined">add</span> Create First Checklist
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Create Form */}
      {showForm && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth:460 }}>
            <div className="modal-header">
              <h2>New Checklist Template</h2>
              <button className="btn-close" onClick={() => setShowForm(false)}>&times;</button>
            </div>
            <form onSubmit={submit}>
              <div className="form-group">
                <label className="form-label">Title *</label>
                <input type="text" className="form-input" required value={form.title}
                  onChange={e => setForm({...form, title:e.target.value})}
                  placeholder="e.g. Daily Network Health Check" />
              </div>
              <div className="form-group">
                <label className="form-label">Category</label>
                <select className="form-select" value={form.category} onChange={e => setForm({...form, category:e.target.value})}>
                  {categories.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Description</label>
                <textarea className="form-input" rows="2" value={form.description}
                  onChange={e => setForm({...form, description:e.target.value})}
                  placeholder="Brief description..." />
              </div>
              <div className="modal-actions" style={{ marginTop:20 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)}>
                  {t.common?.cancel || 'Cancel'}
                </button>
                <button type="submit" className="btn btn-primary">{t.common?.save || 'Save'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Item Editor */}
      {editItem && (
        <ItemEditor
          checklist={editItem}
          showToast={showToast}
          onClose={() => { setEditItem(null); loadChecklists(); }}
        />
      )}
    </>
  );
}
