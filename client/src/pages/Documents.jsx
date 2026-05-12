import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import api from '../api'

const CATEGORIES = ['All','HR','IT','Finance','Admin','Training','General']
const CAT_ICONS  = { HR:'people', IT:'computer', Finance:'account_balance', Admin:'admin_panel_settings', Training:'school', General:'folder', All:'folder_open' }
const CAT_COLOR  = { HR:'#f97316', IT:'#60a5fa', Finance:'#4edea3', Admin:'#a78bfa', Training:'#fbbf24', General:'#94a3b8' }

function fileIcon(mime) {
  if (!mime) return 'description'
  if (mime.includes('pdf'))          return 'picture_as_pdf'
  if (mime.includes('sheet') || mime.includes('excel')) return 'table_chart'
  if (mime.includes('word') || mime.includes('doc'))    return 'article'
  if (mime.includes('presentation') || mime.includes('powerpoint')) return 'co_present'
  if (mime.includes('image'))        return 'image'
  if (mime.includes('video'))        return 'movie'
  return 'description'
}

function fileType(mime) {
  if (!mime) return 'Tài liệu'
  if (mime.includes('pdf'))          return 'PDF'
  if (mime.includes('sheet') || mime.includes('excel')) return 'Excel'
  if (mime.includes('word') || mime.includes('doc'))    return 'Word'
  if (mime.includes('presentation') || mime.includes('powerpoint')) return 'PowerPoint'
  if (mime.includes('image'))        return 'Hình ảnh'
  if (mime.includes('video'))        return 'Video'
  return 'Tài liệu'
}

function fmtSize(bytes) {
  if (!bytes) return ''
  if (bytes > 1048576) return (bytes / 1048576).toFixed(1) + ' MB'
  return (bytes / 1024).toFixed(0) + ' KB'
}

function timeAgo(dateStr) {
  const diff = (Date.now() - new Date(dateStr)) / 1000
  if (diff < 3600)   return Math.floor(diff / 60) + ' phút trước'
  if (diff < 86400)  return Math.floor(diff / 3600) + ' giờ trước'
  if (diff < 604800) return Math.floor(diff / 86400) + ' ngày trước'
  return new Date(dateStr).toLocaleDateString('vi-VN')
}

export default function Documents() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const isAdmin = ['SuperAdmin', 'Admin'].includes(user?.role)

  const [docs, setDocs]             = useState([])
  const [filter, setFilter]         = useState('All')
  const [search, setSearch]         = useState('')
  const [loading, setLoading]       = useState(true)
  const [showUpload, setShowUpload] = useState(false)
  const [uploading, setUploading]   = useState(false)
  const [downloading, setDownloading] = useState(null) // doc.id being downloaded
  const [form, setForm]             = useState({ title: '', description: '', category: 'General' })
  const [file, setFile]             = useState(null)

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
      showToast('✅ Tài liệu đã được đăng', 'success')
      setShowUpload(false)
      setForm({ title: '', description: '', category: 'General' })
      setFile(null)
      load()
    } catch (err) { showToast('❌ ' + err.message, 'error') }
    finally { setUploading(false) }
  }

  async function handleDownload(doc) {
    setDownloading(doc.id)
    try {
      const { url, file_name } = await api.downloadDoc(doc.id)
      // Force download with original filename
      const a = document.createElement('a')
      a.href = url
      a.download = file_name || doc.title
      a.target = '_blank'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      showToast(`📥 Đang tải: ${file_name || doc.title}`, 'success')
    } catch { showToast('Lỗi tải file', 'error') }
    finally { setDownloading(null) }
  }

  async function handleDelete(doc) {
    if (!confirm(`Xóa tài liệu "${doc.title}"?`)) return
    try {
      await api.deleteDocument(doc.id)
      showToast('Đã xóa', 'success'); load()
    } catch (err) { showToast('❌ ' + err.message, 'error') }
  }

  const SIZES = { IT: 0, HR: 0, Finance: 0, Admin: 0, Training: 0, General: 0 }
  docs.forEach(d => { if (SIZES[d.category] !== undefined) SIZES[d.category]++ })

  const filtered = docs.filter(d =>
    (filter === 'All' || d.category === filter) &&
    (!search || d.title.toLowerCase().includes(search.toLowerCase()) || (d.description || '').toLowerCase().includes(search.toLowerCase()))
  )

  // Split: featured = first 2 items, rest = remaining
  const featured = filtered.slice(0, 2)
  const rest     = filtered.slice(2)

  return (
    <div>
      {/* ── Header ── */}
      <div className="page-header">
        <div className="page-header-actions">
          <div>
            <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="material-symbols-outlined" style={{ color: 'var(--primary)' }}>library_books</span>
              Tri thức nội bộ
            </h1>
            <p>Tài liệu quy trình, đào tạo và hướng dẫn chính thức của công ty</p>
          </div>
          {isAdmin && (
            <button className="btn btn-primary" onClick={() => setShowUpload(true)}>
              <span className="material-symbols-outlined">post_add</span> Đăng tài liệu
            </button>
          )}
        </div>
      </div>

      {/* ── Category Pills ── */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap', alignItems: 'center' }}>
        {CATEGORIES.map(cat => {
          const color = CAT_COLOR[cat] || 'var(--primary)'
          const active = filter === cat
          const count = cat === 'All' ? docs.length : (SIZES[cat] || 0)
          return (
            <button key={cat} onClick={() => setFilter(cat)} style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '7px 14px', borderRadius: 999, border: 'none', cursor: 'pointer',
              fontWeight: 600, fontSize: '0.8rem', transition: 'all 150ms',
              background: active ? color : 'var(--surface-1)',
              color: active ? '#fff' : 'var(--on-surface-variant)',
              boxShadow: active ? `0 2px 10px ${color}50` : '0 1px 3px rgba(0,0,0,0.15)',
            }}>
              <span className="material-symbols-outlined" style={{ fontSize: 15 }}>{CAT_ICONS[cat]}</span>
              {cat}
              <span style={{
                padding: '1px 7px', borderRadius: 999, fontSize: '0.7rem',
                background: active ? 'rgba(255,255,255,0.25)' : 'var(--surface-container)',
                color: active ? '#fff' : 'var(--on-surface-variant)',
              }}>{count}</span>
            </button>
          )
        })}

        {/* Search */}
        <div className="search-bar" style={{ marginLeft: 'auto', maxWidth: 260 }}>
          <span className="material-symbols-outlined icon">search</span>
          <input placeholder="Tìm tài liệu..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
      </div>

      {/* ── Content ── */}
      {loading ? <div className="loading-center"><div className="spinner" /></div> : filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '80px 0', color: 'var(--text-muted)' }}>
          <span className="material-symbols-outlined" style={{ fontSize: 56, display: 'block', marginBottom: 14, opacity: 0.25 }}>
            {search ? 'search_off' : 'library_books'}
          </span>
          <p style={{ fontSize: '1rem', marginBottom: 8 }}>
            {search ? `Không tìm thấy tài liệu nào cho "${search}"` : `Chưa có tài liệu nào${filter !== 'All' ? ` trong mục ${filter}` : ''}`}
          </p>
          {isAdmin && !search && (
            <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={() => setShowUpload(true)}>
              <span className="material-symbols-outlined">post_add</span> Đăng tài liệu đầu tiên
            </button>
          )}
        </div>
      ) : (
        <>
          {/* ── Featured Row (top 2) ── */}
          {featured.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: featured.length === 1 ? '1fr' : '1fr 1fr', gap: 20, marginBottom: 24 }}>
              {featured.map(doc => (
                <ArticleCard key={doc.id} doc={doc} featured isAdmin={isAdmin}
                  downloading={downloading} onDownload={handleDownload} onDelete={handleDelete} />
              ))}
            </div>
          )}

          {/* ── Article List (remaining) ── */}
          {rest.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', paddingBottom: 8, borderBottom: '1px solid var(--border)' }}>
                Tài liệu khác · {rest.length} bài
              </div>
              {rest.map(doc => (
                <ArticleCard key={doc.id} doc={doc} featured={false} isAdmin={isAdmin}
                  downloading={downloading} onDownload={handleDownload} onDelete={handleDelete} />
              ))}
            </div>
          )}
        </>
      )}

      {/* ── Upload Modal ── */}
      {showUpload && (
        <div className="modal-overlay" onClick={() => setShowUpload(false)}>
          <div className="modal-container" onClick={e => e.stopPropagation()} style={{ maxWidth: 520 }}>
            <div className="modal-header">
              <div>
                <div className="modal-title">📤 Đăng tài liệu mới</div>
                <div className="modal-subtitle">Tài liệu sẽ hiển thị như một bài viết trên trang Tri thức nội bộ</div>
              </div>
              <button className="modal-close" onClick={() => setShowUpload(false)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleUpload}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="form-group">
                  <label className="form-label">Tiêu đề bài viết *</label>
                  <input className="form-input" required value={form.title}
                    onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                    placeholder="VD: Quy trình onboarding nhân viên mới 2025" />
                </div>
                <div className="form-group">
                  <label className="form-label">Danh mục</label>
                  <select className="form-select" value={form.category}
                    onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
                    {CATEGORIES.filter(c => c !== 'All').map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Mô tả / Tóm tắt nội dung</label>
                  <textarea className="form-textarea" rows={3} value={form.description}
                    onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                    placeholder="Mô tả ngắn giúp người đọc hiểu nội dung trước khi tải về..." />
                </div>
                <div className="form-group">
                  <label className="form-label">File đính kèm</label>
                  <input type="file" onChange={e => setFile(e.target.files[0])}
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.mp4,.zip"
                    style={{ color: 'var(--on-surface)' }} />
                  <p style={{ margin: '4px 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Hỗ trợ: PDF, Word, Excel, PowerPoint, Ảnh, Video · Tên file gốc sẽ được bảo lưu khi download
                  </p>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowUpload(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary" disabled={uploading}>
                  {uploading
                    ? <><div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> Đang đăng...</>
                    : <><span className="material-symbols-outlined" style={{ fontSize: 16 }}>publish</span> Đăng tài liệu</>
                  }
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Article Card Component ────────────────────────────────────────────────────
function ArticleCard({ doc, featured, isAdmin, downloading, onDownload, onDelete }) {
  const color = CAT_COLOR[doc.category] || '#94a3b8'
  const icon  = fileIcon(doc.mime_type)
  const type  = fileType(doc.mime_type)
  const isDownloading = downloading === doc.id

  if (featured) {
    // Large card — newspaper-style
    return (
      <div style={{
        background: 'var(--surface-1)', border: '1px solid var(--border)', borderRadius: 16,
        overflow: 'hidden', display: 'flex', flexDirection: 'column',
        transition: 'box-shadow 200ms ease',
        boxShadow: '0 2px 12px rgba(0,0,0,0.12)',
      }}
        onMouseEnter={e => e.currentTarget.style.boxShadow = '0 8px 28px rgba(0,0,0,0.2)'}
        onMouseLeave={e => e.currentTarget.style.boxShadow = '0 2px 12px rgba(0,0,0,0.12)'}
      >
        {/* Color band */}
        <div style={{ height: 4, background: `linear-gradient(90deg, ${color}, ${color}88)` }} />

        <div style={{ padding: '22px 24px', flex: 1, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Category + type badge */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: '0.7rem', padding: '3px 10px', borderRadius: 999, background: `${color}18`, color, fontWeight: 700, letterSpacing: '0.04em' }}>
              {doc.category}
            </span>
            <span style={{ fontSize: '0.7rem', padding: '3px 10px', borderRadius: 999, background: 'var(--surface-container)', color: 'var(--on-surface-variant)', fontWeight: 600 }}>
              <span className="material-symbols-outlined" style={{ fontSize: 11, verticalAlign: 'middle', marginRight: 3 }}>{icon}</span>
              {type}
            </span>
          </div>

          {/* Title */}
          <h2 style={{ fontSize: '1.15rem', fontWeight: 700, lineHeight: 1.35, margin: 0, color: 'var(--on-surface)' }}>
            {doc.title}
          </h2>

          {/* Description / excerpt */}
          {doc.description ? (
            <p style={{ fontSize: '0.875rem', color: 'var(--on-surface-variant)', lineHeight: 1.65, margin: 0, flex: 1,
              display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
              {doc.description}
            </p>
          ) : (
            <p style={{ fontSize: '0.875rem', color: 'var(--outline)', lineHeight: 1.6, margin: 0, flex: 1, fontStyle: 'italic' }}>
              Nhấn "Tải về" để xem nội dung tài liệu này.
            </p>
          )}

          {/* Meta row */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: '0.75rem', color: 'var(--outline)', paddingTop: 12, borderTop: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{ width: 24, height: 24, borderRadius: '50%', background: `${color}25`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <span className="material-symbols-outlined" style={{ fontSize: 13, color }}>person</span>
              </div>
              <span style={{ fontWeight: 500, color: 'var(--on-surface-variant)' }}>{doc.uploaded_by_name}</span>
            </div>
            <span>•</span>
            <span>{timeAgo(doc.created_at)}</span>
            {doc.file_size && <><span>•</span><span>{fmtSize(doc.file_size)}</span></>}
            {doc.download_count > 0 && (
              <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4 }}>
                <span className="material-symbols-outlined" style={{ fontSize: 13 }}>download</span>
                {doc.download_count}
              </span>
            )}
          </div>

          {/* Actions */}
          <div style={{ display: 'flex', gap: 8 }}>
            {doc.file_url && (
              <button className="btn btn-primary" style={{ flex: 1, fontSize: '0.82rem' }}
                onClick={() => onDownload(doc)} disabled={isDownloading}>
                {isDownloading
                  ? <><div className="spinner" style={{ width: 13, height: 13, borderWidth: 2 }} /> Đang tải...</>
                  : <><span className="material-symbols-outlined" style={{ fontSize: 16 }}>download</span> Tải về tài liệu</>
                }
              </button>
            )}
            {isAdmin && (
              <button className="btn btn-ghost btn-sm" onClick={() => onDelete(doc)} style={{ color: 'var(--tertiary)' }} title="Xóa tài liệu">
                <span className="material-symbols-outlined" style={{ fontSize: 17 }}>delete</span>
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }

  // ── Compact list row ────────────────────────────────────────────────────────
  return (
    <div style={{
      background: 'var(--surface-1)', border: '1px solid var(--border)', borderRadius: 12,
      padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 16,
      transition: 'background 150ms, box-shadow 150ms',
    }}
      onMouseEnter={e => { e.currentTarget.style.background = 'var(--surface-2)'; e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.1)' }}
      onMouseLeave={e => { e.currentTarget.style.background = 'var(--surface-1)'; e.currentTarget.style.boxShadow = 'none' }}
    >
      {/* Icon */}
      <div style={{ width: 42, height: 42, borderRadius: 10, background: `${color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <span className="material-symbols-outlined" style={{ fontSize: 22, color }}>{icon}</span>
      </div>

      {/* Text */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <span style={{ fontWeight: 600, fontSize: '0.925rem', color: 'var(--on-surface)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {doc.title}
          </span>
          <span style={{ fontSize: '0.65rem', padding: '2px 7px', borderRadius: 999, background: `${color}15`, color, fontWeight: 700, flexShrink: 0 }}>
            {doc.category}
          </span>
        </div>
        {doc.description && (
          <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--on-surface-variant)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {doc.description}
          </p>
        )}
        <div style={{ display: 'flex', gap: 12, marginTop: 4, fontSize: '0.72rem', color: 'var(--outline)' }}>
          <span>{doc.uploaded_by_name}</span>
          <span>•</span>
          <span>{timeAgo(doc.created_at)}</span>
          {doc.file_size && <><span>•</span><span>{fmtSize(doc.file_size)}</span></>}
          {doc.download_count > 0 && <><span>•</span><span>⬇ {doc.download_count}</span></>}
        </div>
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', gap: 6, flexShrink: 0, alignItems: 'center' }}>
        {doc.file_url && (
          <button className="btn btn-secondary btn-sm" style={{ fontSize: '0.78rem', gap: 5 }}
            onClick={() => onDownload(doc)} disabled={isDownloading}>
            {isDownloading
              ? <div className="spinner" style={{ width: 12, height: 12, borderWidth: 2 }} />
              : <span className="material-symbols-outlined" style={{ fontSize: 15 }}>download</span>
            }
            {isDownloading ? 'Đang tải...' : 'Tải về'}
          </button>
        )}
        {isAdmin && (
          <button className="btn btn-ghost btn-sm" onClick={() => onDelete(doc)} style={{ color: 'var(--tertiary)' }}>
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>delete</span>
          </button>
        )}
      </div>
    </div>
  )
}
