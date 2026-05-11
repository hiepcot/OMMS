import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import api from '../api'

const STATUS_COLOR = {
  'Pending': '#fbbf24',
  'In Progress': '#60a5fa',
  'Completed': '#4edea3',
  'Rejected': '#f87171'
}

const SOFTWARE_OPTIONS = ['Office 365', 'SAP', 'AutoCAD', 'Adobe CC', 'Misa', 'Zalo PC', 'Skype']

export default function EmployeeRequests() {
  const { user } = useAuth()
  const { showToast } = useToast()
  
  // HR/Admin roles can see all, regular users see only their own
  const isHRAdmin = ['SuperAdmin','Admin'].includes(user?.role) || 
                   user?.department_name?.toLowerCase().includes('hr') || 
                   user?.department_name?.toLowerCase().includes('nhân sự')
  const isIT = ['SuperAdmin','Admin'].includes(user?.role) || 
               user?.department_name?.toLowerCase().includes('it')

  const [requests, setRequests]     = useState([])
  const [loading, setLoading]       = useState(true)
  const [showForm, setShowForm]     = useState(false)
  const [selected, setSelected]     = useState(null)
  const [submitting, setSubmitting] = useState(false)

  const [form, setForm] = useState({
    full_name: '', position: '', department_name: '',
    manager_name: '', manager_email: '',
    mobile_phone: '', office_phone: '', start_date: '',
    software: {}, other_requirements: ''
  })

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setRequests(await api.getEmployeeRequests())
    } catch { showToast('Lỗi tải danh sách yêu cầu', 'error') }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  async function handleCreate(e) {
    e.preventDefault()
    setSubmitting(true)
    try {
      const swArray = Object.keys(form.software).filter(k => form.software[k])
      await api.createEmployeeRequest({
        ...form,
        software_requirements: swArray
      })
      showToast('✅ Yêu cầu tạo mới nhân viên đã gửi IT', 'success')
      setShowForm(false)
      setForm({
        full_name: '', position: '', department_name: '',
        manager_name: '', manager_email: '', mobile_phone: '', office_phone: '',
        start_date: '', software: {}, other_requirements: ''
      })
      load()
    } catch (err) { showToast('❌ ' + err.message, 'error') }
    finally { setSubmitting(false) }
  }

  async function handleUpdateStatus(id, newStatus, itNotes) {
    try {
      await api.updateEmployeeRequest(id, { status: newStatus, it_notes: itNotes, assigned_to: user.id })
      showToast('Cập nhật trạng thái thành công', 'success')
      setSelected(null); load()
    } catch (err) { showToast('❌ ' + err.message, 'error') }
  }

  async function handleDelete(id) {
    if (!confirm('Bạn có chắc muốn xóa yêu cầu này?')) return
    try {
      await api.deleteEmployeeRequest(id)
      showToast('Đã xóa', 'success'); load()
    } catch (err) { showToast('❌ ' + err.message, 'error') }
  }

  const toggleSoftware = (sw) => {
    setForm(f => ({ ...f, software: { ...f.software, [sw]: !f.software[sw] } }))
  }

  if (loading) return <div className="loading-center"><div className="spinner"/></div>

  return (
    <div>
      <div className="page-header">
        <div className="page-header-actions" style={{ width: '100%' }}>
          <div>
            <h1 style={{ display:'flex', alignItems:'center', gap:10 }}>
              <span className="material-symbols-outlined" style={{ color:'var(--primary)' }}>person_add</span>
              Onboarding Nhân Viên
            </h1>
            <p>Yêu cầu thiết lập thiết bị, phần mềm và tài khoản cho nhân sự mới</p>
          </div>
          {isHRAdmin && (
            <button className="btn btn-primary" onClick={() => setShowForm(true)}>
              <span className="material-symbols-outlined">add</span> Tạo yêu cầu mới
            </button>
          )}
        </div>
      </div>

      {requests.length === 0 ? (
        <div style={{ textAlign:'center', padding:'60px 0', color:'var(--text-muted)' }}>
          <span className="material-symbols-outlined" style={{ fontSize:48, display:'block', marginBottom:12, opacity:0.3 }}>inbox</span>
          <p>Chưa có yêu cầu Onboarding nào</p>
        </div>
      ) : (
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(320px,1fr))', gap:16 }}>
          {requests.map(req => {
            const color = STATUS_COLOR[req.status] || '#94a3b8'
            const sw = typeof req.software_requirements === 'string' ? JSON.parse(req.software_requirements) : (req.software_requirements || [])
            return (
              <div key={req.id} onClick={() => setSelected(req)} style={{
                background:'var(--surface-1)', border:'1px solid var(--border)', borderRadius:12,
                padding:20, display:'flex', flexDirection:'column', gap:12, cursor:'pointer',
                borderLeft:`4px solid ${color}`,
              }}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
                  <div style={{ fontWeight:600, fontSize:'1rem' }}>{req.full_name}</div>
                  <span style={{ fontSize:'0.7rem', padding:'2px 8px', borderRadius:999, background:`${color}15`, color, fontWeight:600 }}>
                    {req.status}
                  </span>
                </div>

                <div style={{ fontSize:'0.82rem', color:'var(--on-surface-variant)' }}>
                  <div style={{ marginBottom:4 }}>💼 <strong>{req.position}</strong> — {req.department_name}</div>
                  <div style={{ marginBottom:4 }}>📅 Ngày bắt đầu: <strong>{req.start_date ? new Date(req.start_date).toLocaleDateString('vi-VN') : 'Chưa rõ'}</strong></div>
                  {req.manager_name && <div style={{ marginBottom:4 }}>👤 Quản lý: {req.manager_name}</div>}
                </div>

                {sw.length > 0 && (
                  <div style={{ display:'flex', flexWrap:'wrap', gap:4, marginTop:4 }}>
                    {sw.map(s => <span key={s} style={{ fontSize:'0.65rem', padding:'2px 6px', background:'var(--surface-2)', borderRadius:4 }}>{s}</span>)}
                  </div>
                )}

                <div style={{ fontSize:'0.72rem', color:'var(--outline)', display:'flex', justifyContent:'space-between', marginTop:'auto', paddingTop:12, borderTop:'1px dashed var(--border)' }}>
                  <span>Tạo bởi: {req.requester_name}</span>
                  <span>{new Date(req.created_at).toLocaleDateString('vi-VN')}</span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Create Form Modal */}
      {showForm && (
        <div className="modal-overlay" onClick={() => setShowForm(false)}>
          <div className="modal-container" onClick={e => e.stopPropagation()} style={{ maxWidth:600, maxHeight:'90vh', overflowY:'auto' }}>
            <div className="modal-header">
              <div><div className="modal-title">Yêu cầu thiết lập nhân sự mới</div></div>
              <button className="modal-close" onClick={() => setShowForm(false)}><span className="material-symbols-outlined">close</span></button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="modal-body" style={{ display:'flex', flexDirection:'column', gap:16 }}>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                  <div className="form-group">
                    <label className="form-label">Họ và tên nhân sự <span className="required">*</span></label>
                    <input className="form-input" required value={form.full_name} onChange={e=>setForm(f=>({...f, full_name:e.target.value}))} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Ngày bắt đầu làm việc</label>
                    <input type="date" className="form-input" value={form.start_date} onChange={e=>setForm(f=>({...f, start_date:e.target.value}))} />
                  </div>
                </div>

                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                  <div className="form-group">
                    <label className="form-label">Chức vụ</label>
                    <input className="form-input" value={form.position} onChange={e=>setForm(f=>({...f, position:e.target.value}))} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Phòng ban</label>
                    <input className="form-input" value={form.department_name} onChange={e=>setForm(f=>({...f, department_name:e.target.value}))} />
                  </div>
                </div>

                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                  <div className="form-group">
                    <label className="form-label">Quản lý trực tiếp</label>
                    <input className="form-input" value={form.manager_name} onChange={e=>setForm(f=>({...f, manager_name:e.target.value}))} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Email quản lý</label>
                    <input type="email" className="form-input" value={form.manager_email} onChange={e=>setForm(f=>({...f, manager_email:e.target.value}))} />
                  </div>
                </div>

                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                  <div className="form-group">
                    <label className="form-label">SĐT Di động</label>
                    <input className="form-input" value={form.mobile_phone} onChange={e=>setForm(f=>({...f, mobile_phone:e.target.value}))} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">SĐT Bàn nội bộ</label>
                    <input className="form-input" value={form.office_phone} onChange={e=>setForm(f=>({...f, office_phone:e.target.value}))} />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Yêu cầu phần mềm & Cấp quyền</label>
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:8, background:'var(--surface-2)', padding:12, borderRadius:8 }}>
                    {SOFTWARE_OPTIONS.map(sw => (
                      <label key={sw} style={{ display:'flex', alignItems:'center', gap:8, fontSize:'0.82rem', cursor:'pointer' }}>
                        <input type="checkbox" checked={!!form.software[sw]} onChange={() => toggleSoftware(sw)} />
                        {sw}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Yêu cầu thiết bị / phần mềm khác</label>
                  <textarea className="form-textarea" rows={3} value={form.other_requirements} onChange={e=>setForm(f=>({...f, other_requirements:e.target.value}))} placeholder="VD: Laptop cấu hình cao, màn hình rời 27 inch..." />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Đang gửi...' : 'Gửi yêu cầu tới IT'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail/Action Modal */}
      {selected && (
        <div className="modal-overlay" onClick={() => setSelected(null)}>
          <div className="modal-container" onClick={e => e.stopPropagation()} style={{ maxWidth:560 }}>
            <div className="modal-header">
              <div>
                <div className="modal-title">{selected.full_name}</div>
                <div className="modal-subtitle">Yêu cầu Onboarding — {selected.status}</div>
              </div>
              <button className="modal-close" onClick={() => setSelected(null)}><span className="material-symbols-outlined">close</span></button>
            </div>
            <div className="modal-body">
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, background:'var(--surface-2)', padding:16, borderRadius:8, marginBottom:20 }}>
                <div><div style={{ fontSize:'0.7rem', color:'var(--text-muted)' }}>Chức vụ</div><div style={{ fontWeight:500 }}>{selected.position || '—'}</div></div>
                <div><div style={{ fontSize:'0.7rem', color:'var(--text-muted)' }}>Phòng ban</div><div style={{ fontWeight:500 }}>{selected.department_name || '—'}</div></div>
                <div><div style={{ fontSize:'0.7rem', color:'var(--text-muted)' }}>Quản lý</div><div>{selected.manager_name || '—'}</div></div>
                <div><div style={{ fontSize:'0.7rem', color:'var(--text-muted)' }}>Ngày bắt đầu</div><div>{selected.start_date ? new Date(selected.start_date).toLocaleDateString('vi-VN') : '—'}</div></div>
                <div><div style={{ fontSize:'0.7rem', color:'var(--text-muted)' }}>Di động</div><div>{selected.mobile_phone || '—'}</div></div>
                <div><div style={{ fontSize:'0.7rem', color:'var(--text-muted)' }}>Máy bàn</div><div>{selected.office_phone || '—'}</div></div>
              </div>

              <h4 style={{ fontSize:'0.85rem', marginBottom:8, borderBottom:'1px solid var(--border)', paddingBottom:4 }}>Yêu cầu phần mềm & hệ thống</h4>
              <div style={{ display:'flex', flexWrap:'wrap', gap:6, marginBottom:16 }}>
                {(typeof selected.software_requirements === 'string' ? JSON.parse(selected.software_requirements) : (selected.software_requirements||[])).map(sw => (
                  <span key={sw} style={{ fontSize:'0.75rem', padding:'4px 10px', background:'var(--primary-container)', color:'var(--primary)', borderRadius:4 }}>✅ {sw}</span>
                ))}
              </div>

              {selected.other_requirements && (
                <div style={{ marginBottom:20 }}>
                  <div style={{ fontSize:'0.75rem', color:'var(--text-muted)', marginBottom:4 }}>Yêu cầu khác:</div>
                  <div style={{ fontSize:'0.85rem', background:'var(--surface-1)', border:'1px solid var(--border)', padding:10, borderRadius:6 }}>{selected.other_requirements}</div>
                </div>
              )}

              {/* IT Admin Actions */}
              {isIT && (
                <div style={{ borderTop:'1px solid var(--border)', paddingTop:16 }}>
                  <div className="form-group">
                    <label className="form-label">IT Notes (Tài khoản, Password, Thiết bị cấp...)</label>
                    <textarea id="it-notes" className="form-textarea" rows={3} defaultValue={selected.it_notes} placeholder="Ghi chú cấu hình thiết bị, username/password..." />
                  </div>
                  <div style={{ display:'flex', gap:8 }}>
                    <button className="btn btn-sm" style={{ background:'rgba(96,165,250,0.1)', color:'#60a5fa', border:'1px solid rgba(96,165,250,0.2)' }}
                      onClick={() => handleUpdateStatus(selected.id, 'In Progress', document.getElementById('it-notes').value)}>
                      Đang xử lý
                    </button>
                    <button className="btn btn-sm" style={{ background:'rgba(78,222,163,0.1)', color:'#4edea3', border:'1px solid rgba(78,222,163,0.2)' }}
                      onClick={() => handleUpdateStatus(selected.id, 'Completed', document.getElementById('it-notes').value)}>
                      Hoàn thành
                    </button>
                    <button className="btn btn-sm" style={{ background:'rgba(248,113,113,0.1)', color:'#f87171', border:'1px solid rgba(248,113,113,0.2)' }}
                      onClick={() => handleDelete(selected.id)}>
                      Xóa
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
