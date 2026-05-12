import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useI18n } from '../i18n'
import api from '../api'

// Transaction Modal
function TransactionModal({ item, type, onClose, onComplete }) {
  const { showToast } = useToast()
  const { t } = useI18n()
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({
    quantity: '',
    reason: '',
    reference_no: '',
    location_id: item.location_id || '', // Default to current location
  })

  // Mock locations for now, ideally fetch from API
  const [locations, setLocations] = useState([])

  useEffect(() => {
    api.getLocations().then(setLocations).catch(() => {})
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    try {
      if (type === 'IN') {
        await api.receiveStock({
          item_id: item.id,
          quantity: parseFloat(form.quantity),
          to_location_id: form.location_id,
          reference_no: form.reference_no,
          reason: form.reason
        })
      } else if (type === 'OUT') {
        await api.issueStock({
          item_id: item.id,
          quantity: parseFloat(form.quantity),
          from_location_id: form.location_id,
          reference_no: form.reference_no,
          reason: form.reason
        })
      } else if (type === 'ADJUST') {
        await api.adjustStock({
          item_id: item.id,
          new_quantity: parseFloat(form.quantity),
          reason: form.reason
        })
      }
      showToast(t.common?.saveSuccess || 'Transaction successful', 'success')
      onComplete()
    } catch (err) {
      showToast(err.response?.data?.error || t.errors?.saveFailed || 'Transaction failed', 'error')
    } finally {
      setLoading(false)
    }
  }

  const titles = {
    IN: t.warehouse?.receive || 'Receive Stock',
    OUT: t.warehouse?.issue || 'Issue Stock',
    ADJUST: t.warehouse?.adjust || 'Adjust Stock'
  }

  const iconColors = {
    IN: '#4edea3',
    OUT: '#f87171',
    ADJUST: '#fbbf24'
  }

  return (
    <div className="modal-overlay">
      <div className="modal-content" style={{ maxWidth: 500 }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="material-symbols-outlined" style={{ color: iconColors[type] }}>
              {type === 'IN' ? 'call_received' : type === 'OUT' ? 'call_made' : 'tune'}
            </span>
            <h3>{titles[type]}</h3>
          </div>
          <button className="btn btn-ghost" onClick={onClose} style={{ padding: 4 }}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        
        <form onSubmit={handleSubmit} className="modal-body" style={{ padding: '20px 24px' }}>
          <div style={{ marginBottom: 20, padding: 12, background: 'var(--surface-container-highest)', borderRadius: 8 }}>
            <div style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--on-surface)' }}>{item.name}</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)', marginTop: 4 }}>
              {t('warehouse.tag')}: {item.asset_tag} · {t('warehouse.curStock')}: {item.quantity_on_hand} {item.unit}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">{type === 'ADJUST' ? t('warehouse.qtyNew') : t('warehouse.qty')}</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input type="number" step="0.01" min={type === 'OUT' ? "0.01" : "0"} max={type === 'OUT' ? item.quantity_on_hand : undefined}
                className="form-input" required
                value={form.quantity} onChange={e => setForm({...form, quantity: e.target.value})} />
              <span style={{ color: 'var(--on-surface-variant)', fontSize: '0.875rem' }}>{item.unit}</span>
            </div>
          </div>

          {type !== 'ADJUST' && (
            <div className="form-group">
              <label className="form-label">{t('warehouse.refFull')}</label>
              <input type="text" className="form-input"
                value={form.reference_no} onChange={e => setForm({...form, reference_no: e.target.value})} />
            </div>
          )}

          <div className="form-group">
            <label className="form-label">{t('warehouse.reason')}</label>
            <textarea className="form-input" rows="3" required={type === 'ADJUST'}
              value={form.reason} onChange={e => setForm({...form, reason: e.target.value})}></textarea>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 24 }}>
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={loading}>
              {t.common?.cancel || 'Cancel'}
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? <div className="spinner-sm" /> : t.common?.confirm || 'Confirm'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}


export default function Stock() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const { t } = useI18n()
  const navigate = useNavigate()
  
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 })
  const [filters, setFilters] = useState({ search: '', item_type: '', low_stock_only: false })
  
  const [transactionModal, setTransactionModal] = useState({ open: false, type: null, item: null })

  useEffect(() => { loadItems() }, [filters.page, filters.item_type, filters.low_stock_only])

  async function loadItems() {
    setLoading(true)
    try {
      const res = await api.getStock({
        page: pagination.page,
        limit: 20,
        search: filters.search,
        item_type: filters.item_type,
        low_stock_only: filters.low_stock_only
      })
      setItems(res.data)
      setPagination(res.pagination)
    } catch (err) {
      showToast(t.errors?.loadFailed || 'Failed to load stock', 'error')
    } finally {
      setLoading(false)
    }
  }

  function handleSearch(e) {
    e.preventDefault()
    setPagination({ ...pagination, page: 1 })
    loadItems()
  }

  function openTransaction(item, type) {
    setTransactionModal({ open: true, type, item })
  }

  return (
    <div>
      <div className="page-header">
        <div className="page-header-actions">
          <div>
            <h1>{t.warehouse?.title || 'Warehouse'}</h1>
            <p>{t.warehouse?.subtitle || 'Consumables & Materials Management'}</p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {user?.role !== 'User' && (
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-secondary btn-sm" onClick={() => navigate('/import')}>
                  <span className="material-symbols-outlined icon-sm">publish</span>
                  {t.common?.import || 'Import'}
                </button>
                <button className="btn btn-primary btn-sm" onClick={() => navigate('/assets/new?type=consumable')}>
                  <span className="material-symbols-outlined icon-sm">add</span>
                  {t.common?.create || 'New Item'}
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="filter-bar">
          <form onSubmit={handleSearch} className="search-bar" style={{ flex: 1, minWidth: 200 }}>
            <span className="material-symbols-outlined icon">search</span>
            <input
              placeholder={(t.common?.search || 'Search') + '...'}
              value={filters.search}
              onChange={e => setFilters({ ...filters, search: e.target.value })}
            />
          </form>

          <select className="form-select" style={{ minWidth: 150 }}
            value={filters.item_type}
            onChange={e => { setFilters({ ...filters, item_type: e.target.value }); setPagination({ ...pagination, page: 1 }) }}>
            <option value="">{t('warehouse.allTypes')}</option>
            <option value="consumable">{t('warehouse.consumables')}</option>
            <option value="spare_part">{t('warehouse.spareParts')}</option>
            <option value="raw_material">{t('warehouse.rawMaterials')}</option>
            <option value="tool">{t('warehouse.tools')}</option>
          </select>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.875rem', color: 'var(--on-surface)' }}>
            <input type="checkbox" checked={filters.low_stock_only}
              onChange={e => { setFilters({ ...filters, low_stock_only: e.target.checked }); setPagination({ ...pagination, page: 1 }) }}
            />
            {t.warehouse?.lowStock || 'Low Stock Alerts'}
          </label>
        </div>
      </div>

      <div className="table-container">
        {loading ? (
          <div className="loading-center"><div className="spinner" /></div>
        ) : items.length === 0 ? (
          <div className="empty-state">
            <span className="material-symbols-outlined" style={{ fontSize: 48, opacity: 0.3 }}>inventory_2</span>
            <p style={{ marginTop: 12 }}>{t.common?.noData || 'No items found'}</p>
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>{t('warehouse.itemDetails')}</th>
                <th>{t('warehouse.category')}</th>
                <th>{t('warehouse.location')}</th>
                <th style={{ textAlign: 'right' }}>{t('warehouse.onHand')}</th>
                <th style={{ textAlign: 'center' }}>{t('warehouse.status')}</th>
                <th style={{ textAlign: 'right' }}>{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {items.map(item => {
                const isLow = parseFloat(item.quantity_on_hand) <= parseFloat(item.reorder_point || item.min_stock || 0)
                return (
                  <tr key={item.id}>
                    <td>
                      <div style={{ fontWeight: 500, color: 'var(--on-surface)' }}>{item.name}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)', marginTop: 4 }}>
                        {item.asset_tag} · {item.item_type.replace('_', ' ').toUpperCase()}
                      </div>
                    </td>
                    <td>{item.category_name || '—'}</td>
                    <td>{item.location_name || '—'}</td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ 
                        fontSize: '1rem', fontWeight: 700, 
                        color: isLow ? '#f87171' : 'var(--on-surface)' 
                      }}>
                        {item.quantity_on_hand} <span style={{ fontSize: '0.75rem', fontWeight: 500 }}>{item.unit}</span>
                      </div>
                      {(item.reorder_point || item.min_stock) && (
                        <div style={{ fontSize: '0.6875rem', color: 'var(--on-surface-variant)', marginTop: 2 }}>
                          {t('warehouse.minStock')}: {item.reorder_point || item.min_stock}
                        </div>
                      )}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      {isLow ? (
                        <span className="status-badge" style={{ background: 'rgba(248,113,113,0.15)', color: '#f87171' }}>{t('warehouse.lowStock')}</span>
                      ) : (
                        <span className="status-badge" style={{ background: 'rgba(78,222,163,0.15)', color: '#4edea3' }}>{t('warehouse.healthy')}</span>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                        {user?.role !== 'User' && (
                          <>
                            <button className="btn btn-ghost btn-sm" onClick={() => openTransaction(item, 'IN')} title={t.warehouse?.receive || "Receive"}>
                              <span className="material-symbols-outlined icon-sm" style={{ color: '#4edea3' }}>call_received</span>
                            </button>
                            <button className="btn btn-ghost btn-sm" onClick={() => openTransaction(item, 'OUT')} title={t.warehouse?.issue || "Issue"} disabled={item.quantity_on_hand <= 0}>
                              <span className="material-symbols-outlined icon-sm" style={{ color: '#f87171' }}>call_made</span>
                            </button>
                            {user?.role === 'SuperAdmin' && (
                              <button className="btn btn-ghost btn-sm" onClick={() => openTransaction(item, 'ADJUST')} title={t.warehouse?.adjust || "Adjust"}>
                                <span className="material-symbols-outlined icon-sm" style={{ color: '#fbbf24' }}>tune</span>
                              </button>
                            )}
                          </>
                        )}
                        <button className="btn btn-ghost btn-sm" onClick={() => navigate(`/assets/${item.id}`)} title={t.common?.view || "View"}>
                          <span className="material-symbols-outlined icon-sm">visibility</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        
        {!loading && items.length > 0 && pagination.totalPages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 }}>
            <span style={{ fontSize: '0.8125rem', color: 'var(--on-surface-variant)' }}>
              {t('common.page')} {pagination.page} {t('common.of')} {pagination.totalPages} · {pagination.total} {t('common.items') || 'items'}
            </span>
            <div style={{ display: 'flex', gap: 4 }}>
              <button className="btn btn-ghost btn-sm" disabled={pagination.page <= 1}
                onClick={() => setPagination(p => ({ ...p, page: p.page - 1 }))}>{t('common.prev') || 'Prev'}</button>
              <button className="btn btn-ghost btn-sm" disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPagination(p => ({ ...p, page: p.page + 1 }))}>{t('common.next') || 'Next'}</button>
            </div>
          </div>
        )}
      </div>

      {transactionModal.open && (
        <TransactionModal 
          type={transactionModal.type} 
          item={transactionModal.item} 
          onClose={() => setTransactionModal({ open: false, type: null, item: null })}
          onComplete={() => {
            setTransactionModal({ open: false, type: null, item: null })
            loadItems() // Refresh
          }}
        />
      )}
    </div>
  )
}
