import { useState, useEffect, useRef } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useToast } from '../context/ToastContext'
import { useAuth } from '../context/AuthContext'
import { useI18n } from '../i18n'
import api from '../api'

const STATUS_BADGES = {
  'Active': 'badge-active',
  'Maintenance': 'badge-maintenance',
  'Wait Scrap': 'badge-scrap',
  'In Storage': 'badge-storage',
  'Decommissioned': 'badge-storage',
  'Lost': 'badge-scrap',
}

const STATUS_OPTIONS = ['Active', 'Maintenance', 'Wait Scrap', 'In Storage', 'Lost']

export default function Inventory() {
  const navigate = useNavigate()
  const location = useLocation()
  const { showToast } = useToast()
  const { user } = useAuth()
  const { t } = useI18n()

  const [assets, setAssets] = useState([])
  const [categories, setCategories] = useState([])
  const [departments, setDepartments] = useState([])
  const [pagination, setPagination] = useState({})
  const [loading, setLoading] = useState(true)
  const [viewMode, setViewMode] = useState('active') // 'active' | 'decommissioned'
  const [filters, setFilters] = useState({
    search: '', 
    category_id: location.state?.category_id || '', 
    status: location.state?.status || '', 
    department_id: location.state?.department_id || '', 
    page: 1, 
    limit: 20,
  })

  // ── Bulk Select State ─────────────────────────────────────────────────────
  const [selected, setSelected] = useState(new Set())
  const [showBulkStatus, setShowBulkStatus] = useState(false)
  const [bulkLoading, setBulkLoading] = useState(false)

  // ── Export State ───────────────────────────────────────────────────────────
  const [showExportMenu, setShowExportMenu] = useState(false)
  const [exportLoading, setExportLoading] = useState(false)
  const exportRef = useRef(null)

  useEffect(() => {
    loadAssets()
    setSelected(new Set()) // clear selection on filter change
  }, [filters.page, filters.category_id, filters.status, filters.department_id, viewMode])

  // Re-fetch when navigating back to this page (e.g. after creating/editing an asset)
  useEffect(() => {
    if (location.state) {
      // If there's new state passed via navigation, update the filters to match
      setFilters(prev => ({
        ...prev,
        category_id: location.state.category_id !== undefined ? location.state.category_id : prev.category_id,
        status: location.state.status !== undefined ? location.state.status : prev.status,
        department_id: location.state.department_id !== undefined ? location.state.department_id : prev.department_id,
        page: 1
      }))
    }
    loadAssets()
  }, [location.key, location.state?.refresh])

  useEffect(() => {
    api.getCategories().then(setCategories).catch(console.error)
    if (user?.role !== 'User') {
      api.getDepartments().then(setDepartments).catch(console.error)
    }
  }, [])

  // Close export menu on outside click
  useEffect(() => {
    function handleClick(e) {
      if (exportRef.current && !exportRef.current.contains(e.target)) setShowExportMenu(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  async function loadAssets() {
    setLoading(true)
    try {
      const params = { is_personnel: false }
      Object.entries(filters).forEach(([k, v]) => { if (v) params[k] = v })
      const res = viewMode === 'decommissioned'
        ? await api.getDecommissionedAssets(params)
        : await api.getAssets(params)
      setAssets(res.data || [])
      setPagination(res.pagination || {})
    } catch (err) {
      showToast(t('inventory.errors.loadFailed'), 'error')
    } finally {
      setLoading(false)
    }
  }

  function handleSearch(e) {
    e.preventDefault()
    loadAssets()
  }

  async function handleDelete(id, name, currentStatus) {
    const isWaitScrap = currentStatus === 'Wait Scrap'
    const confirmMsg = isWaitScrap
      ? `⚠️ ${t('inventory.confirmDelete').replace('{name}', name)}\n\n${t('asset.confirmDeleteMsg')}`
      : t('inventory.confirmDelete').replace('{name}', name)
    if (!confirm(confirmMsg)) return
    try {
      const result = await api.deleteAsset(id)
      if (result?.step === 'decommissioned') {
        showToast(`🗑️ ${name} — ${t('asset.deleteSuccess') || 'Decommissioned'}`, 'success')
      } else {
        showToast(t('inventory.deleteSuccess').replace('{name}', name), 'warning')
      }
      loadAssets()
    } catch (err) {
      showToast(err.message, 'error')
    }
  }

  async function handleOffboardPersonnel(asset) {
    if (!confirm(`⚠️ ${t('employee.confirmOffboard')}:\n"${asset.name}"\n\n${t('employee.autoActions')}\n- ${t('employee.revokeLicense')}\n- ${t('employee.lockAccount')}\n- ${t('employee.markInactive')}`)) return;
    try {
      await api.offboardPersonnel(asset.id);
      showToast(`✅ ${asset.name} — ${t('employee.offboarding')}`, 'success');
      loadAssets();
    } catch (err) {
      showToast(t('common.error') + ': ' + err.message, 'error');
    }
  }

  // ── Bulk Selection ─────────────────────────────────────────────────────────
  function toggleSelect(id) {
    setSelected(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  function toggleSelectAll() {
    if (selected.size === assets.length) {
      setSelected(new Set())
    } else {
      setSelected(new Set(assets.map(a => a.id)))
    }
  }

  async function handleBulkAction(action, payload = {}) {
    if (selected.size === 0) return
    setBulkLoading(true)
    try {
      const result = await api.bulkAction(Array.from(selected), action, payload)
      showToast(t('inventory.bulkSuccess').replace('{n}', result.affected), 'success')
      setSelected(new Set())
      setShowBulkStatus(false)
      loadAssets()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setBulkLoading(false)
    }
  }

  async function handleBulkDelete() {
    const msg = isBulkScrap
      ? `⚠️ ${t('inventory.confirmBulkDelete').replace('{n}', selected.size)}\n${t('asset.confirmDeleteMsg')}`
      : t('inventory.confirmBulkDelete').replace('{n}', selected.size)
    if (!confirm(msg)) return
    await handleBulkAction('delete')
  }

  // ── Export ─────────────────────────────────────────────────────────────────
  async function handleExport(format, useSelected = false) {
    setExportLoading(true)
    setShowExportMenu(false)
    try {
      const params = {}
      if (useSelected && selected.size > 0) {
        params.ids = Array.from(selected).join(',')
      } else {
        // Apply current filters
        Object.entries(filters).forEach(([k, v]) => {
          if (v && !['page', 'limit'].includes(k)) params[k] = v
        })
      }
      await api.exportAssets(params, format)
      showToast(t('common.exportSuccess').replace('{format}', format.toUpperCase()), 'success')
    } catch (err) {
      showToast(t('common.exportError') + err.message, 'error')
    } finally {
      setExportLoading(false)
    }
  }

  // Stats
  const totalCount = pagination.total || assets.length
  const activeCount = assets.filter(a => a.current_status === 'Active').length
  const scrapCount  = assets.filter(a => a.current_status === 'Wait Scrap').length
  const maintCount  = assets.filter(a => a.current_status === 'Maintenance').length
  const decommCount = assets.filter(a => a.current_status === 'Decommissioned').length

  const allSelected = assets.length > 0 && selected.size === assets.length
  const someSelected = selected.size > 0 && selected.size < assets.length
  const isBulkScrap = Array.from(selected).every(id => {
    const asset = assets.find(a => a.id === id)
    return !asset || asset.current_status === 'Wait Scrap'
  })

  return (
    <div>
      {/* Page Header */}
      <div className="page-header">
        <div className="page-header-actions">
          <div>
            <h1>{viewMode === 'decommissioned' ? t('inventory.decommissioned') : t('inventory.title')}</h1>
            <p>{viewMode === 'decommissioned' ? t('inventory.decommissionedSubtitle') : t('inventory.subtitle')}</p>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>

            {/* Export Button with Dropdown */}
            <div className="dropdown-wrapper" ref={exportRef}>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setShowExportMenu(v => !v)}
                disabled={exportLoading}
              >
                {exportLoading ? (
                  <><div className="spinner-sm" /> {t('common.exporting')}</>
                ) : (
                  <><span className="material-symbols-outlined icon-sm">download</span> {t('common.export')} <span className="material-symbols-outlined icon-sm">expand_more</span></>
                )}
              </button>
              {showExportMenu && (
                <div className="dropdown-menu dropdown-menu--right">
                  <div className="dropdown-header">{t('common.exportAll')}</div>
                  <button className="dropdown-item" onClick={() => handleExport('csv')}>
                    <span className="material-symbols-outlined icon-sm">table_view</span>
                    {t('common.export')} CSV
                  </button>
                  <button className="dropdown-item" onClick={() => handleExport('xlsx')}>
                    <span className="material-symbols-outlined icon-sm">grid_on</span>
                    {t('common.export')} Excel (.xlsx)
                  </button>
                  {selected.size > 0 && (
                    <>
                      <div className="dropdown-divider" />
                      <div className="dropdown-header">{t('common.exportSelected').replace('{n}', selected.size)}</div>
                      <button className="dropdown-item" onClick={() => handleExport('csv', true)}>
                        <span className="material-symbols-outlined icon-sm">table_view</span>
                        {t('common.exportSelected').replace('{n}', '')} → CSV
                      </button>
                      <button className="dropdown-item" onClick={() => handleExport('xlsx', true)}>
                        <span className="material-symbols-outlined icon-sm">grid_on</span>
                        {t('common.exportSelected').replace('{n}', '')} → Excel
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {user?.role !== 'User' && (
              <button className="btn btn-secondary btn-sm" onClick={() => {
                if (localStorage.getItem('vault_factory_id') === 'all') {
                  showToast(t('inventory.selectFactoryWarning'), 'warning');
                } else {
                  navigate('/import');
                }
              }}>
                <span className="material-symbols-outlined icon-sm">upload_file</span>
                {t('inventory.importAsset')}
              </button>
            )}
            {user?.role !== 'User' && (
              <button className="btn btn-primary btn-sm" onClick={() => {
                if (localStorage.getItem('vault_factory_id') === 'all') {
                  showToast(t('inventory.selectFactoryWarning'), 'warning');
                } else {
                  navigate('/assets/new');
                }
              }}>
                <span className="material-symbols-outlined icon-sm">add</span>
                {t('inventory.addAsset')}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
        <div className="stat-card">
          <div className="stat-label">{t('inventory.stats.total')}</div>
          <div className="stat-value">{totalCount.toLocaleString()}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">{t('inventory.stats.active')}</div>
          <div className="stat-value primary">{activeCount.toLocaleString()}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">{t('inventory.stats.scrap')}</div>
          <div className="stat-value tertiary">{scrapCount}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">{t('inventory.stats.maintenance')}</div>
          <div className="stat-value">{maintCount}</div>
        </div>
      </div>

      {/* View Mode Tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 16 }}>
        <button
          className={`chip ${viewMode === 'active' ? 'active' : ''}`}
          onClick={() => { setViewMode('active'); setFilters(f => ({ ...f, page: 1, status: '' })) }}
          style={{ padding: '8px 16px', fontSize: '0.875rem' }}
        >
          <span className="material-symbols-outlined icon-sm">inventory_2</span>
          {t('inventory.activeTab')}
        </button>
        <button
          className={`chip ${viewMode === 'decommissioned' ? 'active' : ''}`}
          onClick={() => { setViewMode('decommissioned'); setFilters(f => ({ ...f, page: 1, status: '' })) }}
          style={{ padding: '8px 16px', fontSize: '0.875rem' }}
        >
          <span className="material-symbols-outlined icon-sm">delete_sweep</span>
          {t('inventory.decommissionedTab')}
        </button>
      </div>

      {/* Search & Filters */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 24, flexWrap: 'wrap', alignItems: 'center' }}>
        <form onSubmit={handleSearch} className="search-bar" style={{ flex: 1, minWidth: 240 }}>
          <span className="material-symbols-outlined icon">search</span>
          <input
            placeholder={t('inventory.searchPlaceholder')}
            value={filters.search}
            onChange={e => setFilters(f => ({ ...f, search: e.target.value }))}
          />
        </form>

        <select
          className="form-select"
          style={{ width: 'auto', minWidth: 160 }}
          value={filters.category_id}
          onChange={e => setFilters(f => ({ ...f, category_id: e.target.value, page: 1 }))}
        >
          <option value="">{t('inventory.allCategories')}</option>
          {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>

        {user?.role === 'SuperAdmin' && (
          <select
            className="form-select"
            style={{ width: 'auto', minWidth: 160 }}
            value={filters.department_id}
            onChange={e => setFilters(f => ({ ...f, department_id: e.target.value, page: 1 }))}
          >
            <option value="">{t('inventory.allDepartments')}</option>
            {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        )}

        {viewMode === 'active' && (
          <div className="filter-bar" style={{ marginBottom: 0 }}>
            {['', 'Active', 'Maintenance', 'Wait Scrap', 'In Storage'].map(s => (
              <button
                key={s}
                className={`chip ${filters.status === s ? 'active' : ''}`}
                onClick={() => setFilters(f => ({ ...f, status: s, page: 1 }))}
              >
                {s || t('inventory.allStatus')}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Data Table */}
      <div className="data-table-wrapper">
        {loading ? (
          <div className="loading-center"><div className="spinner" /></div>
        ) : assets.length === 0 ? (
          <div className="empty-state">
            <span className="material-symbols-outlined" style={{ fontSize: 48, opacity: 0.3 }}>inventory_2</span>
            <p style={{ marginTop: 12 }}>{t('inventory.noAssets')}</p>
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 40 }}>
                  <input
                    type="checkbox"
                    className="table-checkbox"
                    checked={allSelected}
                    ref={el => { if (el) el.indeterminate = someSelected }}
                    onChange={toggleSelectAll}
                    title={allSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                  />
                </th>
                <th>{t('inventory.fields.tag')}</th>
                <th>{t('inventory.fields.name')}</th>
                <th>{t('inventory.fields.category')}</th>
                <th>{t('inventory.fields.user')}</th>
                <th>{t('inventory.fields.dept')}</th>
                <th>{t('inventory.fields.status')}</th>
                <th>{t('inventory.fields.specs')}</th>
                <th style={{ width: 80 }}>{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {assets.map(asset => (
                <tr
                  key={asset.id}
                  className={selected.has(asset.id) ? 'row-selected' : ''}
                  onClick={() => navigate(`/assets/${asset.id}`)}
                  style={{ cursor: 'pointer' }}
                >
                  <td onClick={e => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      className="table-checkbox"
                      checked={selected.has(asset.id)}
                      onChange={() => toggleSelect(asset.id)}
                    />
                  </td>
                  <td><span className="mono">{asset.is_personnel ? 'EMP' : (asset.asset_tag || '—')}</span></td>
                  <td>
                    {asset.is_personnel ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'linear-gradient(135deg,var(--primary),var(--primary-container))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', fontWeight: 700, color: 'var(--on-primary)' }}>
                          {asset.name?.charAt(0) || 'E'}
                        </div>
                        <span style={{ fontWeight: 500 }}>{asset.name}</span>
                      </div>
                    ) : (
                      <span style={{ fontWeight: 500 }}>{asset.name}</span>
                    )}
                  </td>
                  <td>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--on-surface-variant)', fontSize: '0.8125rem' }}>
                      <span className="material-symbols-outlined icon-sm">{asset.category_icon || 'inventory_2'}</span>
                      {asset.category_name}
                    </span>
                  </td>
                  <td style={{ color: (asset.is_personnel ? asset.employee_email : asset.assigned_user_name) ? 'var(--on-surface)' : 'var(--outline)' }}>
                    {asset.is_personnel ? (
                      <span className="mono" style={{ fontSize: '0.8125rem' }}>{asset.employee_email || '—'}</span>
                    ) : asset.assigned_user_name ? (
                      asset.assigned_user_name
                    ) : (
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <span className="material-symbols-outlined icon-xs" style={{ color: 'var(--success)' }}>circle</span>
                        {t('inventory.unassigned')}
                      </span>
                    )}
                  </td>
                  <td style={{ color: 'var(--on-surface-variant)', fontSize: '0.8125rem' }}>
                    {asset.department_name || '—'}
                  </td>
                  <td>
                    <span className={`badge ${asset.current_status === 'Terminated' ? 'badge-scrap' : (STATUS_BADGES[asset.current_status] || 'badge-storage')}`}>
                      {asset.current_status}
                    </span>
                  </td>
                  <td>
                    {asset.is_personnel ? (
                      <span style={{ fontSize: '0.8125rem', color: 'var(--on-surface-variant)' }}>
                        {asset.employee_position || '—'}
                      </span>
                    ) : asset.details ? (
                      <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)' }}>
                        {[asset.details.cpu, asset.details.ram, asset.details.model].filter(Boolean).join(' · ')}
                      </span>
                    ) : null}
                  </td>
                  <td onClick={e => e.stopPropagation()}>
                    <div style={{ display: 'flex', gap: 2 }}>
                      <button
                        className="btn btn-ghost btn-sm"
                        title="Xem chi tiết"
                        onClick={() => navigate(`/assets/${asset.id}`)}
                      >
                        <span className="material-symbols-outlined icon-sm">open_in_new</span>
                      </button>
                      {['SuperAdmin', 'Admin', 'SuperUser'].includes(user?.role) && (
                        <>
                          <button
                            className="btn btn-ghost btn-sm"
                            title="Chỉnh sửa"
                            onClick={() => navigate(`/assets/${asset.id}/edit`)}
                          >
                            <span className="material-symbols-outlined icon-sm">edit</span>
                          </button>
                          {asset.is_personnel && asset.current_status !== 'Terminated' ? (
                            <button
                              className="btn btn-ghost btn-sm"
                              title="Offboard (Thu hồi tài sản, License & Vô hiệu hóa login)"
                              onClick={(e) => { e.stopPropagation(); handleOffboardPersonnel(asset); }}
                              style={{ color: 'var(--tertiary)' }}
                            >
                              <span className="material-symbols-outlined icon-sm">person_off</span>
                            </button>
                          ) : !asset.is_personnel && (
                            <button
                              className="btn btn-ghost btn-sm"
                              title="Chuyển vào Scrap / Thanh lý"
                              onClick={(e) => { e.stopPropagation(); handleDelete(asset.id, asset.name, asset.current_status); }}
                              style={{ color: 'var(--error)' }}
                            >
                              <span className="material-symbols-outlined icon-sm">delete</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            padding: '12px 24px', background: 'var(--surface-container-low)',
            borderTop: '1px solid var(--surface-container-highest)',
          }}>
            <span style={{ fontSize: '0.8125rem', color: 'var(--on-surface-variant)' }}>
              {t('inventory.paginationInfo')
                .replace('{start}', ((filters.page - 1) * filters.limit) + 1)
                .replace('{end}', Math.min(filters.page * filters.limit, pagination.total))
                .replace('{total}', pagination.total)}
            </span>
            <div style={{ display: 'flex', gap: 4 }}>
              <button className="btn btn-ghost btn-sm" disabled={filters.page <= 1}
                onClick={() => setFilters(f => ({ ...f, page: f.page - 1 }))}>
                <span className="material-symbols-outlined icon-sm">chevron_left</span>
              </button>
              <span style={{ padding: '4px 12px', fontSize: '0.8125rem', color: 'var(--on-surface-variant)' }}>
                {filters.page} / {pagination.totalPages}
              </span>
              <button className="btn btn-ghost btn-sm" disabled={filters.page >= pagination.totalPages}
                onClick={() => setFilters(f => ({ ...f, page: f.page + 1 }))}>
                <span className="material-symbols-outlined icon-sm">chevron_right</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Bulk Action Bar ────────────────────────────────────────────────── */}
      {selected.size > 0 && (
        <div className="bulk-action-bar">
          <div className="bulk-count">
            <span className="material-symbols-outlined icon-sm">checklist</span>
            <strong>{selected.size}</strong> {t('inventory.selectedAssets')}
            <button className="bulk-clear" onClick={() => setSelected(new Set())} title={t('inventory.clearSelection')}>
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>close</span>
            </button>
          </div>

          <div className="bulk-actions">
            {/* Change Status Dropdown - Hidden in Decommissioned mode */}
            {viewMode !== 'decommissioned' && (
              <div style={{ position: 'relative' }}>
                <button
                  className="btn btn-sm bulk-btn"
                  onClick={() => setShowBulkStatus(v => !v)}
                  disabled={bulkLoading}
                >
                  <span className="material-symbols-outlined icon-sm">tune</span>
                  {t('inventory.bulkStatus')}
                  <span className="material-symbols-outlined icon-sm">expand_more</span>
                </button>
              {showBulkStatus && (
                <div className="dropdown-menu" style={{ bottom: '100%', top: 'auto', marginBottom: 8 }}>
                  {STATUS_OPTIONS.map(s => (
                    <button
                      key={s}
                      className="dropdown-item"
                      onClick={() => handleBulkAction('status_update', { status: s })}
                    >
                      <span className={`badge ${STATUS_BADGES[s] || 'badge-storage'}`} style={{ marginRight: 8 }}>{s}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            )}

            <button
              className="btn btn-sm bulk-btn"
              onClick={() => handleExport('csv', true)}
              disabled={bulkLoading || exportLoading}
            >
              <span className="material-symbols-outlined icon-sm">download</span>
              Export CSV
            </button>

            <button
              className="btn btn-sm bulk-btn"
              onClick={() => handleExport('xlsx', true)}
              disabled={bulkLoading || exportLoading}
            >
              <span className="material-symbols-outlined icon-sm">grid_on</span>
              Export Excel
            </button>

            {user?.role === 'SuperAdmin' && (
              <button
                className="btn btn-sm bulk-btn bulk-btn--danger"
                onClick={handleBulkDelete}
                disabled={bulkLoading}
              >
                {bulkLoading ? <div className="spinner-sm" /> : <span className="material-symbols-outlined icon-sm">
                  {isBulkScrap ? 'delete_forever' : 'delete_sweep'}
                </span>}
                {isBulkScrap ? t('common.delete') : t('inventory.moveToScrap')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
