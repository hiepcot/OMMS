import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useToast } from '../context/ToastContext'
import { useI18n } from '../i18n'
import api from '../api'

const COMPLIANCE_CONFIG = {
  compliant:     { label: 'Compliant',      color: '#4edea3', bg: 'rgba(78,222,163,0.1)',   icon: 'check_circle' },
  expiring_soon: { label: 'Sắp hết hạn',   color: '#fbbf24', bg: 'rgba(251,191,36,0.1)',   icon: 'schedule' },
  expired:       { label: 'Đã hết hạn',    color: '#f87171', bg: 'rgba(248,113,113,0.1)',  icon: 'error' },
  unassigned:    { label: 'Chưa phân bổ',  color: '#94a3b8', bg: 'rgba(148,163,184,0.1)', icon: 'help_outline' },
}

export default function Licenses() {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { t } = useI18n()
  const [licenses, setLicenses] = useState([])
  const [summary, setSummary] = useState([])
  const [softwareSummary, setSoftwareSummary] = useState([])
  const [stats, setStats] = useState({ total: 0, compliant: 0, expiringSoon: 0, expired: 0, unassigned: 0 })
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [activeTab, setActiveTab] = useState('list')
  // Staff Roster state
  const [staff, setStaff]           = useState([])
  const [staffStats, setStaffStats] = useState({ total:0, active:0, withEmail:0 })
  const [staffLoading, setStaffLoading] = useState(false)
  const [staffSearch, setStaffSearch]   = useState('')
  const [staffDepts, setStaffDepts]     = useState([])
  const [staffDept, setStaffDept]       = useState('')
  const [showStaffForm, setShowStaffForm] = useState(false)
  const [editingStaff, setEditingStaff]   = useState(null)
  const [staffForm, setStaffForm] = useState({ full_name:'', email:'', department_name:'', position:'', start_date:'' })
  const [importing, setImporting]   = useState(false)
  const importRef = useRef()

  useEffect(() => {
    loadData()
    loadStaff() // Load staff stats immediately for tab count
  }, [search, filterStatus])

  useEffect(() => {
    if (activeTab==='staff') loadStaff()
  }, [activeTab, staffSearch, staffDept])

  async function loadStaff() {
    setStaffLoading(true)
    try {
      const params = {}
      if (staffSearch) params.search = staffSearch
      if (staffDept)   params.department = staffDept
      const res = await api.getStaff(params)
      setStaff(res.data || [])
      setStaffStats(res.stats || {})
      const depts = await api.getStaffDepts()
      setStaffDepts(depts || [])
    } catch { showToast('Lỗi tải danh sách nhân sự','error') }
    finally { setStaffLoading(false) }
  }
  async function handleStaffSubmit(e) {
    e.preventDefault()
    try {
      if (editingStaff) { await api.updateStaff(editingStaff.id, staffForm); showToast('Đã cập nhật','success') }
      else { await api.createStaff({ ...staffForm, status:'Active' }); showToast('Đã thêm nhân sự','success') }
      setShowStaffForm(false); setEditingStaff(null)
      loadStaff()
    } catch(err) { showToast('❌ '+err.message,'error') }
  }
  async function handleStaffDelete(s) {
    const reason = prompt(`Lý do offboard ${s.full_name}? (bỏ trống nếu không có)`)
    if (reason === null) return // cancelled
    try { await api.deleteStaff(s.id, reason); showToast('✅ Đã offboard — dữ liệu được lưu lại','success'); loadStaff() }
    catch(err) { showToast('❌ '+err.message,'error') }
  }
  async function handleStaffSync() {
    if (!confirm('Hệ thống sẽ quét danh mục "Nhân viên" trong Assets và thêm những người chưa có vào báo cáo này. Tiếp tục?')) return
    setStaffLoading(true)
    try {
      const res = await api.syncStaffFromAssets()
      showToast(`✅ Đã đồng bộ: ${res.inserted} nhân sự mới, bỏ qua ${res.skipped} người đã có.`, 'success')
      loadStaff()
    } catch (err) { showToast('❌ '+err.message, 'error') }
    finally { setStaffLoading(false) }
  }
  async function handleImport(e) {
    const file = e.target.files[0]; if (!file) return
    setImporting(true)
    try {
      const r = await api.importStaff(file)
      showToast(`✅ Import: ${r.inserted} thêm mới, ${r.skipped} bỏ qua`,'success')
      loadStaff()
    } catch(err) { showToast('❌ '+err.message,'error') }
    finally { setImporting(false); e.target.value='' }
  }
  function openStaffEdit(s) {
    setEditingStaff(s)
    setStaffForm({ full_name:s.full_name, email:s.email||'', department_name:s.department_name||'', position:s.position||'', start_date:s.start_date?.slice(0,10)||'' })
    setShowStaffForm(true)
  }

  async function loadData() {
    setLoading(true)
    try {
      const params = {}
      if (search) params.search = search
      if (filterStatus) params.status = filterStatus

      const [listRes, sumRes, softwareRes] = await Promise.all([
        api.getLicenses(params),
        api.getLicenseSummary(),
        api.getLicenseSoftwareSummary(),
      ])
      setLicenses(listRes.data || [])
      setStats(listRes.stats || {})
      setSummary(sumRes || [])
      setSoftwareSummary(softwareRes || [])
    } catch (err) {
      showToast(t.errors?.loadFailed || 'Error loading data', 'error')
    } finally {
      setLoading(false)
    }
  }

  const totalLicenseCost = licenses.reduce((s, l) => s + parseFloat(l.purchase_cost || 0), 0)

  if (loading) return <div className="loading-center"><div className="spinner" /></div>

  return (
    <div>
      {/* ── Page Header ───────────────────────────────────────── */}
      <div className="page-header">
        <div className="page-header-actions">
          <div>
            <h1>{t.licenses?.title || 'License Compliance'}</h1>
            <p>{t.licenses?.subtitle || 'Track software license compliance'}</p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-secondary btn-sm" onClick={loadData}>
              <span className="material-symbols-outlined icon-sm">refresh</span>
              {t.licenses?.refresh || 'Refresh'}
            </button>
            <button className="btn btn-primary btn-sm" onClick={() => navigate('/inventory?category=license')}>
              <span className="material-symbols-outlined icon-sm">add</span>
              {t.licenses?.addLicense || 'Add License'}
            </button>
          </div>
        </div>
      </div>

      {/* ── Compliance Stats ───────────────────────────────────── */}
      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(5,1fr)', marginBottom: 20 }}>
        {[
          { label: t.licenses?.total || 'Total',         value: stats.total || staffStats.withEmail || 0,       color: 'var(--on-surface)',  icon: 'description' },
          { label: t.licenses?.compliant || 'Compliant',   value: stats.compliant || staffStats.withEmail || 0,   color: '#4edea3',            icon: 'check_circle' },
          { label: t.licenses?.expiringSoon || 'Expiring',  value: stats.expiringSoon || 0,color: '#fbbf24',            icon: 'schedule' },
          { label: t.licenses?.expired || 'Expired',       value: stats.expired || 0,     color: '#f87171',            icon: 'error' },
          { label: t.licenses?.unassigned || 'Unassigned',  value: stats.unassigned || 0,  color: '#94a3b8',            icon: 'help_outline' },
        ].map(s => (
          <div key={s.label} className="stat-card" style={{ position: 'relative', overflow: 'hidden', padding: '14px 16px' }}>
            <div style={{ position: 'absolute', top: -16, right: -16, width: 60, height: 60, borderRadius: '50%', background: s.color, opacity: 0.08, filter: 'blur(12px)' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div className="stat-label" style={{ fontSize: '0.6875rem' }}>{s.label}</div>
                <div className="stat-value" style={{ color: s.color, fontSize: '1.5rem' }}>{s.value}</div>
              </div>
              <span className="material-symbols-outlined" style={{ fontSize: 22, color: s.color, opacity: 0.6 }}>{s.icon}</span>
            </div>
          </div>
        ))}
      </div>

      {/* ── Compliance Score Bar ───────────────────────────────── */}
      {stats.total > 0 && (
        <div className="chart-container" style={{ marginBottom: 20, padding: '16px 20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--on-surface)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="material-symbols-outlined" style={{ fontSize: 18, color: 'var(--primary)' }}>shield</span>
              {t.licenses?.compliance || 'Compliance Score'}
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: 800, color: stats.compliant / stats.total > 0.8 ? '#4edea3' : stats.compliant / stats.total > 0.5 ? '#fbbf24' : '#f87171' }}>
              {Math.round((stats.compliant / stats.total) * 100)}%
            </div>
          </div>
          {/* Stacked bar */}
          <div style={{ height: 12, borderRadius: 6, overflow: 'hidden', display: 'flex', background: 'var(--surface-container-highest)' }}>
            {[
              { key: 'compliant',     count: stats.compliant,    color: '#4edea3' },
              { key: 'expiring_soon', count: stats.expiringSoon, color: '#fbbf24' },
              { key: 'expired',       count: stats.expired,      color: '#f87171' },
              { key: 'unassigned',    count: stats.unassigned,   color: '#6b7280' },
            ].map(seg => (
              <div key={seg.key} style={{
                width: `${(seg.count / stats.total) * 100}%`,
                background: seg.color,
                transition: 'width 0.8s ease',
              }} />
            ))}
          </div>
          <div style={{ display: 'flex', gap: 20, marginTop: 8, flexWrap: 'wrap' }}>
            {Object.entries(COMPLIANCE_CONFIG).map(([key, cfg]) => (
              <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.75rem', color: 'var(--on-surface-variant)' }}>
                <div style={{ width: 8, height: 8, borderRadius: 2, background: cfg.color }} />
                {cfg.label}: {stats[key === 'expiring_soon' ? 'expiringSoon' : key] || 0}
              </div>
            ))}
          </div>
          <div style={{ marginTop: 8, fontSize: '0.75rem', color: 'var(--on-surface-variant)' }}>
            Tổng chi phí license: <strong style={{ color: 'var(--primary)' }}>
              ${totalLicenseCost.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </strong>
          </div>
        </div>
      )}

      {/* ── Tabs ──────────────────────────────────────────────── */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 20, borderBottom: '1px solid var(--surface-container-highest)', paddingBottom: 0 }}>
        {[
          { key: 'list',    label: t.licenses?.listTab || 'License List', icon: 'list' },
          { key: 'summary', label: t.licenses?.summaryTab || 'By Department', icon: 'group_work' },
          { key: 'staff',   label: `👥 Nhân sự / O365 (${staffStats.active||0})`, icon: 'badge' },
        ].map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '8px 16px', background: 'none', border: 'none', cursor: 'pointer',
              fontSize: '0.875rem', fontWeight: 500,
              color: activeTab === tab.key ? 'var(--primary)' : 'var(--on-surface-variant)',
              borderBottom: activeTab === tab.key ? '2px solid var(--primary)' : '2px solid transparent',
              marginBottom: -1, transition: 'all 150ms ease',
            }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── List Tab ──────────────────────────────────────────── */}
      {activeTab === 'list' && (
        <div>
          {/* Search + filter */}
          <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="search-bar" style={{ flex: 1, minWidth: 240, maxWidth: 400 }}>
              <span className="material-symbols-outlined icon">search</span>
              <input
                placeholder={t.licenses?.search || 'Search licenses...'}
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <select
              className="form-select"
              style={{ width: 'auto', minWidth: 160 }}
              value={filterStatus}
              onChange={e => setFilterStatus(e.target.value)}
            >
              <option value="">{t.inventory?.filterStatus || 'All Status'}</option>
              <option value="Active">Active</option>
              <option value="In Storage">Inactive</option>
            </select>
          </div>

          {licenses.length === 0 ? (
            <div className="empty-state" style={{ padding: '60px 0' }}>
              <span className="material-symbols-outlined" style={{ fontSize: 48, opacity: 0.3 }}>description</span>
              <p style={{ marginTop: 12 }}>{t.licenses?.noData || 'No licenses found'}</p>
              <p style={{ fontSize: '0.8125rem', color: 'var(--outline)' }}>
                {t.licenses?.noDataHint || 'Create a Software License category'}
              </p>
            </div>
          ) : (
            <div className="data-table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>License / Tag</th>
                    <th>{t.licenses?.utilization || 'Mức sử dụng'}</th>
                    <th>{t.users?.department || 'Department'}</th>
                    <th>{t.users?.user || 'User'}</th>
                    <th>Hết hạn</th>
                    <th>Compliance</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {licenses.map(l => {
                    const cfg = COMPLIANCE_CONFIG[l.complianceStatus] || COMPLIANCE_CONFIG.unassigned
                    const daysText = l.daysUntilExpiry !== null
                      ? l.daysUntilExpiry < 0
                        ? `Hết hạn ${Math.abs(l.daysUntilExpiry)} ngày trước`
                        : l.daysUntilExpiry === 0
                        ? 'Hết hạn hôm nay'
                        : `Còn ${l.daysUntilExpiry} ngày`
                      : 'Không có hạn'
                    return (
                      <tr key={l.id}>
                        <td>
                          <div style={{ fontWeight: 600, color: 'var(--on-surface)' }}>{l.name}</div>
                          <div className="mono" style={{ fontSize: '0.75rem' }}>{l.asset_tag}</div>
                        </td>
                        <td>
                          <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                            <div style={{ flex:1, minWidth:80 }}>
                              <div style={{ fontSize:'0.75rem', marginBottom:2, display:'flex', justifyContent:'space-between' }}>
                                <span>{l.quantity_assigned || 0} / {l.total_seats || 0}</span>
                                <span>{l.total_seats > 0 ? Math.round((l.quantity_assigned/l.total_seats)*100) : 0}%</span>
                              </div>
                              <div style={{ height:4, borderRadius:2, background:'var(--surface-container-highest)', overflow:'hidden' }}>
                                <div style={{
                                  height:'100%',
                                  width: `${Math.min(100, (l.quantity_assigned/l.total_seats)*100)}%`,
                                  background: (l.quantity_assigned/l.total_seats) > 0.9 ? 'var(--error)' : 'var(--primary)'
                                }} />
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>{l.department_name || <span style={{ color: 'var(--outline)' }}>—</span>}</td>
                        <td>{l.assigned_user_name || <span style={{ color: 'var(--outline)' }}>Chưa giao</span>}</td>
                        <td>
                          <div style={{ fontSize: '0.8125rem' }}>
                            {l.warranty_expires
                              ? new Date(l.warranty_expires).toLocaleDateString('vi-VN')
                              : <span style={{ color: 'var(--outline)' }}>—</span>
                            }
                          </div>
                          <div style={{ fontSize: '0.6875rem', color: l.daysUntilExpiry !== null && l.daysUntilExpiry < 30 ? cfg.color : 'var(--outline)' }}>
                            {daysText}
                          </div>
                        </td>
                        <td>
                          <span style={{
                            display: 'inline-flex', alignItems: 'center', gap: 4,
                            fontSize: '0.6875rem', padding: '3px 10px', borderRadius: 999,
                            background: cfg.bg, color: cfg.color, fontWeight: 600,
                          }}>
                            <span className="material-symbols-outlined" style={{ fontSize: 12 }}>{cfg.icon}</span>
                            {cfg.label}
                          </span>
                        </td>
                        <td>
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => navigate(`/assets/${l.id}`)}
                          >
                            <span className="material-symbols-outlined icon-sm">open_in_new</span>
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── Summary Tab ───────────────────────────────────────── */}
      {activeTab === 'summary' && (
        <div>
          {softwareSummary.length > 0 && (
            <div className="chart-container" style={{ padding: '16px 20px', marginBottom: 16 }}>
              <div style={{ fontWeight: 600, fontSize: '0.9375rem', color: 'var(--on-surface)', marginBottom: 12 }}>
                Software License Summary
              </div>
              <div className="data-table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Software</th>
                      <th style={{ textAlign: 'right' }}>License Pools</th>
                      <th style={{ textAlign: 'right' }}>Total Seats</th>
                      <th style={{ textAlign: 'right' }}>Assigned</th>
                      <th style={{ textAlign: 'right' }}>Available</th>
                    </tr>
                  </thead>
                  <tbody>
                    {softwareSummary.map(row => (
                      <tr key={row.software_name}>
                        <td style={{ fontWeight: 600 }}>{row.software_name}</td>
                        <td style={{ textAlign: 'right' }}>{row.pools}</td>
                        <td style={{ textAlign: 'right' }}>{row.total_seats}</td>
                        <td style={{ textAlign: 'right', color: '#60a5fa' }}>{row.assigned_seats}</td>
                        <td style={{ textAlign: 'right', color: row.available_seats > 0 ? '#4edea3' : 'var(--outline)' }}>{row.available_seats}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {summary.length === 0 ? (
            <div className="empty-state" style={{ padding: '60px 0' }}>
              <span className="material-symbols-outlined" style={{ fontSize: 48, opacity: 0.3 }}>group_work</span>
              <p style={{ marginTop: 12 }}>Không có dữ liệu tổng hợp</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {summary.map((row, i) => {
                const utilPct = parseInt(row.utilization || 0)
                return (
                  <div key={i} className="chart-container" style={{ padding: '16px 20px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '0.9375rem', color: 'var(--on-surface)' }}>
                          {row.department || 'Chưa phân phòng'}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)', marginTop: 2 }}>
                          {row.total_licenses} license · Chi phí: ${parseFloat(row.total_cost || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '1.25rem', fontWeight: 800, color: utilPct > 80 ? '#4edea3' : utilPct > 50 ? '#fbbf24' : '#f87171' }}>
                          {utilPct}%
                        </div>
                        <div style={{ fontSize: '0.6875rem', color: 'var(--outline)' }}>Utilization</div>
                      </div>
                    </div>

                    {/* Utilization bar */}
                    <div style={{ height: 6, background: 'var(--surface-container-highest)', borderRadius: 3, overflow: 'hidden', marginBottom: 10 }}>
                      <div style={{
                        height: '100%', borderRadius: 3,
                        width: `${utilPct}%`,
                        background: utilPct > 80 ? '#4edea3' : utilPct > 50 ? '#fbbf24' : '#f87171',
                        transition: 'width 0.8s ease',
                      }} />
                    </div>

                    <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                      {[
                        { label: 'Đã giao', value: row.assigned,      color: '#4edea3' },
                        { label: 'Sắp hết', value: row.expiring_soon, color: '#fbbf24' },
                        { label: 'Hết hạn', value: row.expired,       color: '#f87171' },
                      ].map(s => (
                        <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.8125rem' }}>
                          <div style={{ width: 8, height: 8, borderRadius: 2, background: s.color }} />
                          <span style={{ color: 'var(--on-surface-variant)' }}>{s.label}:</span>
                          <strong style={{ color: s.color }}>{s.value}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ══ STAFF ROSTER TAB ══════════════════════════════════════════════ */}
      {activeTab==='staff' && (
        <div>
          {/* Stats */}
          <div className="stats-grid" style={{gridTemplateColumns:'repeat(4,1fr)',marginBottom:20}}>
            {[
              { label:'Tổng nhân sự',         value:staffStats.total,     color:'var(--on-surface)', icon:'group' },
              { label:'Đang Active',           value:staffStats.active,    color:'#4edea3',           icon:'person' },
              { label:'Có email (O365)',       value:staffStats.withEmail, color:'#60a5fa',           icon:'mail' },
              { label:'Licenses O365 cần mua', value:staffStats.withEmail, color:'#fbbf24',           icon:'sell' },
            ].map(s=>(
              <div key={s.label} className="stat-card">
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                  <div><div className="stat-label">{s.label}</div><div className="stat-value" style={{color:s.color}}>{s.value}</div></div>
                  <span className="material-symbols-outlined" style={{fontSize:26,color:s.color,opacity:0.6}}>{s.icon}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Info note */}
          <div style={{padding:'10px 14px',borderRadius:8,background:'rgba(96,165,250,0.07)',border:'1px solid rgba(96,165,250,0.2)',fontSize:'0.82rem',color:'var(--text-muted)',marginBottom:16,lineHeight:1.6}}>
            <strong style={{color:'#60a5fa'}}>💡 Cách tính license:</strong>{' '}
            Mỗi nhân sự Active có email = 1 license MS Office 365 (hạn 01/01–31/12/{new Date().getFullYear()}).
            Tổng <strong style={{color:'#fbbf24'}}>{staffStats.withEmail} licenses</strong> cần mua/gia hạn năm nay.
          </div>

          {/* Toolbar */}
          <div style={{display:'flex',gap:10,marginBottom:16,flexWrap:'wrap',alignItems:'center'}}>
            <div className="search-bar" style={{flex:1,minWidth:220,maxWidth:340}}>
              <span className="material-symbols-outlined icon">search</span>
              <input placeholder="Tìm theo tên hoặc email..." value={staffSearch} onChange={e=>setStaffSearch(e.target.value)} />
            </div>
            <select className="form-select" style={{width:'auto',minWidth:160}} value={staffDept} onChange={e=>setStaffDept(e.target.value)}>
              <option value="">Tất cả phòng ban</option>
              {staffDepts.map(d=><option key={d} value={d}>{d}</option>)}
            </select>
            <div style={{marginLeft:'auto',display:'flex',gap:8}}>
              <input ref={importRef} type="file" accept=".xlsx,.xls,.csv" style={{display:'none'}} onChange={handleImport}/>
              <button className="btn btn-secondary btn-sm" onClick={()=>importRef.current.click()} disabled={importing}>
                <span className="material-symbols-outlined icon-sm">upload_file</span>
                {importing ? 'Đang import...' : 'Import Excel/CSV'}
              </button>
              <button className="btn btn-secondary btn-sm" onClick={handleStaffSync} title="Đồng bộ từ danh mục Nhân viên trong Assets">
                <span className="material-symbols-outlined icon-sm">sync</span>
                Đồng bộ Assets
              </button>
              <button className="btn btn-primary btn-sm" onClick={()=>{setEditingStaff(null);setStaffForm({full_name:'',email:'',department_name:'',position:'',start_date:''});setShowStaffForm(true)}}>
                <span className="material-symbols-outlined icon-sm">person_add</span> Thêm nhân sự
              </button>
            </div>
          </div>

          {/* Table */}
          {staffLoading ? <div className="loading-center"><div className="spinner"/></div> : staff.length===0 ? (
            <div className="empty-state" style={{padding:'60px 0'}}>
              <span className="material-symbols-outlined" style={{fontSize:48,opacity:0.3}}>group</span>
              <p style={{marginTop:12}}>Chưa có nhân sự nào</p>
              <p style={{fontSize:'0.82rem',color:'var(--outline)'}}>Import từ Excel hoặc thêm thủ công. Onboarding hoàn thành sẽ tự động thêm vào đây.</p>
            </div>
          ) : (
            <div className="data-table-wrapper">
              <table className="data-table">
                <thead><tr>
                  <th>Nhân viên</th>
                  <th>Email</th>
                  <th>Phòng ban</th>
                  <th>Chức vụ</th>
                  <th>Ngày vào</th>
                  <th style={{textAlign:'center'}}>MS Office 365</th>
                  <th style={{textAlign:'center'}}>Nguồn</th>
                  <th style={{textAlign:'right'}}></th>
                </tr></thead>
                <tbody>
                  {staff.map(s=>(
                    <tr key={s.id}>
                      <td>
                        <div style={{display:'flex',alignItems:'center',gap:8}}>
                          <div style={{width:30,height:30,borderRadius:'50%',background:'linear-gradient(135deg,var(--primary),#60a5fa)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'0.75rem',fontWeight:700,color:'#fff',flexShrink:0}}>{s.full_name?.charAt(0)||'?'}</div>
                          <span style={{fontWeight:500}}>{s.full_name}</span>
                        </div>
                      </td>
                      <td className="mono" style={{fontSize:'0.8rem',color:s.email?'var(--primary)':'var(--outline)'}}>{s.email||'—'}</td>
                      <td>{s.department_name||<span style={{color:'var(--outline)'}}>—</span>}</td>
                      <td style={{fontSize:'0.82rem'}}>{s.position||'—'}</td>
                      <td style={{fontSize:'0.8rem'}}>{s.start_date?new Date(s.start_date).toLocaleDateString('vi-VN'):'—'}</td>
                      <td style={{textAlign:'center'}}>
                        {s.email
                          ? <span style={{display:'inline-flex',alignItems:'center',gap:4,fontSize:'0.7rem',padding:'3px 10px',borderRadius:999,background:'rgba(96,165,250,0.1)',color:'#60a5fa',fontWeight:600}}>
                              <span className="material-symbols-outlined" style={{fontSize:12}}>check_circle</span>
                              Active · {new Date().getFullYear()}
                            </span>
                          : <span style={{fontSize:'0.72rem',color:'var(--outline)'}}>Không có email</span>
                        }
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        {s.onboarding_id ? (
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                            <span style={{ padding: '2px 8px', borderRadius: 4, background: 'rgba(78,222,163,0.1)', color: '#4edea3', fontSize: '0.65rem', fontWeight: 700, border: '1px solid rgba(78,222,163,0.2)' }}>
                              🔗 ONBOARDING
                            </span>
                            <span style={{ fontSize: '0.6rem', color: 'var(--outline)', marginTop: 2 }}>#{s.onboarding_id.toString().slice(-4).toUpperCase()}</span>
                          </div>
                        ) : s.source === 'import' ? (
                          <span style={{ padding: '2px 8px', borderRadius: 4, background: 'rgba(96,165,250,0.1)', color: '#60a5fa', fontSize: '0.65rem', fontWeight: 600 }}>
                            📥 IMPORT
                          </span>
                        ) : (
                          <span style={{ padding: '2px 8px', borderRadius: 4, background: 'rgba(148,163,184,0.1)', color: '#94a3b8', fontSize: '0.65rem', fontWeight: 600 }}>
                            ✍️ MANUAL
                          </span>
                        )}
                      </td>
                      <td style={{textAlign:'right'}}>
                        <button className="btn btn-ghost btn-sm" onClick={()=>openStaffEdit(s)} title="Chỉnh sửa"><span className="material-symbols-outlined" style={{fontSize:18}}>edit</span></button>
                        <button className="btn btn-ghost btn-sm" style={{color:'var(--tertiary)'}} onClick={()=>handleStaffDelete(s)} title="Offboard"><span className="material-symbols-outlined" style={{fontSize:18}}>person_off</span></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Add/Edit Staff Modal */}
          {showStaffForm && (
            <div className="modal-overlay" onClick={()=>setShowStaffForm(false)}>
              <div className="modal-container" onClick={e=>e.stopPropagation()} style={{maxWidth:480}}>
                <div className="modal-header">
                  <div className="modal-title">{editingStaff?'Cập nhật nhân sự':'Thêm nhân sự mới'}</div>
                  <button className="modal-close" onClick={()=>setShowStaffForm(false)}><span className="material-symbols-outlined">close</span></button>
                </div>
                <form onSubmit={handleStaffSubmit}>
                  <div className="modal-body" style={{display:'flex',flexDirection:'column',gap:14}}>
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
                      <div className="form-group" style={{gridColumn:'1/-1'}}>
                        <label className="form-label">Họ và tên <span className="required">*</span></label>
                        <input className="form-input" required value={staffForm.full_name} onChange={e=>setStaffForm(f=>({...f,full_name:e.target.value}))}/>
                      </div>
                      <div className="form-group">
                        <label className="form-label">Email (tài khoản O365)</label>
                        <input type="email" className="form-input" value={staffForm.email} onChange={e=>setStaffForm(f=>({...f,email:e.target.value}))} placeholder="ten@company.com"/>
                      </div>
                      <div className="form-group">
                        <label className="form-label">Ngày vào làm</label>
                        <input type="date" className="form-input" value={staffForm.start_date} onChange={e=>setStaffForm(f=>({...f,start_date:e.target.value}))}/>
                      </div>
                      <div className="form-group">
                        <label className="form-label">Phòng ban</label>
                        <input className="form-input" value={staffForm.department_name} onChange={e=>setStaffForm(f=>({...f,department_name:e.target.value}))}/>
                      </div>
                      <div className="form-group">
                        <label className="form-label">Chức vụ</label>
                        <input className="form-input" value={staffForm.position} onChange={e=>setStaffForm(f=>({...f,position:e.target.value}))}/>
                      </div>
                    </div>
                    <div style={{padding:'8px 12px',borderRadius:6,background:'rgba(96,165,250,0.07)',fontSize:'0.78rem',color:'var(--text-muted)'}}>
                      💡 Nhân sự có email sẽ được tính là 1 license MS Office 365
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" className="btn btn-secondary" onClick={()=>setShowStaffForm(false)}>Hủy</button>
                    <button type="submit" className="btn btn-primary">{editingStaff?'Cập nhật':'Thêm vào danh sách'}</button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
