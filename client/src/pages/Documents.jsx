import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import api from '../api'

const CATEGORIES = ['All','HR','IT','Finance','Admin','Training','General']
const CAT_ICONS  = { HR:'people', IT:'computer', Finance:'account_balance', Admin:'admin_panel_settings', Training:'school', General:'folder', All:'folder_open' }
const CAT_COLOR  = { HR:'#f97316', IT:'#60a5fa', Finance:'#4edea3', Admin:'#a78bfa', Training:'#fbbf24', General:'#94a3b8' }

export default function Documents() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const isAdmin = ['SuperAdmin','Admin'].includes(user?.role)

  const [docs, setDocs]           = useState([])
  const [filter, setFilter]       = useState('All')
  const [loading, setLoading]     = useState(true)
  const [showUpload, setShowUpload] = useState(false)
  const [uploading, setUploading]  = useState(false)
  const [form, setForm]           = useState({ title:'', description:'', category:'General' })
  const [file, setFile]           = useState(null)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      const params = filter !== 'All' ? { category: filter } : {}
      setDocs(await api.getDocuments(params))
    } catch { showToast('Lỗi tải tài liệu', 'error') }
    finally { setLoading(false) }
  }, [filter])

  useEffect(() => { load() }, [load])

  async function handleUpload(e) {
    e.preventDefault()
    if (!form.title) return showToast('Vui lòng nhập tiêu đề', 'warning')
    setUploading(true)
    try {
      await api.uploadDocument(file, { title: form.title, description: form.description, category: form.category })
      showToast('✅ Tài liệu đã được tải lên', 'success')
      setShowUpload(false); setForm({ title:'', description:'', category:'General' }); setFile(null)
      load()
    } catch (err) { showToast('❌ ' + err.message, 'error') }
    finally { setUploading(false) }
  }

  async function handleDownload(doc) {
    try {
      const { url } = await api.downloadDoc(doc.id)
      window.open(url, '_blank')
    } catch { showToast('Lỗi tải file', 'error') }
  }

  async function handleDelete(doc) {
    if (!confirm(`Xóa tài liệu "${doc.title}"?`)) return
    try {
      await api.deleteDocument(doc.id)
      showToast('Đã xóa', 'success'); load()
    } catch (err) { showToast('❌ ' + err.message, 'error') }
  }

  const SIZES = { 'IT':0,'HR':0,'Finance':0,'Admin':0,'Training':0,'General':0 }
  docs.forEach(d => { if (SIZES[d.category] !== undefined) SIZES[d.category]++ })

  function fmtSize(bytes) {
    if (!bytes) return ''
    if (bytes > 1048576) return (bytes/1048576).toFixed(1) + ' MB'
    return (bytes/1024).toFixed(0) + ' KB'
  }

  function fileIcon(mime) {
    if (!mime) return 'description'
    if (mime.includes('pdf')) return 'picture_as_pdf'
    if (mime.includes('sheet') || mime.includes('excel')) return 'table_chart'
    if (mime.includes('word') || mime.includes('doc')) return 'article'
    if (mime.includes('presentation') || mime.includes('powerpoint')) return 'co_present'
    if (mime.includes('image')) return 'image'
    if (mime.includes('video')) return 'movie'
    return 'description'
  }

  return (
    <div>
      {/* Header */}
      <div className="page-header">
        <div className="page-header-actions">
          <div>
            <h1 style={{ display:'flex', alignItems:'center', gap:10 }}>
              <span className="material-symbols-outlined" style={{ color:'var(--primary)' }}>library_books</span>
              Thư viện tài liệu
            </h1>
            <p>Tài liệu đào tạo, quy trình và hướng dẫn nội bộ</p>
          </div>
          {isAdmin && (
            <button className="btn btn-primary" onClick={() => setShowUpload(true)}>
              <span className="material-symbols-outlined">upload</span> Tải lên tài liệu
            </button>
          )}
        </div>
      </div>

      {/* Category Stats */}
      <div style={{ display:'flex', gap:10, marginBottom:20, flexWrap:'wrap' }}>
        {CATEGORIES.filter(c => c !== 'All').map(cat => (
          <div key={cat}
            onClick={() => setFilter(cat === filter ? 'All' : cat)}
            style={{
              display:'flex', alignItems:'center', gap:8, padding:'10px 16px',
              borderRadius:10, cursor:'pointer', transition:'all 150ms ease',
              background: filter === cat ? `${CAT_COLOR[cat]}18` : 'var(--surface-1)',
              border: `1px solid ${filter === cat ? CAT_COLOR[cat] : 'var(--border)'}`,
              boxShadow: filter === cat ? `0 0 0 1px ${CAT_COLOR[cat]}40` : 'none',
            }}
          >
            <span className="material-symbols-outlined" style={{ fontSize:18, color: CAT_COLOR[cat] }}>{CAT_ICONS[cat]}</span>
            <div>
              <div style={{ fontSize:'0.8rem', fontWeight:600, color: filter === cat ? CAT_COLOR[cat] : 'var(--on-surface)' }}>{cat}</div>
              <div style={{ fontSize:'0.7rem', color:'var(--text-muted)' }}>{SIZES[cat] || 0} files</div>
            </div>
          </div>
        ))}
      </div>

      {/* Filter bar */}
      <div style={{ display:'flex', gap:8, marginBottom:16, alignItems:'center' }}>
        {CATEGORIES.map(c => (
          <button key={c}
            onClick={() => setFilter(c)}
            className={`tab ${filter === c ? 'active' : ''}`}
            style={{ padding:'6px 14px', fontSize:'0.8rem' }}
          >{c}</button>
        ))}
      </div>

      {/* Document Grid */}
      {loading ? <div className="loading-center"><div className="spinner"/></div> : (
        docs.length === 0 ? (
          <div style={{ textAlign:'center', padding:'60px 0', color:'var(--text-muted)' }}>
            <span className="material-symbols-outlined" style={{ fontSize:48, display:'block', marginBottom:12, opacity:0.3 }}>folder_open</span>
            <p>Chưa có tài liệu nào{filter !== 'All' ? ` trong mục ${filter}` : ''}</p>
            {isAdmin && <button className="btn btn-primary" style={{ marginTop:12 }} onClick={() => setShowUpload(true)}>Tải lên tài liệu đầu tiên</button>}
          </div>
        ) : (
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(280px,1fr))', gap:16 }}>
            {docs.map(doc => {
              const color = CAT_COLOR[doc.category] || '#94a3b8'
              return (
                <div key={doc.id} style={{
                  background:'var(--surface-1)', border:'1px solid var(--border)', borderRadius:12,
                  padding:20, display:'flex', flexDirection:'column', gap:12, transition:'box-shadow 150ms',
                  borderTop:`3px solid ${color}`,
                }}>
                  {/* Icon + title */}
                  <div style={{ display:'flex', gap:12, alignItems:'flex-start' }}>
                    <div style={{ width:44, height:44, borderRadius:10, background:`${color}18`, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                      <span className="material-symbols-outlined" style={{ fontSize:24, color }}>{fileIcon(doc.mime_type)}</span>
                    </div>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontWeight:600, fontSize:'0.925rem', lineHeight:1.3, marginBottom:2 }}>{doc.title}</div>
                      <span style={{ fontSize:'0.7rem', padding:'2px 8px', borderRadius:999, background:`${color}15`, color }}>{doc.category}</span>
                    </div>
                  </div>

                  {doc.description && <p style={{ fontSize:'0.82rem', color:'var(--text-muted)', lineHeight:1.5, margin:0, display:'-webkit-box', WebkitLineClamp:2, WebkitBoxOrient:'vertical', overflow:'hidden' }}>{doc.description}</p>}

                  {/* Meta */}
                  <div style={{ fontSize:'0.72rem', color:'var(--outline)', display:'flex', justifyContent:'space-between' }}>
                    <span>📤 {doc.uploaded_by_name}</span>
                    <span>{doc.file_size ? fmtSize(doc.file_size) : ''} · ⬇ {doc.download_count || 0}</span>
                  </div>

                  {/* Actions */}
                  <div style={{ display:'flex', gap:8, marginTop:'auto' }}>
                    {doc.file_url && (
                      <button className="btn btn-primary btn-sm" style={{ flex:1, fontSize:'0.78rem' }} onClick={() => handleDownload(doc)}>
                        <span className="material-symbols-outlined" style={{ fontSize:15 }}>download</span> Tải về
                      </button>
                    )}
                    {isAdmin && (
                      <button className="btn btn-ghost btn-sm" onClick={() => handleDelete(doc)} style={{ color:'var(--tertiary)' }}>
                        <span className="material-symbols-outlined" style={{ fontSize:16 }}>delete</span>
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )
      )}

      {/* Upload Modal */}
      {showUpload && (
        <div className="modal-overlay" onClick={() => setShowUpload(false)}>
          <div className="modal-container" onClick={e => e.stopPropagation()} style={{ maxWidth:480 }}>
            <div className="modal-header">
              <div><div className="modal-title">📤 Tải lên tài liệu</div></div>
              <button className="modal-close" onClick={() => setShowUpload(false)}><span className="material-symbols-outlined">close</span></button>
            </div>
            <form onSubmit={handleUpload}>
              <div className="modal-body" style={{ display:'flex', flexDirection:'column', gap:14 }}>
                <div className="form-group">
                  <label className="form-label">Tiêu đề *</label>
                  <input className="form-input" required value={form.title} onChange={e => setForm(f => ({...f, title: e.target.value}))} placeholder="VD: Quy trình onboarding nhân viên mới" />
                </div>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                  <div className="form-group">
                    <label className="form-label">Danh mục</label>
                    <select className="form-select" value={form.category} onChange={e => setForm(f => ({...f, category: e.target.value}))}>
                      {CATEGORIES.filter(c => c !== 'All').map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Mô tả</label>
                  <textarea className="form-textarea" rows={2} value={form.description} onChange={e => setForm(f => ({...f, description: e.target.value}))} placeholder="Mô tả ngắn về tài liệu..." />
                </div>
                <div className="form-group">
                  <label className="form-label">File đính kèm</label>
                  <input type="file" onChange={e => setFile(e.target.files[0])} accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.mp4,.zip" style={{ color:'var(--on-surface)' }} />
                  <p style={{ margin:'4px 0 0', fontSize:'0.75rem', color:'var(--text-muted)' }}>PDF, Word, Excel, PowerPoint, Ảnh, Video</p>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowUpload(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary" disabled={uploading}>
                  {uploading ? <><div className="spinner" style={{ width:14, height:14, borderWidth:2 }}/> Đang tải...</> : <><span className="material-symbols-outlined" style={{ fontSize:16 }}>upload</span> Tải lên</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
