import { useEffect, useMemo, useState } from 'react'
import { useToast } from '../context/ToastContext'
import { useAuth } from '../context/AuthContext'
import { useI18n } from '../i18n'
import { EmptyState, ErrorState, LoadingState } from '../components/UiState'
import { DomainBadge, itemTypeToDomain } from '../components/DomainBadge'
import api from '../api'

const ITEM_TYPES = [
  ['asset', 'Asset'],
  ['consumable', 'Consumable'],
  ['spare_part', 'Spare Part'],
  ['software', 'Software'],
  ['service', 'Service'],
  ['material', 'Material'],
  ['raw_material', 'Raw Material'],
  ['tool', 'Tool'],
]

const UNITS = ['PCS', 'BOX', 'KG', 'G', 'METER', 'CM', 'ROLL', 'LITER', 'ML', 'PAIR', 'SET', 'HOUR']

function emptyForm() {
  return {
    item_code: '',
    name: '',
    description: '',
    item_type: 'asset',
    unit: 'PCS',
    category_id: '',
    reorder_point: '',
    status: 'active',
    barcode: '',
    qr_code: '',
  }
}

function ItemModal({ item, categories, onClose, onSaved }) {
  const { showToast } = useToast()
  const { t } = useI18n()
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState(() => item ? {
    item_code: item.item_code || '',
    name: item.name || '',
    description: item.description || '',
    item_type: item.item_type || 'asset',
    unit: item.unit || 'PCS',
    category_id: item.category_id || '',
    reorder_point: item.reorder_point || '',
    status: item.status || 'active',
    barcode: item.barcode || '',
    qr_code: item.qr_code || '',
  } : emptyForm())

  function setField(field, value) {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    try {
      const payload = {
        ...form,
        category_id: form.category_id || null,
        reorder_point: form.reorder_point === '' ? null : Number(form.reorder_point),
      }
      const saved = item ? await api.updateItem(item.id, payload) : await api.createItem(payload)
      showToast(item ? t('items.updated') : t('items.created'), 'success')
      onSaved(saved)
    } catch (err) {
      showToast(err.message || t('items.saveError'), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-overlay">
      <div className="modal-content" style={{ maxWidth: 720 }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="material-symbols-outlined">category</span>
            <h3>{item ? t('items.editItem') : t('items.newItem')}</h3>
          </div>
          <button className="btn btn-ghost" type="button" onClick={onClose} style={{ padding: 4 }}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body" style={{ padding: '20px 24px' }}>
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">{t('items.itemCode')}</label>
              <input className="form-input" value={form.item_code} onChange={e => setField('item_code', e.target.value)} required />
            </div>
            <div className="form-group">
              <label className="form-label">{t('items.name')}</label>
              <input className="form-input" value={form.name} onChange={e => setField('name', e.target.value)} required />
            </div>
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">{t('items.type')}</label>
              <select className="form-select" value={form.item_type} onChange={e => setField('item_type', e.target.value)}>
                {ITEM_TYPES.map(([value, label]) => <option key={value} value={value}>{t(`items.types.${value}`) || label}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">{t('items.status')}</label>
              <select className="form-select" value={form.status} onChange={e => setField('status', e.target.value)}>
                {['active', 'inactive', 'draft', 'archived'].map(status => <option key={status} value={status}>{t(`items.statuses.${status}`) || status}</option>)}
              </select>
            </div>
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">{t('items.category')}</label>
              <select className="form-select" value={form.category_id} onChange={e => setField('category_id', e.target.value)}>
                <option value="">{t('items.noCategory')}</option>
                {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">{t('items.unit')}</label>
              <select className="form-select" value={form.unit} onChange={e => setField('unit', e.target.value)}>
                {UNITS.map(unit => <option key={unit} value={unit}>{unit}</option>)}
              </select>
            </div>
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">{t('items.reorderPoint')}</label>
              <input className="form-input" type="number" min="0" step="0.001" value={form.reorder_point} onChange={e => setField('reorder_point', e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">{t('items.barcode')}</label>
              <input className="form-input" value={form.barcode} onChange={e => setField('barcode', e.target.value)} />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">{t('items.description')}</label>
            <textarea className="form-textarea" rows="3" value={form.description} onChange={e => setField('description', e.target.value)} />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 20 }}>
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>{t('common.cancel')}</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <div className="spinner-sm" /> : <span className="material-symbols-outlined icon-sm">save</span>}
              {t('common.save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function Items() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const { t } = useI18n()
  const [items, setItems] = useState([])
  const [categories, setCategories] = useState([])
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [modalItem, setModalItem] = useState(null)
  const [showModal, setShowModal] = useState(false)
  const [filters, setFilters] = useState({ search: '', item_type: '', status: 'active', category_id: '', page: 1, limit: 25 })

  const canWrite = ['SuperAdmin', 'Admin', 'SuperUser'].includes(user?.role)

  useEffect(() => {
    api.getCategories().then(setCategories).catch(() => {})
  }, [])

  useEffect(() => {
    loadItems()
  }, [filters.page, filters.item_type, filters.status, filters.category_id])

  async function loadItems() {
    setLoading(true)
    setLoadError('')
    try {
      const params = {}
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== '' && value !== null && value !== undefined) params[key] = value
      })
      const res = await api.getItems(params)
      setItems(res.data || [])
      setPagination(res.pagination || { page: 1, totalPages: 1, total: 0 })
    } catch (err) {
      const message = err.message || t('items.loadError')
      setLoadError(message)
      showToast(message, 'error')
    } finally {
      setLoading(false)
    }
  }

  function handleSearch(e) {
    e.preventDefault()
    setFilters(prev => ({ ...prev, page: 1 }))
    loadItems()
  }

  function openCreate() {
    setModalItem(null)
    setShowModal(true)
  }

  function openEdit(item) {
    setModalItem(item)
    setShowModal(true)
  }

  async function archiveItem(item) {
    if (!confirm(t('items.confirmArchive').replace('{name}', item.name))) return
    try {
      await api.deleteItem(item.id)
      showToast(t('items.archived'), 'success')
      loadItems()
    } catch (err) {
      showToast(err.message || t('items.archiveError'), 'error')
    }
  }

  const stats = useMemo(() => {
    const byType = items.reduce((acc, item) => {
      acc[item.item_type] = (acc[item.item_type] || 0) + 1
      return acc
    }, {})
    return {
      shown: items.length,
      total: pagination.total || items.length,
      assets: byType.asset || 0,
      stock: (byType.consumable || 0) + (byType.spare_part || 0) + (byType.raw_material || 0) + (byType.material || 0) + (byType.tool || 0),
    }
  }, [items, pagination.total])

  return (
    <div>
      <div className="page-header">
        <div className="page-header-actions">
          <div>
            <h1>{t('items.title')}</h1>
            <p>{t('items.subtitle')}</p>
          </div>
          {canWrite && (
            <button className="btn btn-primary btn-sm" onClick={openCreate}>
              <span className="material-symbols-outlined icon-sm">add</span>
              {t('items.newItem')}
            </button>
          )}
        </div>
      </div>

      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
        <div className="stat-card">
          <div className="stat-label">{t('items.visible')}</div>
          <div className="stat-value">{stats.shown.toLocaleString()}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">{t('items.total')}</div>
          <div className="stat-value primary">{stats.total.toLocaleString()}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">{t('items.assetItems')}</div>
          <div className="stat-value">{stats.assets.toLocaleString()}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">{t('items.stockItems')}</div>
          <div className="stat-value tertiary">{stats.stock.toLocaleString()}</div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 12, marginBottom: 24, flexWrap: 'wrap', alignItems: 'center' }}>
        <form onSubmit={handleSearch} className="search-bar" style={{ flex: 1, minWidth: 240 }}>
          <span className="material-symbols-outlined icon">search</span>
          <input
            placeholder={t('items.searchPlaceholder')}
            value={filters.search}
            onChange={e => setFilters(prev => ({ ...prev, search: e.target.value }))}
          />
        </form>

        <select className="form-select" style={{ width: 'auto', minWidth: 150 }} value={filters.item_type} onChange={e => setFilters(prev => ({ ...prev, item_type: e.target.value, page: 1 }))}>
          <option value="">{t('items.allTypes')}</option>
          {ITEM_TYPES.map(([value, label]) => <option key={value} value={value}>{t(`items.types.${value}`) || label}</option>)}
        </select>

        <select className="form-select" style={{ width: 'auto', minWidth: 150 }} value={filters.category_id} onChange={e => setFilters(prev => ({ ...prev, category_id: e.target.value, page: 1 }))}>
          <option value="">{t('items.allCategories')}</option>
          {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select>

        <select className="form-select" style={{ width: 'auto', minWidth: 130 }} value={filters.status} onChange={e => setFilters(prev => ({ ...prev, status: e.target.value, page: 1 }))}>
          <option value="">{t('items.allStatus')}</option>
          {['active', 'inactive', 'draft', 'archived'].map(status => <option key={status} value={status}>{t(`items.statuses.${status}`) || status}</option>)}
        </select>
      </div>

      <div className="data-table-wrapper">
        {loading ? (
          <LoadingState label={t('common.loading')} />
        ) : loadError ? (
          <ErrorState
            message={loadError}
            action={<button className="btn btn-secondary btn-sm" onClick={loadItems}>{t('common.retry')}</button>}
          />
        ) : items.length === 0 ? (
          <EmptyState icon="category" message={t('items.noItems')} />
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>{t('items.code')}</th>
                <th>{t('items.name')}</th>
                <th>{t('items.type')}</th>
                <th>{t('items.category')}</th>
                <th>{t('items.unit')}</th>
                <th>{t('items.reorder')}</th>
                <th>{t('items.status')}</th>
                <th style={{ textAlign: 'right' }}>{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {items.map(item => (
                <tr key={item.id}>
                  <td><span className="mono">{item.item_code}</span></td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{item.name}</div>
                    {item.description && <div style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)' }}>{item.description}</div>}
                  </td>
                  <td>
                    <DomainBadge
                      type={itemTypeToDomain(item.item_type)}
                      label={t(`items.types.${item.item_type}`) || item.item_type.replace(/_/g, ' ')}
                    />
                  </td>
                  <td>{item.category_name || '-'}</td>
                  <td>{item.unit || '-'}</td>
                  <td>{item.reorder_point ?? '-'}</td>
                  <td><span className={`badge ${item.status === 'active' ? 'badge-active' : 'badge-storage'}`}>{t(`items.statuses.${item.status}`) || item.status}</span></td>
                  <td>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 4 }}>
                      {canWrite && (
                        <button className="btn btn-ghost btn-sm" onClick={() => openEdit(item)} title={t('common.edit')}>
                          <span className="material-symbols-outlined icon-sm">edit</span>
                        </button>
                      )}
                      {['SuperAdmin', 'Admin'].includes(user?.role) && item.status !== 'archived' && (
                        <button className="btn btn-ghost btn-sm" onClick={() => archiveItem(item)} title={t('items.archive')}>
                          <span className="material-symbols-outlined icon-sm">archive</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {!loading && pagination.totalPages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 24px', background: 'var(--surface-container-low)', borderTop: '1px solid var(--surface-container-highest)' }}>
            <span style={{ fontSize: '0.8125rem', color: 'var(--on-surface-variant)' }}>
              {t('items.pagination')
                .replace('{page}', pagination.page)
                .replace('{totalPages}', pagination.totalPages)
                .replace('{total}', pagination.total)}
            </span>
            <div style={{ display: 'flex', gap: 4 }}>
              <button className="btn btn-ghost btn-sm" disabled={filters.page <= 1} onClick={() => setFilters(prev => ({ ...prev, page: prev.page - 1 }))}>
                <span className="material-symbols-outlined icon-sm">chevron_left</span>
              </button>
              <button className="btn btn-ghost btn-sm" disabled={filters.page >= pagination.totalPages} onClick={() => setFilters(prev => ({ ...prev, page: prev.page + 1 }))}>
                <span className="material-symbols-outlined icon-sm">chevron_right</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {showModal && (
        <ItemModal
          item={modalItem}
          categories={categories}
          onClose={() => setShowModal(false)}
          onSaved={() => {
            setShowModal(false)
            loadItems()
          }}
        />
      )}
    </div>
  )
}
