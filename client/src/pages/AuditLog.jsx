import { useState, useEffect } from 'react'
import { useToast } from '../context/ToastContext'
import { useI18n } from '../i18n'
import api from '../api'

const ACTION_ICONS = {
  CREATE:             { icon: 'add_circle',       color: '#4caf50' },
  UPDATE:             { icon: 'edit',              color: '#2196f3' },
  SOFT_DELETE:        { icon: 'delete',            color: '#f44336' },
  CHECKOUT:           { icon: 'assignment_ind',    color: '#4caf50' },
  CHECKIN:            { icon: 'assignment_return', color: '#ff9800' },
  BULK_STATUS_UPDATE: { icon: 'tune',              color: '#2196f3' },
  BULK_ASSIGN:        { icon: 'group_work',        color: '#2196f3' },
  BULK_DELETE:        { icon: 'delete_sweep',      color: '#f44336' },
  LOGIN:              { icon: 'login',             color: '#9c27b0' },
  PASSWORD_CHANGE:    { icon: 'key',               color: '#ff9800' },
}

const ENTITY_ICONS = {
  asset: 'laptop_mac',
  user:  'person',
  request: 'confirmation_number',
  category: 'category',
  department: 'domain',
  location: 'location_on',
}

function DiffViewer({ oldValues, newValues }) {
  if (!oldValues && !newValues) return null
  const old = typeof oldValues === 'string' ? JSON.parse(oldValues || '{}') : (oldValues || {})
  const nw  = typeof newValues === 'string' ? JSON.parse(newValues || '{}') : (newValues || {})

  const keys = [...new Set([...Object.keys(old), ...Object.keys(nw)])]
    .filter(k => !['created_at', 'updated_at', 'deleted_at', 'details'].includes(k))

  const changed = keys.filter(k => String(old[k] ?? '') !== String(nw[k] ?? ''))
  if (changed.length === 0 && Object.keys(nw).length === 0) return null

  return (
    <div className="diff-viewer">
      {changed.length > 0 ? changed.slice(0, 8).map(k => (
        <div key={k} className="diff-row">
          <span className="diff-field">{k.replace(/_/g, ' ')}</span>
          {old[k] !== undefined && <span className="diff-old">{String(old[k] ?? '—')}</span>}
          {old[k] !== undefined && <span className="material-symbols-outlined diff-arrow">arrow_forward</span>}
          <span className="diff-new">{String(nw[k] ?? '—')}</span>
        </div>
      )) : Object.entries(nw).slice(0, 6).map(([k, v]) => (
        <div key={k} className="diff-row">
          <span className="diff-field">{k.replace(/_/g, ' ')}</span>
          <span className="diff-new">{String(v ?? '—')}</span>
        </div>
      ))}
    </div>
  )
}

export default function AuditLog() {
  const { showToast } = useToast()
  const { t } = useI18n()
  const [logs, setLogs] = useState([])
  const [pagination, setPagination] = useState({})
  const [meta, setMeta] = useState({ actions: [], entityTypes: [] })
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [exportLoading, setExportLoading] = useState(false)
  const [expanded, setExpanded] = useState(new Set())

  const [filters, setFilters] = useState({
    entity_type: '', action: '', user_id: '', date_from: '', date_to: '', search: '', page: 1, limit: 25,
  })

  useEffect(() => { loadLogs() }, [filters.page, filters.entity_type, filters.action, filters.user_id, filters.date_from, filters.date_to])
  useEffect(() => { api.getUserList({ limit: 200 }).then(r => setUsers(r.data || [])).catch(() => {}) }, [])

  async function loadLogs() {
    setLoading(true)
    try {
      const params = {}
      Object.entries(filters).forEach(([k, v]) => { if (v) params[k] = v })
      const res = await api.getAuditLog(params)
      setLogs(res.data || [])
      setPagination(res.pagination || {})
      setMeta(res.meta || { actions: [], entityTypes: [] })
    } catch (err) {
      showToast(t.errors.loadFailed, 'error')
    } finally {
      setLoading(false)
    }
  }

  function handleSearch(e) {
    e.preventDefault()
    loadLogs()
  }

  function toggleExpand(id) {
    setExpanded(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  async function handleExport() {
    setExportLoading(true)
    try {
      const params = {}
      Object.entries(filters).forEach(([k, v]) => { if (v && !['page', 'limit', 'search'].includes(k)) params[k] = v })
      await api.exportAuditLog(params)
      showToast(t.audit.export + ' OK', 'success')
    } catch (err) {
      showToast(t.errors.exportFailed || t.errors.saveFailed, 'error')
    } finally {
      setExportLoading(false)
    }
  }

  function resetFilters() {
    setFilters({ entity_type: '', action: '', user_id: '', date_from: '', date_to: '', search: '', page: 1, limit: 25 })
  }

  const hasActiveFilters = filters.entity_type || filters.action || filters.user_id || filters.date_from || filters.date_to

  return (
    <div>
      {/* Header */}
      <div className="page-header">
        <div className="page-header-actions">
        <div>
            <h1>{t.audit.title}</h1>
            <p>{t.audit.subtitle}</p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {hasActiveFilters && (
              <button className="btn btn-ghost btn-sm" onClick={resetFilters}>
                <span className="material-symbols-outlined icon-sm">filter_list_off</span>
                {t.audit.clearFilter}
              </button>
            )}
            <button className="btn btn-secondary btn-sm" onClick={handleExport} disabled={exportLoading}>
              {exportLoading ? <><div className="spinner-sm" /> {t.audit.exporting}</> : (
                <><span className="material-symbols-outlined icon-sm">download</span> {t.audit.export}</>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="audit-filters">
        <form onSubmit={handleSearch} className="search-bar" style={{ flex: 1, minWidth: 200 }}>
          <span className="material-symbols-outlined icon">search</span>
          <input
            placeholder={t.common.search + '...'}
            value={filters.search}
            onChange={e => setFilters(f => ({ ...f, search: e.target.value }))}
          />
        </form>

        <select className="form-select" style={{ minWidth: 150 }}
          value={filters.entity_type}
          onChange={e => setFilters(f => ({ ...f, entity_type: e.target.value, page: 1 }))}>
          <option value="">{t.audit.filterEntity}</option>
          {meta.entityTypes.map(t => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>

        <select className="form-select" style={{ minWidth: 160 }}
          value={filters.action}
          onChange={e => setFilters(f => ({ ...f, action: e.target.value, page: 1 }))}>
          <option value="">{t.audit.filterAction}</option>
          {meta.actions.map(a => (
            <option key={a} value={a}>{t.audit.actions?.[a] || ACTION_ICONS[a]?.label || a}</option>
          ))}
        </select>

        <select className="form-select" style={{ minWidth: 160 }}
          value={filters.user_id}
          onChange={e => setFilters(f => ({ ...f, user_id: e.target.value, page: 1 }))}>
          <option value="">{t.audit.filterUser}</option>
          {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <span style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)', whiteSpace: 'nowrap' }}>{t.audit.dateFrom}</span>
          <input type="date" className="form-input" style={{ width: 140 }}
            value={filters.date_from}
            onChange={e => setFilters(f => ({ ...f, date_from: e.target.value, page: 1 }))} />
          <span style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)' }}>{t.audit.dateTo}</span>
          <input type="date" className="form-input" style={{ width: 140 }}
            value={filters.date_to}
            onChange={e => setFilters(f => ({ ...f, date_to: e.target.value, page: 1 }))} />
        </div>
      </div>

      {/* Results count */}
      {!loading && (
        <div style={{ marginBottom: 12, fontSize: '0.8125rem', color: 'var(--on-surface-variant)' }}>
          {pagination.total?.toLocaleString() || logs.length} {t.audit.events}
          {hasActiveFilters && <span> ({t.audit.filtered})</span>}
        </div>
      )}

      {/* Log Entries */}
      <div className="audit-log-container">
        {loading ? (
          <div className="loading-center"><div className="spinner" /></div>
        ) : logs.length === 0 ? (
          <div className="empty-state" style={{ padding: '64px 0' }}>
            <span className="material-symbols-outlined" style={{ fontSize: 48, opacity: 0.3 }}>manage_search</span>
            <p style={{ marginTop: 12 }}>{t.audit.noEvents}</p>
          </div>
        ) : (
          <div className="audit-timeline">
            {logs.map((log) => {
              const meta = { ...(ACTION_ICONS[log.action] || { icon: 'info', color: 'var(--outline)' }), label: t.audit.actions?.[log.action] || log.action }
              const entityIcon = ENTITY_ICONS[log.entity_type] || 'data_object'
              const isExpanded = expanded.has(log.id)

              return (
                <div key={log.id} className={`audit-entry ${isExpanded ? 'expanded' : ''}`}>
                  {/* Action Icon */}
                  <div className="audit-icon" style={{ background: meta.color + '22', border: `2px solid ${meta.color}` }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 16, color: meta.color }}>{meta.icon}</span>
                  </div>

                  {/* Content */}
                  <div className="audit-content">
                    <div className="audit-main">
                      <div className="audit-primary">
                        {/* Action Badge */}
                        <span className="audit-action-badge" style={{ background: meta.color + '18', color: meta.color, border: `1px solid ${meta.color}44` }}>
                          {meta.label}
                        </span>

                        {/* Entity */}
                        <span className="audit-entity">
                          <span className="material-symbols-outlined icon-xs">{entityIcon}</span>
                          {log.entity_type}
                        </span>

                        {/* User */}
                        <span className="audit-user">
                          <div className="audit-avatar">{log.user_name?.charAt(0) || '?'}</div>
                          {log.user_name || 'System'}
                        </span>
                      </div>

                      <div className="audit-secondary">
                        {/* Timestamp */}
                        <span className="audit-time" title={new Date(log.created_at).toLocaleString('vi-VN')}>
                          <span className="material-symbols-outlined icon-xs">schedule</span>
                          {new Date(log.created_at).toLocaleString('vi-VN', {
                            day: '2-digit', month: '2-digit', year: 'numeric',
                            hour: '2-digit', minute: '2-digit',
                          })}
                        </span>

                        {/* Entity ID */}
                        <span className="audit-entity-id mono" title={log.entity_id}>
                          #{String(log.entity_id).slice(0, 8)}
                        </span>

                        {/* Expand toggle */}
                        <button
                          className="btn btn-ghost btn-sm audit-expand-btn"
                          onClick={() => toggleExpand(log.id)}
                        >
                          <span className="material-symbols-outlined icon-sm">
                            {isExpanded ? 'expand_less' : 'expand_more'}
                          </span>
                          {isExpanded ? t.audit.collapse : t.audit.details}
                        </button>
                      </div>
                    </div>

                    {/* Expandable diff */}
                    {isExpanded && (
                      <div className="audit-diff">
                        <DiffViewer oldValues={log.old_values} newValues={log.new_values} />
                        <div style={{ marginTop: 8, fontSize: '0.75rem', color: 'var(--on-surface-variant)' }}>
                          Entity ID: <span className="mono">{log.entity_id}</span>
                          {log.ip_address && <> · IP: <span className="mono">{log.ip_address}</span></>}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 }}>
          <span style={{ fontSize: '0.8125rem', color: 'var(--on-surface-variant)' }}>
            {t.audit.page} {filters.page} / {pagination.totalPages} · {pagination.total?.toLocaleString()} {t.audit.events}
          </span>
          <div style={{ display: 'flex', gap: 4 }}>
            <button className="btn btn-ghost btn-sm" disabled={filters.page <= 1}
              onClick={() => setFilters(f => ({ ...f, page: f.page - 1 }))}>
              <span className="material-symbols-outlined icon-sm">chevron_left</span>
            </button>
            <button className="btn btn-ghost btn-sm" disabled={filters.page >= pagination.totalPages}
              onClick={() => setFilters(f => ({ ...f, page: f.page + 1 }))}>
              <span className="material-symbols-outlined icon-sm">chevron_right</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
