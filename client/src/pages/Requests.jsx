import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useI18n } from '../i18n'
import api from '../api'

const PRIORITY_COLOR = { Critical:'#f87171', High:'#fbbf24', Medium:'#60a5fa', Low:'#6b7280' }
const TYPE_ICONS = { 'New Equipment':'add_box', 'Repair':'build', 'Replace':'swap_horiz', 'Return':'assignment_return', 'Transfer':'swap_vert' }
const STAGE_COLOR = {
  pending_approval:'#fbbf24', approved:'#4edea3',
  forwarded_it:'#60a5fa', forwarded_maint:'#a78bfa', forwarded_admin:'#f97316', forwarded_external:'#94a3b8',
  resolved:'#4edea3', rejected:'#f87171',
}
const OB_STATUS_COLOR = { 'Pending':'#fbbf24','In Progress':'#60a5fa','Completed':'#4edea3','Rejected':'#f87171' }
const SW_OPTIONS = ['Office 365','SAP','AutoCAD','Adobe CC','Misa','Zalo PC','Skype']
const STAGE_LABEL = (t) => t('employee.stage') || {}
const ACTION_LABEL = (t) => t('employee.action') || {}

export default function Requests() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const { t } = useI18n()
  const isManager = ['SuperAdmin','Admin','SuperUser'].includes(user?.role)
  const isHR = ['SuperAdmin','Admin'].includes(user?.role) || user?.department_name?.toLowerCase().includes('hr') || user?.department_name?.toLowerCase().includes('nhân sự') || user?.department_name?.toLowerCase().includes('ບຸກຄະລາກອນ')
  const isIT = ['SuperAdmin','Admin'].includes(user?.role) || user?.department_name?.toLowerCase().includes('it')

  const [activeTab, setActiveTab]   = useState('it')

  // IT Requests state
  const [requests, setRequests]     = useState([])
  const [loading, setLoading]       = useState(true)
  const [showForm, setShowForm]     = useState(false)
  const [selected, setSelected]     = useState(null)
  const [workflow, setWorkflow]     = useState([])
  const [actionModal, setActionModal] = useState(null)
  const [actionNote, setActionNote] = useState('')
  const [forwardTo, setForwardTo]   = useState('IT')
  const [submitting, setSubmitting] = useState(false)
  const [form, setForm] = useState({ title:'', description:'', type:'New Equipment', priority:'Medium', cc_emails:'' })

  // Onboarding state
  const [obList, setObList]         = useState([])
  const [obLoading, setObLoading]   = useState(false)
  const [obForm, setObForm]         = useState({ full_name:'', position:'', department_name:'', manager_name:'', manager_email:'', mobile_phone:'', office_phone:'', start_date:'', software:{}, other_requirements:'' })
  const [obShowForm, setObShowForm] = useState(false)
  const [obSelected, setObSelected] = useState(null)
  const [obSubmitting, setObSubmitting] = useState(false)
  // IT Completion modal
  const [obCompleteModal, setObCompleteModal] = useState(null)
  const [completeForm, setCompleteForm] = useState({ email:'', it_notes:'', software:{}, assigned_asset_ids:[] })
  const [completing, setCompleting] = useState(false)
  const [availableAssets, setAvailableAssets] = useState([])
  const [availableAssetCount, setAvailableAssetCount] = useState(0)
  const [availableAssetsLoading, setAvailableAssetsLoading] = useState(false)
  // Offboarding state
  const [offList, setOffList]           = useState([])
  const [offLoading, setOffLoading]     = useState(false)
  const [offShowForm, setOffShowForm]   = useState(false)
  const [offSelected, setOffSelected]   = useState(null)
  const [offSubmitting, setOffSubmitting] = useState(false)
  const [offConfirmModal, setOffConfirmModal] = useState(null) // { req }
  const [offConfirming, setOffConfirming]     = useState(false)
  const [offForm, setOffForm] = useState({ full_name:'', offboard_email:'', department_name:'', offboard_reason:'', last_work_date:'' })
  // Smart lookup state
  const [offSearch, setOffSearch]       = useState('')
  const [offSuggestions, setOffSuggestions] = useState([])
  const [offLooking, setOffLooking]     = useState(false)
  const [offAssets, setOffAssets]       = useState([])      // assets to reclaim
  const [offAssetLoading, setOffAssetLoading] = useState(false)
  const [offPersonnelAsset, setOffPersonnelAsset] = useState(null)
  const [offUserFound, setOffUserFound] = useState(false)
  const [offRosterId, setOffRosterId]   = useState(null)  // staff_roster.id FK
  // IT confirm modal — asset list
  const [offConfirmAssets, setOffConfirmAssets]         = useState([])
  const [offConfirmAssetLoading, setOffConfirmAssetLoading] = useState(false)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      const res = await api.getRequests({ limit:200 })
      setRequests(res.data || [])
    } catch { showToast(t('requests.loadError'), 'error') }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  const loadOb = useCallback(async () => {
    try { setObLoading(true); const all = await api.getEmployeeRequests(); setObList(all.filter(r=>!r.type||r.type==='onboarding')) }
    catch { showToast(t('employee.loadObError'),'error') }
    finally { setObLoading(false) }
  }, [])
  useEffect(() => { loadOb() }, [loadOb])

  const loadOff = useCallback(async () => {
    try { setOffLoading(true); const all = await api.getEmployeeRequests(); setOffList(all.filter(r=>r.type==='offboarding')) }
    catch { showToast(t('employee.loadOffError'),'error') }
    finally { setOffLoading(false) }
  }, [])
  useEffect(() => { loadOff() }, [loadOff])

  useEffect(() => {
    if (!obSelected || obSelected.status === 'Completed') {
      setAvailableAssetCount(0)
      return
    }

    api.getAssignableOnboardingAssets()
      .then(rows => setAvailableAssetCount(Array.isArray(rows) ? rows.length : 0))
      .catch(() => setAvailableAssetCount(0))
  }, [obSelected])

  useEffect(() => {
    if (!obCompleteModal) {
      setAvailableAssets([])
      return
    }

    setAvailableAssetsLoading(true)
    api.getAssignableOnboardingAssets()
      .then(rows => {
        const list = Array.isArray(rows) ? rows : []
        setAvailableAssetCount(list.length)
        setAvailableAssets(list)
      })
      .catch(() => setAvailableAssets([]))
      .finally(() => setAvailableAssetsLoading(false))
  }, [obCompleteModal])

  // Load asset list when IT opens the confirm modal
  useEffect(() => {
    if (!offConfirmModal?.req?.offboard_email) { setOffConfirmAssets([]); return }
    setOffConfirmAssetLoading(true)
    api.getAssetsByEmail(offConfirmModal.req.offboard_email)
      .then(r => setOffConfirmAssets(r.assets || []))
      .catch(() => setOffConfirmAssets([]))
      .finally(() => setOffConfirmAssetLoading(false))
  }, [offConfirmModal])

  async function handleObCreate(e) {
    e.preventDefault(); setObSubmitting(true)
    try {
      await api.createEmployeeRequest({ ...obForm, software_requirements: Object.keys(obForm.software).filter(k=>obForm.software[k]) })
      showToast('✅ ' + t('employee.obSent'),'success')
      setObShowForm(false)
      setObForm({ full_name:'', position:'', department_name:'', manager_name:'', manager_email:'', mobile_phone:'', office_phone:'', start_date:'', software:{}, other_requirements:'' })
      loadOb()
    } catch(err) { showToast('❌ '+err.message,'error') }
    finally { setObSubmitting(false) }
  }
  async function handleObStatus(id, status, notes) {
    try { await api.updateEmployeeRequest(id,{status,it_notes:notes,assigned_to:user.id}); showToast(t('common.updated'),'success'); setObSelected(null); loadOb() }
    catch(err){ showToast('❌ '+err.message,'error') }
  }
  function openCompleteModal(req) {
    if (req.status === 'Completed') return
    const requestedSoftware = typeof req.software_requirements === 'string'
      ? JSON.parse(req.software_requirements || '[]')
      : (req.software_requirements || [])
    const softwareState = Object.fromEntries(
      requestedSoftware.filter(Boolean).map(sw => [sw, true])
    )
    setObCompleteModal({ req })
    // Pre-fill email from manager_email if available
    setCompleteForm({ email: req.email || '', it_notes: req.it_notes||'', software: softwareState, assigned_asset_ids:[] })
    setObSelected(null)
  }
  async function handleComplete(e) {
    e.preventDefault()
    if (!completeForm.email) { showToast(t('employee.emailRequired'),'error'); return }
    setCompleting(true)
    try {
      const provisionedSw = Object.keys(completeForm.software).filter(k => completeForm.software[k])
      await api.completeEmployeeRequest(obCompleteModal.req.id, {
        email: completeForm.email,
        provisioned_software: provisionedSw,
        assigned_asset_ids: completeForm.assigned_asset_ids,
        it_notes: completeForm.it_notes,
      })
      showToast('✅ ' + t('employee.obCompleteMsg'),'success')
      setObCompleteModal(null)
      loadOb()
      loadOff()
    } catch(err){ showToast('❌ '+err.message,'error') }
    finally { setCompleting(false) }
  }
  async function handleObDelete(id) {
    if(!confirm(t('common.confirmDelete'))) return
    try { await api.deleteEmployeeRequest(id); showToast(t('common.deleted'),'success'); loadOb() }
    catch(err){ showToast('❌ '+err.message,'error') }
  }
  const toggleOb = (sw) => setObForm(f => ({ ...f, software: { ...f.software, [sw]: !f.software[sw] } }))

  async function openDetail(req) {
    setSelected(req)
    try {
      const wf = await api.getRequestWorkflow(req.id)
      setWorkflow(wf)
    } catch { setWorkflow([]) }
  }

  async function handleCreate(e) {
    e.preventDefault(); setSubmitting(true)
    try {
      const cc = form.cc_emails ? form.cc_emails.split(',').map(s=>s.trim()).filter(Boolean) : []
      await api.createRequest({ ...form, cc_emails: cc })
      showToast('✅ ' + t('requests.sent'), 'success')
      setShowForm(false)
      setForm({ title:'', description:'', type:'New Equipment', priority:'Medium', cc_emails:'' })
      load()
    } catch (err) { showToast('❌ ' + err.message, 'error') }
    finally { setSubmitting(false) }
  }

  async function handleAction() {
    if (!actionModal) return
    setSubmitting(true)
    try {
      const { type, req } = actionModal
      if (type === 'approve')  await api.approveRequest(req.id, actionNote)
      if (type === 'reject')   await api.rejectRequest(req.id, actionNote)
      if (type === 'forward')  await api.forwardRequest(req.id, { to_team: forwardTo, note: actionNote })
      if (type === 'resolve')  await api.resolveRequest(req.id, actionNote)
      if (type === 'comment')  await api.commentRequest(req.id, actionNote)
      showToast('✅ ' + t('common.success'), 'success')
      setActionModal(null); setActionNote(''); load()
      if (selected?.id === req.id) openDetail({ ...req })
    } catch (err) { showToast('❌ ' + err.message, 'error') }
    finally { setSubmitting(false) }
  }

  // Group for Kanban
  const pending    = requests.filter(r => r.current_stage === 'pending_approval')
  const inProgress = requests.filter(r => ['approved','forwarded_it','forwarded_maint','forwarded_admin','forwarded_external'].includes(r.current_stage))
  const done       = requests.filter(r => ['resolved','rejected'].includes(r.current_stage))

  const card = { background:'var(--surface-1)', border:'1px solid var(--border)', borderRadius:10, padding:'14px 16px', marginBottom:10, cursor:'pointer', transition:'box-shadow 150ms ease' }

  if (loading && activeTab==='it') return <div className="loading-center"><div className="spinner"/></div>

  // Tab styles
  const tabStyle = (id) => ({
    padding:'8px 20px', borderRadius:8, border:'none', cursor:'pointer', fontWeight:600, fontSize:'0.85rem',
    background: activeTab===id ? 'var(--primary)' : 'var(--surface-2)',
    color: activeTab===id ? 'var(--on-primary)' : 'var(--on-surface-variant)',
    transition:'all 150ms',
  })

  return (
    <div>
      {/* Header */}
      <div className="page-header">
        <div className="page-header-actions">
          <div>
            <h1>{activeTab==='it'?`📋 ${t('requests.title')}`:activeTab==='onboarding'?`👤 ${t('employee.newHire')}`:`🚪 ${t('employee.offboardReq')}`}</h1>
            <p>{activeTab==='it'?t('requests.subtitle'):activeTab==='onboarding'?t('employee.newHire'):t('employee.offboardReq')}</p>
          </div>
          {activeTab==='it' && <button className="btn btn-primary" onClick={()=>setShowForm(true)}><span className="material-symbols-outlined">add</span> {t('requests.newRequest')}</button>}
          {activeTab==='onboarding' && isHR && <button className="btn btn-primary" onClick={()=>setObShowForm(true)}><span className="material-symbols-outlined">add</span> {t('employee.createNew')}</button>}
          {activeTab==='offboarding' && isHR && <button className="btn btn-primary" style={{background:'var(--tertiary)'}} onClick={()=>setOffShowForm(true)}><span className="material-symbols-outlined">person_remove</span> {t('employee.createOffboard')}</button>}
        </div>
        {/* Tab Bar */}
        <div style={{display:'flex',gap:8,marginTop:16}}>
          <button style={tabStyle('it')} onClick={()=>setActiveTab('it')}>{t('requests.title')}</button>
          {isHR && <button style={tabStyle('onboarding')} onClick={()=>setActiveTab('onboarding')}>{t('employee.onboarding')}</button>}
          {isHR && <button style={tabStyle('offboarding')} onClick={()=>setActiveTab('offboarding')}>{t('employee.offboarding')}</button>}
        </div>
      </div>

      {/* ═══════════════ ONBOARDING TAB ═══════════════ */}
      {activeTab==='onboarding' && (
        <div>
          {obLoading ? <div className="loading-center"><div className="spinner"/></div> : obList.length===0 ? (
            <div style={{textAlign:'center',padding:'60px 0',color:'var(--text-muted)'}}>
              <span className="material-symbols-outlined" style={{fontSize:48,display:'block',marginBottom:12,opacity:0.3}}>inbox</span>
              <p>{t('employee.noOnboarding')}</p>
            </div>
          ) : (
            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(320px,1fr))',gap:16}}>
              {obList.map(req => {
                const color = OB_STATUS_COLOR[req.status]||'#94a3b8'
                const sw = typeof req.software_requirements==='string' ? JSON.parse(req.software_requirements) : (req.software_requirements||[])
                return (
                  <div key={req.id} onClick={()=>setObSelected(req)} style={{background:'var(--surface-1)',border:'1px solid var(--border)',borderRadius:12,padding:20,display:'flex',flexDirection:'column',gap:12,cursor:'pointer',borderLeft:`4px solid ${color}`}}>
                    <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start'}}>
                      <div style={{fontWeight:600,fontSize:'1rem'}}>{req.full_name}</div>
                      <span style={{fontSize:'0.7rem',padding:'2px 8px',borderRadius:999,background:`${color}15`,color,fontWeight:600}}>{t('employee.statusLabels.' + req.status) || req.status}</span>
                    </div>
                    <div style={{fontSize:'0.82rem',color:'var(--on-surface-variant)'}}>
                      <div style={{marginBottom:4}}>💼 <strong>{req.position}</strong> — {req.department_name}</div>
                      <div style={{marginBottom:4}}>📅 {t('employee.startDate')}: <strong>{req.start_date ? new Date(req.start_date).toLocaleDateString(t('common.locale')||'en-US') : '—'}</strong></div>
                      {req.manager_name && <div>👤 {t('employee.manager')}: {req.manager_name}</div>}
                    </div>
                    {sw.length>0 && <div style={{display:'flex',flexWrap:'wrap',gap:4}}>{sw.map(s=><span key={s} style={{fontSize:'0.65rem',padding:'2px 6px',background:'var(--surface-2)',borderRadius:4}}>{s}</span>)}</div>}
                    <div style={{fontSize:'0.72rem',color:'var(--outline)',display:'flex',justifyContent:'space-between',marginTop:'auto',paddingTop:12,borderTop:'1px dashed var(--border)'}}>
                      <span>{t('employee.createdBy')}: {req.requester_name}</span>
                      <span>{new Date(req.created_at).toLocaleDateString(t('common.locale')||'en-US')}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Onboarding Create Modal */}
          {obShowForm && (
            <div className="modal-overlay" onClick={()=>setObShowForm(false)}>
              <div className="modal-container" onClick={e=>e.stopPropagation()} style={{maxWidth:600,maxHeight:'90vh',overflowY:'auto'}}>
                <div className="modal-header">
                  <div><div className="modal-title">{t('employee.newHire')}</div></div>
                  <button className="modal-close" onClick={()=>setObShowForm(false)}><span className="material-symbols-outlined">close</span></button>
                </div>
                <form onSubmit={handleObCreate}>
                  <div className="modal-body" style={{display:'flex',flexDirection:'column',gap:16}}>
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
                      <div className="form-group"><label className="form-label">{t('employee.fullName')} <span className="required">*</span></label><input className="form-input" required value={obForm.full_name} onChange={e=>setObForm(f=>({...f,full_name:e.target.value}))}/></div>
                      <div className="form-group"><label className="form-label">{t('employee.startDate')}</label><input type="date" className="form-input" value={obForm.start_date} onChange={e=>setObForm(f=>({...f,start_date:e.target.value}))}/></div>
                    </div>
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
                      <div className="form-group"><label className="form-label">{t('employee.position')}</label><input className="form-input" value={obForm.position} onChange={e=>setObForm(f=>({...f,position:e.target.value}))}/></div>
                      <div className="form-group"><label className="form-label">{t('employee.department')}</label><input className="form-input" value={obForm.department_name} onChange={e=>setObForm(f=>({...f,department_name:e.target.value}))}/></div>
                    </div>
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
                      <div className="form-group"><label className="form-label">{t('employee.manager')}</label><input className="form-input" value={obForm.manager_name} onChange={e=>setObForm(f=>({...f,manager_name:e.target.value}))}/></div>
                      <div className="form-group"><label className="form-label">{t('employee.managerEmail')}</label><input type="email" className="form-input" value={obForm.manager_email} onChange={e=>setObForm(f=>({...f,manager_email:e.target.value}))}/></div>
                    </div>
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
                      <div className="form-group"><label className="form-label">{t('employee.mobile')}</label><input className="form-input" value={obForm.mobile_phone} onChange={e=>setObForm(f=>({...f,mobile_phone:e.target.value}))}/></div>
                      <div className="form-group"><label className="form-label">{t('employee.office')}</label><input className="form-input" value={obForm.office_phone} onChange={e=>setObForm(f=>({...f,office_phone:e.target.value}))}/></div>
                    </div>
                    <div className="form-group">
                      <label className="form-label">{t('employee.software')}</label>
                      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:8,background:'var(--surface-2)',padding:12,borderRadius:8}}>
                        {SW_OPTIONS.map(sw => <label key={sw} style={{display:'flex',alignItems:'center',gap:8,fontSize:'0.82rem',cursor:'pointer'}}><input type="checkbox" checked={!!obForm.software[sw]} onChange={() => toggleOb(sw)}/>{sw}</label>)}
                      </div>
                    </div>
                    <div className="form-group"><label className="form-label">{t('employee.other')}</label><textarea className="form-textarea" rows={3} value={obForm.other_requirements} onChange={e=>setObForm(f=>({...f,other_requirements:e.target.value}))} placeholder="..."/></div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" className="btn btn-secondary" onClick={()=>setObShowForm(false)}>{t('requests.cancel')}</button>
                    <button type="submit" className="btn btn-primary" disabled={obSubmitting}>{obSubmitting?t('employee.submitting'):t('employee.submitToIt')}</button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Onboarding Detail Modal */}
          {obSelected && (
            <div className="modal-overlay" onClick={()=>setObSelected(null)}>
              <div className="modal-container" onClick={e=>e.stopPropagation()} style={{maxWidth:560}}>
                <div className="modal-header">
                  <div><div className="modal-title">{obSelected.full_name}</div><div className="modal-subtitle">Onboarding — {t('employee.statusLabels.' + obSelected.status) || obSelected.status}</div></div>
                  <button className="modal-close" onClick={()=>setObSelected(null)}><span className="material-symbols-outlined">close</span></button>
                </div>
                <div className="modal-body">
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12,background:'var(--surface-2)',padding:16,borderRadius:8,marginBottom:20}}>
                    <div><div style={{fontSize:'0.7rem',color:'var(--text-muted)'}}>{t('employee.position')}</div><div style={{fontWeight:500}}>{obSelected.position||'—'}</div></div>
                    <div><div style={{fontSize:'0.7rem',color:'var(--text-muted)'}}>{t('employee.department')}</div><div style={{fontWeight:500}}>{obSelected.department_name||'—'}</div></div>
                    <div><div style={{fontSize:'0.7rem',color:'var(--text-muted)'}}>{t('employee.manager')}</div><div>{obSelected.manager_name||'—'}</div></div>
                    <div><div style={{fontSize:'0.7rem',color:'var(--text-muted)'}}>{t('employee.startDate')}</div><div>{obSelected.start_date ? new Date(obSelected.start_date).toLocaleDateString(t('common.locale')||'en-US') : '—'}</div></div>
                    <div><div style={{fontSize:'0.7rem',color:'var(--text-muted)'}}>{t('employee.mobile')}</div><div>{obSelected.mobile_phone||'—'}</div></div>
                    <div><div style={{fontSize:'0.7rem',color:'var(--text-muted)'}}>{t('employee.office')}</div><div>{obSelected.office_phone||'—'}</div></div>
                  </div>
                  <h4 style={{fontSize:'0.85rem',marginBottom:8,borderBottom:'1px solid var(--border)',paddingBottom:4}}>{t('employee.software')}</h4>
                  <div style={{display:'flex',flexWrap:'wrap',gap:6,marginBottom:16}}>
                    {(typeof obSelected.software_requirements==='string'?JSON.parse(obSelected.software_requirements):(obSelected.software_requirements||[])).map(sw=><span key={sw} style={{fontSize:'0.75rem',padding:'4px 10px',background:'var(--primary-container)',color:'var(--primary)',borderRadius:4}}>✅ {sw}</span>)}
                  </div>
                  {obSelected.other_requirements && <div style={{marginBottom:20}}><div style={{fontSize:'0.75rem',color:'var(--text-muted)',marginBottom:4}}>{t('employee.other')}:</div><div style={{fontSize:'0.85rem',background:'var(--surface-1)',border:'1px solid var(--border)',padding:10,borderRadius:6}}>{obSelected.other_requirements}</div></div>}
                  {isIT && obSelected.status !== 'Completed' && (
                    <div style={{borderTop:'1px solid var(--border)',paddingTop:16}}>
                      <div className="form-group"><label className="form-label">{t('employee.itNotes')}</label><textarea id="ob-it-notes" className="form-textarea" rows={3} defaultValue={obSelected.it_notes} placeholder="..."/></div>
                      <div style={{marginBottom:12,padding:'10px 12px',borderRadius:8,background:'rgba(96,165,250,0.08)',border:'1px solid rgba(96,165,250,0.2)',fontSize:'0.8rem',color:'var(--text-muted)',lineHeight:1.6}}>
                        <strong style={{color:'#60a5fa'}}>Unassigned devices available:</strong> {availableAssetCount}
                        <br/>
                        Device assignment is in the next step after clicking <strong>Complete &amp; Provision Account</strong>.
                      </div>
                      <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
                        <button className="btn btn-sm" style={{background:'rgba(96,165,250,0.1)',color:'#60a5fa',border:'1px solid rgba(96,165,250,0.2)'}} onClick={()=>handleObStatus(obSelected.id,'In Progress',document.getElementById('ob-it-notes').value)}>🔄 {t('employee.inProgress')}</button>
                        <button className="btn btn-sm" style={{background:'rgba(78,222,163,0.15)',color:'#4edea3',border:'1px solid rgba(78,222,163,0.3)',fontWeight:600}} onClick={()=>openCompleteModal(obSelected)}>✅ {t('employee.provisionAccount')}</button>
                      </div>
                    </div>
                  )}
                  {obSelected.status === 'Completed' && (
                    <div style={{marginTop:20, padding:'12px', background:'rgba(78,222,163,0.1)', color:'#4edea3', borderRadius:8, textAlign:'center', fontWeight:600}}>
                      ✅ {t('employee.obCompleteMsg')}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ─── IT Completion Modal ─── */}
          {obCompleteModal && (
            <div className="modal-overlay" onClick={()=>setObCompleteModal(null)}>
              <div className="modal-container" onClick={e=>e.stopPropagation()} style={{maxWidth:560,maxHeight:'92vh',overflowY:'auto'}}>
                <div className="modal-header">
                  <div>
                    <div className="modal-title">✅ {t('employee.completed')} Onboarding</div>
                    <div className="modal-subtitle">{obCompleteModal.req.full_name} — {obCompleteModal.req.department_name}</div>
                  </div>
                  <button className="modal-close" onClick={()=>setObCompleteModal(null)}><span className="material-symbols-outlined">close</span></button>
                </div>
                <form onSubmit={handleComplete}>
                  <div className="modal-body" style={{display:'flex',flexDirection:'column',gap:16}}>
                    <div style={{background:'var(--surface-2)',borderRadius:8,padding:'12px 14px',fontSize:'0.82rem',display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
                      <div><span style={{color:'var(--text-muted)',fontSize:'0.7rem'}}>{t('employee.fullName')}</span><div style={{fontWeight:600}}>{obCompleteModal.req.full_name}</div></div>
                      <div><span style={{color:'var(--text-muted)',fontSize:'0.7rem'}}>{t('employee.department')}</span><div style={{fontWeight:600}}>{obCompleteModal.req.department_name||'—'}</div></div>
                      <div><span style={{color:'var(--text-muted)',fontSize:'0.7rem'}}>{t('employee.position')}</span><div>{obCompleteModal.req.position||'—'}</div></div>
                      <div><span style={{color:'var(--text-muted)',fontSize:'0.7rem'}}>{t('employee.startDate')}</span><div>{obCompleteModal.req.start_date ? new Date(obCompleteModal.req.start_date).toLocaleDateString(t('common.locale')||'en-US') : '—'}</div></div>
                    </div>
                    <div className="form-group">
                      <label className="form-label">📧 Company Email <span className="required">*</span></label>
                      <input type="email" className="form-input" required placeholder="new.employee@company.com" value={completeForm.email} onChange={e=>setCompleteForm(f=>({...f,email:e.target.value}))}/>
                      <p style={{margin:'4px 0 0',fontSize:'0.75rem',color:'var(--text-muted)'}}>💡 {t('users.defaultPass') || 'Default password'}: <strong>changeme</strong></p>
                    </div>
                    <div className="form-group">
                      <label className="form-label">🖥️ {t('employee.software')}</label>
                      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8,background:'var(--surface-2)',padding:12,borderRadius:8}}>
                        {SW_OPTIONS.map(sw => (
                          <label key={sw} style={{display:'flex',alignItems:'center',gap:8,fontSize:'0.82rem',cursor:'pointer'}}>
                            <input type="checkbox" checked={!!completeForm.software[sw]} onChange={()=>setCompleteForm(f=>({...f,software:{...f.software,[sw]:!f.software[sw]}}))}/>
                            {sw}
                          </label>
                        ))}
                      </div>
                    </div>
                    <div className="form-group">
                      <label className="form-label">💻 Assigned Assets</label>
                      <div style={{background:'var(--surface-2)',padding:12,borderRadius:8,border:'1px solid var(--border)',maxHeight:220,overflowY:'auto'}}>
                        {availableAssetsLoading ? (
                          <div style={{display:'flex',alignItems:'center',gap:8,fontSize:'0.82rem',color:'var(--text-muted)'}}>
                            <div className="spinner" style={{width:14,height:14,borderWidth:2}}/>
                            Loading available assets...
                          </div>
                        ) : availableAssets.length === 0 ? (
                          <div style={{fontSize:'0.82rem',color:'var(--text-muted)'}}>No unassigned assets available.</div>
                        ) : (
                          <div style={{display:'grid',gap:8}}>
                            {availableAssets.map(asset => (
                              <label key={asset.id} style={{display:'flex',alignItems:'flex-start',gap:10,fontSize:'0.82rem',cursor:'pointer'}}>
                                <input
                                  type="checkbox"
                                  checked={completeForm.assigned_asset_ids.includes(asset.id)}
                                  onChange={() => setCompleteForm(f => ({
                                    ...f,
                                    assigned_asset_ids: f.assigned_asset_ids.includes(asset.id)
                                      ? f.assigned_asset_ids.filter(id => id !== asset.id)
                                      : [...f.assigned_asset_ids, asset.id],
                                  }))}
                                />
                                <span>
                                  <strong>{asset.name}</strong>
                                  <span style={{display:'block',fontSize:'0.72rem',color:'var(--text-muted)'}}>
                                    {asset.asset_tag || 'No tag'}{asset.category_name ? ` · ${asset.category_name}` : ''}{asset.department_name ? ` · ${asset.department_name}` : ''}
                                  </span>
                                </span>
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="form-group">
                      <label className="form-label">📝 {t('employee.itNotes')}</label>
                      <textarea className="form-textarea" rows={3} placeholder="..." value={completeForm.it_notes} onChange={e=>setCompleteForm(f=>({...f,it_notes:e.target.value}))}/>
                    </div>
                    <div style={{padding:'10px 14px',borderRadius:8,background:'rgba(78,222,163,0.07)',border:'1px solid rgba(78,222,163,0.2)',fontSize:'0.8rem',color:'var(--text-muted)',lineHeight:1.6}}>
                      <strong style={{color:'#4edea3'}}>🔄 {t('employee.autoActions')}</strong><br/>
                      • {t('employee.createAccount') || 'Tạo tài khoản hệ thống'}<br/>
                      • {t('employee.assignLicense') || 'Gán license phần mềm'}<br/>
                      • {t('employee.addToRoster') || 'Thêm vào danh sách nhân sự'}
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" className="btn btn-secondary" onClick={()=>setObCompleteModal(null)}>{t('requests.cancel')}</button>
                    <button type="submit" className="btn btn-primary" disabled={completing}>
                      {completing ? <><div className="spinner" style={{width:14,height:14,borderWidth:2}}/> {t('common.loading')}</> : `✅ ${t('employee.provisionAccount')}`}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══════════════ IT REQUESTS TAB ═══════════════ */}
      {activeTab==='it' && (
        <div>

      {/* Stats */}
      <div className="stats-grid" style={{ gridTemplateColumns:'repeat(4,1fr)', marginBottom:20 }}>
        {[
          { label:t('requests.total'),         value:requests.length,   color:'var(--primary)',  icon:'confirmation_number' },
          { label:t('requests.new'),     value:pending.length,    color:'#fbbf24',         icon:'pending_actions' },
          { label:t('requests.inProgress'),        value:inProgress.length, color:'#60a5fa',         icon:'autorenew' },
          { label:t('requests.resolved'),        value:done.filter(r=>r.current_stage==='resolved').length, color:'#4edea3', icon:'task_alt' },
        ].map(s => (
          <div key={s.label} className="stat-card">
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <div>
                <div className="stat-label">{s.label}</div>
                <div className="stat-value" style={{ color:s.color }}>{s.value}</div>
              </div>
              <span className="material-symbols-outlined" style={{ fontSize:28, color:s.color, opacity:0.6 }}>{s.icon}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Kanban */}
      <div className="kanban-board">
        {[
          { label:`⏳ ${t('requests.new')}`,  items:pending,    color:'#fbbf24' },
          { label:`🔄 ${t('requests.inProgress')}`,     items:inProgress, color:'#60a5fa' },
          { label:`✅ ${t('requests.resolved')}`,     items:done,       color:'#4edea3' },
        ].map(col => (
          <div key={col.label} className="kanban-column">
            <div className="kanban-column-header" style={{ borderBottom:`2px solid ${col.color}30`, paddingBottom:10, marginBottom:12, display:'flex', justifyContent:'space-between' }}>
              <span className="kanban-column-title">{col.label}</span>
              <span className="kanban-count" style={{ background:`${col.color}18`, color:col.color }}>{col.items.length}</span>
            </div>

            {col.items.map(req => {
              const pc = PRIORITY_COLOR[req.priority] || '#60a5fa'
              const sc = STAGE_COLOR[req.current_stage] || '#6b7280'
              return (
                <div key={req.id} style={{ ...card, borderLeft:`3px solid ${pc}` }} onClick={() => openDetail(req)}>
                  {/* Title + priority */}
                  <div style={{ display:'flex', justifyContent:'space-between', marginBottom:6 }}>
                    <span style={{ fontWeight:600, fontSize:'0.875rem', color:'var(--on-surface)', flex:1, lineHeight:1.3 }}>{req.title}</span>
                    <span style={{ fontSize:'0.625rem', padding:'2px 6px', borderRadius:999, background:`${pc}18`, color:pc, flexShrink:0, marginLeft:8, fontWeight:700 }}>{req.priority}</span>
                  </div>

                  {/* Stage badge */}
                  <span style={{ display:'inline-flex', alignItems:'center', gap:4, fontSize:'0.7rem', padding:'2px 8px', borderRadius:999, background:`${sc}15`, color:sc, marginBottom:8 }}>
                    <span className="material-symbols-outlined" style={{ fontSize:11 }}>circle</span>
                    {STAGE_LABEL(t)[req.current_stage] || req.current_stage}
                  </span>

                  {/* Meta */}
                  <div style={{ display:'flex', justifyContent:'space-between', fontSize:'0.72rem', color:'var(--outline)', marginTop:6 }}>
                    <span>👤 {req.requested_by_name}</span>
                    <span>{new Date(req.created_at).toLocaleDateString(t('common.locale')||'en-US')}</span>
                  </div>

                  {/* Action buttons for managers */}
                  {isManager && req.current_stage === 'pending_approval' && (
                    <div style={{ display:'flex', gap:6, marginTop:10 }} onClick={e => e.stopPropagation()}>
                      <button className="btn btn-sm" style={{ flex:1, fontSize:'0.72rem', background:'rgba(78,222,163,0.1)', color:'#4edea3', border:'1px solid rgba(78,222,163,0.2)' }}
                        onClick={() => { setActionModal({ type:'approve', req }); setActionNote('') }}>
                        ✅ {t('common.approve')}
                      </button>
                      <button className="btn btn-sm" style={{ flex:1, fontSize:'0.72rem', background:'rgba(96,165,250,0.1)', color:'#60a5fa', border:'1px solid rgba(96,165,250,0.2)' }}
                        onClick={() => { setActionModal({ type:'forward', req }); setActionNote(''); setForwardTo('IT') }}>
                        📨 {t('common.forward')}
                      </button>
                      <button className="btn btn-sm" style={{ flex:1, fontSize:'0.72rem', background:'rgba(248,113,113,0.1)', color:'#f87171', border:'1px solid rgba(248,113,113,0.2)' }}
                        onClick={() => { setActionModal({ type:'reject', req }); setActionNote('') }}>
                        ❌ {t('common.reject')}
                      </button>
                    </div>
                  )}
                  {isManager && ['forwarded_it','forwarded_maint','forwarded_admin','forwarded_external','approved'].includes(req.current_stage) && (
                    <div style={{ display:'flex', gap:6, marginTop:10 }} onClick={e => e.stopPropagation()}>
                      <button className="btn btn-sm" style={{ flex:1, fontSize:'0.72rem', background:'rgba(78,222,163,0.1)', color:'#4edea3', border:'1px solid rgba(78,222,163,0.2)' }}
                        onClick={() => { setActionModal({ type:'resolve', req }); setActionNote('') }}>
                        🎉 {t('common.complete')}
                      </button>
                    </div>
                  )}
                </div>
              )
            })}

            {col.items.length === 0 && (
              <div style={{ padding:'30px 16px', textAlign:'center', color:'var(--outline)', fontSize:'0.8rem', border:'1px dashed var(--border)', borderRadius:10 }}>
                <span className="material-symbols-outlined" style={{ fontSize:28, display:'block', marginBottom:8, opacity:0.4 }}>inbox</span>
                {t('requests.noTickets')}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* ── Create Request Modal ── */}
      {showForm && (
        <div className="modal-overlay" onClick={() => setShowForm(false)}>
          <div className="modal-container" onClick={e => e.stopPropagation()} style={{ maxWidth:520 }}>
            <div className="modal-header">
              <div>
                <div className="modal-title">{t('requests.newRequest')}</div>
                <div className="modal-subtitle">{t('requests.subtitle')}</div>
              </div>
              <button className="modal-close" onClick={() => setShowForm(false)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="modal-body" style={{ display:'flex', flexDirection:'column', gap:16 }}>
                <div className="form-group">
                  <label className="form-label">{t('requests.requestTitle')} <span className="required">*</span></label>
                  <input className="form-input" required value={form.title} onChange={e=>setForm(f=>({...f,title:e.target.value}))} placeholder={t('requests.requestTitle')} />
                </div>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                  <div className="form-group">
                    <label className="form-label">{t('requests.type')}</label>
                    <select className="form-select" value={form.type} onChange={e=>setForm(f=>({...f,type:e.target.value}))}>
                      {Object.keys(TYPE_ICONS).map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">{t('requests.priority')}</label>
                    <select className="form-select" value={form.priority} onChange={e=>setForm(f=>({...f,priority:e.target.value}))}>
                      {Object.keys(PRIORITY_COLOR).map(p => <option key={p} value={p}>{t(`priority.${p}`)}</option>)}
                    </select>
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">{t('requests.description')}</label>
                  <textarea className="form-textarea" rows={4} value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))} placeholder="..." />
                </div>
                <div className="form-group">
                  <label className="form-label">{t('employee.managerEmail')} (CC)</label>
                  <input className="form-input" value={form.cc_emails} onChange={e=>setForm(f=>({...f,cc_emails:e.target.value}))} placeholder="email1@co.com, email2@co.com" />
                </div>
                {['Repair','Replace'].includes(form.type) ? (
                  <div style={{ padding:'10px 14px', borderRadius:8, background:'rgba(96,165,250,0.07)', border:'1px solid rgba(96,165,250,0.25)', fontSize:'0.82rem', color:'#60a5fa', display:'flex', alignItems:'flex-start', gap:8 }}>
                    <span className="material-symbols-outlined" style={{ fontSize:18, flexShrink:0, marginTop:1 }}>bolt</span>
                    <span>{t('requests.type')} <strong>{form.type}</strong> {t('requests.repairReplaceNote')}</span>
                  </div>
                ) : (
                  <div style={{ padding:'10px 14px', borderRadius:8, background:'rgba(78,222,163,0.07)', border:'1px solid rgba(78,222,163,0.2)', fontSize:'0.82rem', color:'var(--text-muted)', display:'flex', alignItems:'flex-start', gap:8 }}>
                    <span className="material-symbols-outlined" style={{ fontSize:18, flexShrink:0, marginTop:1 }}>info</span>
                    <span>{t('requests.deptApprovalNote1')} <strong>{user?.department_name || t('requests.yourDept')}</strong> {t('requests.deptApprovalNote2')}</span>
                  </div>
                )}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>{t('common.cancel')}</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? <><div className="spinner" style={{ width:14, height:14, borderWidth:2 }}/> {t('requests.submitting')}</> : <><span className="material-symbols-outlined" style={{ fontSize:16 }}>send</span> {t('requests.submit')}</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Detail / Timeline Modal ── */}
      {selected && (
        <div className="modal-overlay" onClick={() => setSelected(null)}>
          <div className="modal-container" onClick={e => e.stopPropagation()} style={{ maxWidth:580, maxHeight:'88vh', overflowY:'auto' }}>
            <div className="modal-header">
              <div>
                <div className="modal-title">{selected.title}</div>
                <span style={{ fontSize:'0.75rem', padding:'3px 10px', borderRadius:999, background:`${STAGE_COLOR[selected.current_stage] || '#6b7280'}18`, color:STAGE_COLOR[selected.current_stage] || '#6b7280' }}>
                  {STAGE_LABEL(t)[selected.current_stage] || selected.current_stage}
                </span>
              </div>
              <button className="modal-close" onClick={() => setSelected(null)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="modal-body">
              {/* Info grid */}
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:20, padding:'12px 16px', background:'var(--surface-2)', borderRadius:10 }}>
                <div><div style={{ fontSize:'0.72rem', color:'var(--text-muted)', marginBottom:2 }}>{t('requests.type')}</div><div style={{ fontSize:'0.875rem', fontWeight:500 }}>{selected.type}</div></div>
                <div><div style={{ fontSize:'0.72rem', color:'var(--text-muted)', marginBottom:2 }}>{t('requests.priority')}</div><div style={{ fontSize:'0.875rem', fontWeight:500, color:PRIORITY_COLOR[selected.priority] }}>{selected.priority}</div></div>
                <div><div style={{ fontSize:'0.72rem', color:'var(--text-muted)', marginBottom:2 }}>{t('employee.createdBy')}</div><div style={{ fontSize:'0.875rem' }}>{selected.requested_by_name}</div></div>
                <div><div style={{ fontSize:'0.72rem', color:'var(--text-muted)', marginBottom:2 }}>{t('employee.department')}</div><div style={{ fontSize:'0.875rem' }}>{selected.department_name || '—'}</div></div>
                {selected.description && <div style={{ gridColumn:'1/-1' }}><div style={{ fontSize:'0.72rem', color:'var(--text-muted)', marginBottom:2 }}>{t('requests.description')}</div><div style={{ fontSize:'0.875rem' }}>{selected.description}</div></div>}
                {selected.rejection_reason && <div style={{ gridColumn:'1/-1', padding:'8px 12px', borderRadius:6, background:'rgba(248,113,113,0.08)', color:'#f87171', fontSize:'0.82rem' }}>❌ {t('requests.rejectReason')}: {selected.rejection_reason}</div>}
              </div>

              {/* Timeline */}
              <h4 style={{ margin:'0 0 14px', fontSize:'0.9rem', display:'flex', alignItems:'center', gap:6 }}>
                <span className="material-symbols-outlined" style={{ fontSize:18, color:'var(--primary)' }}>timeline</span>
                {t('requests.history')}
              </h4>
              <div style={{ position:'relative', paddingLeft:24 }}>
                <div style={{ position:'absolute', left:7, top:0, bottom:0, width:2, background:'var(--border)', borderRadius:1 }} />
                {workflow.map((w, i) => (
                  <div key={w.id} style={{ position:'relative', marginBottom:16, paddingLeft:16 }}>
                    <div style={{ position:'absolute', left:-10, top:2, width:10, height:10, borderRadius:'50%', background: i === workflow.length-1 ? 'var(--primary)' : 'var(--border)', boxShadow: i === workflow.length-1 ? '0 0 6px var(--primary)' : 'none' }} />
                    <div style={{ background:'var(--surface-2)', borderRadius:8, padding:'10px 14px' }}>
                      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:4 }}>
                        <span style={{ fontWeight:600, fontSize:'0.82rem' }}>
                          {ACTION_LABEL(t)[w.action] || w.action}
                          {w.forwarded_to && ` ${w.forwarded_to}`}
                        </span>
                        <span style={{ fontSize:'0.7rem', color:'var(--text-muted)', flexShrink:0, marginLeft:8 }}>
                          {new Date(w.created_at).toLocaleString(t('common.locale') || 'en-US')}
                        </span>
                      </div>
                      {w.actor_name && <div style={{ fontSize:'0.78rem', color:'var(--text-muted)', marginBottom: w.note ? 4 : 0 }}>👤 {w.actor_name} ({w.actor_role})</div>}
                      {w.note && <div style={{ fontSize:'0.82rem', color:'var(--on-surface-variant)', fontStyle:'italic', marginTop:4 }}>"{w.note}"</div>}
                    </div>
                  </div>
                ))}
                {workflow.length === 0 && <div style={{ color:'var(--text-muted)', fontSize:'0.85rem', paddingLeft:16 }}>{t('requests.noHistory')}</div>}
              </div>

              {/* Quick comment */}
              {isManager && !['resolved','rejected'].includes(selected.current_stage) && (
                <div style={{ marginTop:20, display:'flex', gap:8 }}>
                  <input className="form-input" placeholder="Thêm ghi chú..." id="quick-comment" />
                  <button className="btn btn-secondary btn-sm" onClick={() => {
                    const note = document.getElementById('quick-comment')?.value
                    if (note) { api.commentRequest(selected.id, note).then(() => { showToast('✅ Đã thêm ghi chú','success'); openDetail(selected) }) }
                  }}>💬</button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Action Modal (Approve/Reject/Forward/Resolve) ── */}
      {actionModal && (
        <div className="modal-overlay" onClick={() => setActionModal(null)}>
          <div className="modal-container" onClick={e => e.stopPropagation()} style={{ maxWidth:420 }}>
            <div className="modal-header">
              <div className="modal-title">
                {actionModal.type === 'approve'  && t('requests.approveTitle')}
                {actionModal.type === 'reject'   && t('requests.rejectTitle')}
                {actionModal.type === 'forward'  && t('requests.forwardTitle')}
                {actionModal.type === 'resolve'  && t('requests.resolveTitle')}
                {actionModal.type === 'comment'  && t('requests.commentTitle')}
              </div>
              <button className="modal-close" onClick={() => setActionModal(null)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="modal-body" style={{ display:'flex', flexDirection:'column', gap:14 }}>
              <div style={{ padding:'10px 14px', borderRadius:8, background:'var(--surface-2)', fontSize:'0.85rem', fontWeight:500 }}>
                📋 {actionModal.req.title}
              </div>

              {actionModal.type === 'forward' && (
                <div className="form-group">
                  <label className="form-label">Chuyển tiếp đến team</label>
                  <select className="form-select" value={forwardTo} onChange={e => setForwardTo(e.target.value)}>
                    <option value="IT">🖥️ IT</option>
                    <option value="Maintenance">🔧 Bảo trì (Maintenance)</option>
                    <option value="Admin">📋 Admin</option>
                    <option value="External">🌐 Bên ngoài</option>
                  </select>
                </div>
              )}

              <div className="form-group">
                <label className="form-label">
                  {actionModal.type === 'reject' ? 'Lý do từ chối *' : 'Ghi chú (tùy chọn)'}
                </label>
                <textarea className="form-textarea" rows={3} value={actionNote} onChange={e => setActionNote(e.target.value)}
                  placeholder={actionModal.type === 'reject' ? 'Nêu rõ lý do...' : 'Thêm ghi chú...'} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setActionModal(null)}>{t('common.cancel')}</button>
              <button className="btn btn-primary" disabled={submitting || (actionModal.type==='reject' && !actionNote)} onClick={handleAction}>
                {submitting ? <><div className="spinner" style={{ width:14, height:14, borderWidth:2 }}/> {t('common.loading')}</> : t('common.confirm')}
              </button>
            </div>
          </div>
        </div>
      )}
        </div>
      )}

      {/* ═══════════════ OFFBOARDING TAB ═══════════════ */}
      {activeTab==='offboarding' && (
        <div>
          {offLoading ? <div className="loading-center"><div className="spinner"/></div> : offList.length===0 ? (
            <div style={{textAlign:'center',padding:'60px 0',color:'var(--text-muted)'}}>
              <span className="material-symbols-outlined" style={{fontSize:48,display:'block',marginBottom:12,opacity:0.3}}>person_remove</span>
              <p>{t('employee.noOffboarding')}</p>
            </div>
          ) : (
            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(320px,1fr))',gap:16}}>
              {offList.map(req => {
                const color = OB_STATUS_COLOR[req.status]||'#94a3b8'
                return (
                  <div key={req.id} onClick={()=>isIT&&req.status!=='Completed'?setOffConfirmModal({req}):null}
                    style={{background:'var(--surface-1)',border:'1px solid var(--border)',borderRadius:12,padding:20,display:'flex',flexDirection:'column',gap:12,cursor:isIT&&req.status!=='Completed'?'pointer':'default',borderLeft:`4px solid ${color}`}}>
                    <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start'}}>
                      <div style={{fontWeight:600,fontSize:'1rem'}}>{req.full_name}</div>
                      <span style={{fontSize:'0.7rem',padding:'2px 8px',borderRadius:999,background:`${color}15`,color,fontWeight:600}}>{req.status}</span>
                    </div>
                    <div style={{fontSize:'0.82rem',color:'var(--on-surface-variant)'}}>
                      {req.offboard_email && <div style={{marginBottom:4}}>📧 <span className="mono">{req.offboard_email}</span></div>}
                      {req.department_name && <div style={{marginBottom:4}}>🏢 {req.department_name}</div>}
                      {req.last_work_date && <div style={{marginBottom:4}}>📅 {t('employee.lastWorkDate')}: <strong>{new Date(req.last_work_date).toLocaleDateString(t('common.locale')||'en-US')}</strong></div>}
                      {req.offboard_reason && <div style={{fontSize:'0.78rem',fontStyle:'italic',color:'var(--text-muted)'}}>"{req.offboard_reason}"</div>}
                    </div>
                    <div style={{fontSize:'0.72rem',color:'var(--outline)',display:'flex',justifyContent:'space-between',marginTop:'auto',paddingTop:12,borderTop:'1px dashed var(--border)'}}>
                      <span>{t('employee.createdBy')}: {req.requester_name}</span>
                      <span>{new Date(req.created_at).toLocaleDateString(t('common.locale')||'en-US')}</span>
                    </div>
                    {isIT && req.status==='Pending' && (
                      <div style={{display:'flex',gap:8}} onClick={e=>e.stopPropagation()}>
                        <button className="btn btn-sm" style={{flex:1,background:'rgba(248,113,113,0.15)',color:'#f87171',border:'1px solid rgba(248,113,113,0.3)',fontWeight:600}}
                          onClick={()=>setOffConfirmModal({req})}>
                          🚪 {t('employee.recoverAccount')}
                        </button>
                      </div>
                    )}
                    {req.status==='Completed' && (
                      <div style={{fontSize:'0.75rem',padding:'6px 10px',borderRadius:6,background:'rgba(78,222,163,0.08)',color:'#4edea3',textAlign:'center'}}>
                        ✅ {t('employee.provisionSuccess')}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {/* Create Offboard Request Modal — Smart Employee Lookup */}
          {offShowForm && (
            <div className="modal-overlay" onClick={()=>setOffShowForm(false)}>
              <div className="modal-container" onClick={e=>e.stopPropagation()} style={{maxWidth:580,maxHeight:'92vh',overflowY:'auto'}}>
                <div className="modal-header">
                  <div><div className="modal-title">🚪 Tạo yêu cầu Offboarding</div><div className="modal-subtitle">Tìm kiếm nhân viên — hệ thống tự tìm thiết bị cần thu hồi</div></div>
                  <button className="modal-close" onClick={()=>setOffShowForm(false)}><span className="material-symbols-outlined">close</span></button>
                </div>
                <form onSubmit={async e=>{
                  e.preventDefault(); setOffSubmitting(true)
                  try {
                    await api.createEmployeeRequest({ type:'offboarding', ...offForm, roster_id: offRosterId })
                    showToast('✅ ' + t('employee.sendSuccess'),'success')
                    setOffShowForm(false)
                    setOffSearch(''); setOffSuggestions([]); setOffAssets([]); setOffPersonnelAsset(null); setOffUserFound(false); setOffRosterId(null)
                    setOffForm({full_name:'',offboard_email:'',department_name:'',offboard_reason:'',last_work_date:''})
                    loadOff()
                  } catch(err){ showToast('❌ '+err.message,'error') }
                  finally { setOffSubmitting(false) }
                }}>
                  <div className="modal-body" style={{display:'flex',flexDirection:'column',gap:16}}>

                    {/* ── Step 1: Employee Search ── */}
                    <div className="form-group" style={{position:'relative'}}>
                      <label className="form-label">🔍 Tìm kiếm nhân viên (tên hoặc email) <span className="required">*</span></label>
                      <input
                        className="form-input"
                        value={offSearch}
                        placeholder="Nhập tên hoặc email..."
                        autoComplete="off"
                        onChange={async e => {
                          const val = e.target.value
                          setOffSearch(val)
                          setOffAssets([]); setOffPersonnelAsset(null); setOffUserFound(false)
                          setOffForm(f => ({ ...f, full_name: val, offboard_email: '' }))
                          if (val.length >= 2) {
                            setOffLooking(true)
                            try { const r = await api.lookupEmployee(val); setOffSuggestions(r) }
                            catch { setOffSuggestions([]) }
                            finally { setOffLooking(false) }
                          } else { setOffSuggestions([]) }
                        }}
                      />
                      {/* Suggestions dropdown */}
                      {(offLooking || offSuggestions.length > 0 || (offSearch.length >= 2 && !offLooking && offSuggestions.length === 0)) && (
                        <div style={{position:'absolute',top:'100%',left:0,right:0,zIndex:999,background:'var(--surface-1)',border:'1px solid var(--border)',borderRadius:8,boxShadow:'0 8px 24px rgba(0,0,0,0.3)',maxHeight:220,overflowY:'auto'}}>
                          {offLooking && <div style={{padding:'12px 14px',fontSize:'0.82rem',color:'var(--text-muted)',display:'flex',alignItems:'center',gap:8}}><div className="spinner" style={{width:14,height:14,borderWidth:2}}/> {t('common.searching') || 'Đang tìm...'}</div>}
                          {!offLooking && offSearch.length >= 2 && offSuggestions.length === 0 && (
                            <div style={{padding:'12px 14px',fontSize:'0.82rem',color:'var(--text-muted)',textAlign:'center'}}>❌ {t('common.noResults') || 'Không tìm thấy nhân viên nào'}</div>
                          )}
                          {offSuggestions.map((s,i) => (
                            <div key={i}
                              onClick={async () => {
                                // Chọn từ suggestions → lưu roster_id nếu có
                                setOffRosterId(s.roster_id || null)
                                setOffSearch(s.full_name || s.email)
                                setOffSuggestions([])
                                setOffForm(f => ({ ...f,
                                  full_name: s.full_name || '',
                                  offboard_email: s.email || '',
                                  department_name: s.department_name || '',
                                }))
                                // Auto-load assets
                                if (s.email) {
                                  setOffAssetLoading(true)
                                  try {
                                    const r = await api.getAssetsByEmail(s.email)
                                    setOffAssets(r.assets || [])
                                    setOffPersonnelAsset(r.personnelAsset || null)
                                    setOffUserFound(r.userFound)
                                  } catch { setOffAssets([]) }
                                  finally { setOffAssetLoading(false) }
                                }
                              }}
                              style={{padding:'10px 14px',cursor:'pointer',borderBottom:'1px solid var(--border)',display:'flex',justifyContent:'space-between',alignItems:'center'}}
                              onMouseEnter={e=>e.currentTarget.style.background='var(--surface-2)'}
                              onMouseLeave={e=>e.currentTarget.style.background='transparent'}
                            >
                              <div>
                                <div style={{fontWeight:600,fontSize:'0.875rem'}}>{s.full_name}</div>
                                <div style={{fontSize:'0.75rem',color:'var(--text-muted)'}}>{s.email} {s.department_name && `· ${s.department_name}`}</div>
                              </div>
                              <span style={{fontSize:'0.65rem',padding:'2px 6px',borderRadius:4,background:'var(--surface-2)',color:'var(--text-muted)'}}>{s.source==='staff_roster'?'Staff':'User'}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Auto-filled employee info */}
                    {offForm.offboard_email && (
                      <div style={{background:'var(--surface-2)',borderRadius:8,padding:'12px 14px',fontSize:'0.82rem',display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
                        <div><span style={{color:'var(--text-muted)',fontSize:'0.7rem'}}>Họ tên</span><div style={{fontWeight:600}}>{offForm.full_name||'—'}</div></div>
                        <div><span style={{color:'var(--text-muted)',fontSize:'0.7rem'}}>Email</span><div className="mono" style={{color:'var(--primary)'}}>{offForm.offboard_email}</div></div>
                        <div style={{gridColumn:'1/-1'}}><span style={{color:'var(--text-muted)',fontSize:'0.7rem'}}>Phòng ban</span><div>{offForm.department_name||'—'}</div></div>
                        {!offUserFound && <div style={{gridColumn:'1/-1',color:'#fbbf24',fontSize:'0.75rem'}}>⚠️ Nhân viên chưa có tài khoản hệ thống</div>}
                      </div>
                    )}

                    {/* ── Step 2: Asset Preview ── */}
                    {offAssetLoading && <div style={{display:'flex',alignItems:'center',gap:8,color:'var(--text-muted)',fontSize:'0.82rem'}}><div className="spinner" style={{width:14,height:14,borderWidth:2}}/> Đang tải danh sách thiết bị...</div>}

                    {offForm.offboard_email && !offAssetLoading && (
                      <div style={{border:'1px solid var(--border)',borderRadius:8,overflow:'hidden'}}>
                        <div style={{padding:'8px 14px',background:'var(--surface-2)',fontWeight:600,fontSize:'0.82rem',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                          <span>📦 Thiết bị cần thu hồi</span>
                          <span style={{fontWeight:400,color:offAssets.length>0?'#f87171':'#4edea3',fontSize:'0.75rem'}}>{offAssets.length} thiết bị</span>
                        </div>
                        {offAssets.length === 0
                          ? <div style={{padding:'16px 14px',fontSize:'0.82rem',color:'var(--text-muted)',textAlign:'center'}}>✅ Không có thiết bị nào đang được giao</div>
                          : <div style={{maxHeight:160,overflowY:'auto'}}>
                              {offAssets.map(a => (
                                <div key={a.id} style={{padding:'8px 14px',borderBottom:'1px solid var(--border)',display:'grid',gridTemplateColumns:'1fr auto',gap:8,alignItems:'center',fontSize:'0.82rem'}}>
                                  <div>
                                    <div style={{fontWeight:500}}>{a.name}</div>
                                    <div style={{fontSize:'0.7rem',color:'var(--text-muted)'}}>{a.category_name} {a.asset_tag && `· ${a.asset_tag}`} {a.serial_number && `· S/N: ${a.serial_number}`}</div>
                                  </div>
                                  <span style={{fontSize:'0.65rem',padding:'2px 6px',borderRadius:4,background:'rgba(248,113,113,0.1)',color:'#f87171'}}>Cần thu hồi</span>
                                </div>
                              ))}
                            </div>
                        }
                        {offPersonnelAsset && (
                          <div style={{padding:'8px 14px',borderTop:'1px solid var(--border)',fontSize:'0.78rem',color:'#fbbf24',display:'flex',alignItems:'center',gap:6}}>
                            <span className="material-symbols-outlined" style={{fontSize:14}}>badge</span>
                            Hồ sơ nhân viên sẽ được chuyển sang trạng thái <strong>Terminated</strong>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Additional fields */}
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
                      <div className="form-group">
                        <label className="form-label">{t('employee.lastWorkDate')} <span className="required">*</span></label>
                        <input className="form-input" type="date" value={offForm.last_work_date} onChange={e=>setOffForm({...offForm,last_work_date:e.target.value})} required />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Email (nếu chưa tự điền)</label>
                        <input className="form-input" type="email" value={offForm.offboard_email} onChange={e=>setOffForm({...offForm,offboard_email:e.target.value})} placeholder="email@company.com" />
                      </div>
                    </div>
                    <div className="form-group">
                      <label className="form-label">{t('employee.offboardReason')}</label>
                      <textarea className="form-textarea" rows={2} value={offForm.offboard_reason} onChange={e=>setOffForm({...offForm,offboard_reason:e.target.value})} placeholder="..." />
                    </div>

                    {/* What will happen */}
                    <div style={{padding:'10px 14px',borderRadius:8,background:'rgba(248,113,113,0.07)',border:'1px solid rgba(248,113,113,0.2)',fontSize:'0.8rem',color:'var(--text-muted)',lineHeight:1.7}}>
                      <strong style={{color:'#f87171'}}>⚠️ Sau khi IT duyệt, hệ thống sẽ tự động:</strong><br/>
                      • Thu hồi {offAssets.length} thiết bị → trạng thái In Storage<br/>
                      • Thu hồi license phần mềm<br/>
                      • Vô hiệu hóa tài khoản đăng nhập<br/>
                      • Chuyển nhân viên sang danh sách Terminated
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" className="btn btn-secondary" onClick={()=>setOffShowForm(false)}>{t('common.cancel')}</button>
                    <button type="submit" className="btn btn-primary" style={{background:'var(--tertiary)'}} disabled={offSubmitting || !offForm.full_name}>
                      {offSubmitting?t('common.loading'):`🚪 ${t('employee.offboardReq')}`}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* IT Confirm Offboard Modal — shows asset list to reclaim */}
          {offConfirmModal && (
            <div className="modal-overlay" onClick={()=>setOffConfirmModal(null)}>
              <div className="modal-container" onClick={e=>e.stopPropagation()} style={{maxWidth:520,maxHeight:'90vh',overflowY:'auto'}}>
                <div className="modal-header">
                  <div><div className="modal-title">⚠️ {t('employee.confirmOffboard')}</div><div className="modal-subtitle">{offConfirmModal.req.full_name}</div></div>
                  <button className="modal-close" onClick={()=>setOffConfirmModal(null)}><span className="material-symbols-outlined">close</span></button>
                </div>
                <div className="modal-body" style={{display:'flex',flexDirection:'column',gap:14}}>
                  {/* Employee summary */}
                  <div style={{background:'var(--surface-2)',borderRadius:8,padding:'12px 14px',fontSize:'0.82rem',display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
                    <div><span style={{color:'var(--text-muted)',fontSize:'0.7rem'}}>Email</span><div className="mono" style={{color:'var(--primary)'}}>{offConfirmModal.req.offboard_email||'—'}</div></div>
                    <div><span style={{color:'var(--text-muted)',fontSize:'0.7rem'}}>Ngày nghỉ</span><div>{offConfirmModal.req.last_work_date?new Date(offConfirmModal.req.last_work_date).toLocaleDateString('vi-VN'):'—'}</div></div>
                    <div style={{gridColumn:'1/-1'}}><span style={{color:'var(--text-muted)',fontSize:'0.7rem'}}>Lý do</span><div>{offConfirmModal.req.offboard_reason||'—'}</div></div>
                  </div>

                  {/* Asset list to reclaim */}
                  <div style={{border:'1px solid var(--border)',borderRadius:8,overflow:'hidden'}}>
                    <div style={{padding:'8px 14px',background:'var(--surface-2)',fontWeight:600,fontSize:'0.82rem',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                      <span>📦 Thiết bị sẽ được thu hồi</span>
                      {offConfirmAssetLoading
                        ? <div className="spinner" style={{width:12,height:12,borderWidth:2}}/>
                        : <span style={{fontWeight:400,color:offConfirmAssets.length>0?'#f87171':'#4edea3',fontSize:'0.75rem'}}>{offConfirmAssets.length} thiết bị</span>
                      }
                    </div>
                    {offConfirmAssetLoading
                      ? <div style={{padding:'16px 14px',textAlign:'center'}}><div className="spinner" style={{width:16,height:16,borderWidth:2,margin:'0 auto'}}/></div>
                      : offConfirmAssets.length === 0
                        ? <div style={{padding:'12px 14px',fontSize:'0.82rem',color:'var(--text-muted)',textAlign:'center'}}>✅ Không có thiết bị nào đang được giao</div>
                        : <div style={{maxHeight:180,overflowY:'auto'}}>
                            {offConfirmAssets.map(a => (
                              <div key={a.id} style={{padding:'8px 14px',borderBottom:'1px solid var(--border)',display:'grid',gridTemplateColumns:'1fr auto',gap:8,alignItems:'center',fontSize:'0.82rem'}}>
                                <div>
                                  <div style={{fontWeight:500}}>{a.name}</div>
                                  <div style={{fontSize:'0.7rem',color:'var(--text-muted)'}}>{a.category_name}{a.asset_tag?` · ${a.asset_tag}`:''}{a.serial_number?` · S/N: ${a.serial_number}`:''}</div>
                                </div>
                                <span style={{fontSize:'0.65rem',padding:'2px 6px',borderRadius:4,background:'rgba(248,113,113,0.12)',color:'#f87171'}}>→ In Storage</span>
                              </div>
                            ))}
                          </div>
                    }
                  </div>

                  {/* Auto-actions summary */}
                  <div style={{padding:'12px 14px',borderRadius:8,background:'rgba(248,113,113,0.08)',border:'1px solid rgba(248,113,113,0.25)',fontSize:'0.82rem',lineHeight:1.7}}>
                    <strong style={{color:'#f87171'}}>Hành động tự động sau khi duyệt:</strong><br/>
                    • Thu hồi {offConfirmAssets.length} thiết bị → In Storage<br/>
                    • Thu hồi license phần mềm<br/>
                    • Vô hiệu hóa tài khoản: <span className="mono">{offConfirmModal.req.offboard_email}</span><br/>
                    • Chuyển sang danh sách <strong>Terminated</strong>
                  </div>
                </div>
                <div className="modal-footer">
                  <button className="btn btn-secondary" onClick={()=>setOffConfirmModal(null)}>{t('common.cancel')}</button>
                  <button className="btn btn-primary" style={{background:'var(--tertiary)'}} disabled={offConfirming} onClick={async()=>{
                    setOffConfirming(true)
                    try {
                      await api.updateEmployeeRequest(offConfirmModal.req.id,{status:'Completed',assigned_to:user.id})
                      showToast('✅ ' + t('employee.provisionSuccess'),'success')
                      setOffConfirmModal(null); loadOff()
                    } catch(err){ showToast('❌ '+err.message,'error') }
                    finally { setOffConfirming(false) }
                  }}>
                    {offConfirming?<><div className="spinner" style={{width:14,height:14,borderWidth:2}}/> {t('common.loading')}</> : `🚪 ${t('common.confirm')}`}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
