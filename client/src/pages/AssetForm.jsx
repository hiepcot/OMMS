import { useState, useEffect } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useToast } from '../context/ToastContext'
import { useI18n } from '../i18n'
import api from '../api'

const CATEGORY_FIELDS = {
  'Laptop': ['model', 'cpu', 'ram', 'year', 'serial_number'],
  'Desktop PC': ['model', 'cpu', 'ram', 'year', 'serial_number'],
  'Server': ['model', 'cpu', 'ram', 'storage', 'rack_unit', 'ip_address'],
  'Network Switch': ['model', 'ip_address', 'mac_address', 'poe_ports', 'firmware'],
  'Access Point': ['model', 'ip_address', 'ssid', 'mac_address'],
  'Mobile Phone': ['model', 'imei', 'phone_number'],
  'CCTV Camera': ['model', 'ip_address', 'nvr', 'channel'],
  'Software License': ['vendor', 'license_key', 'seats', 'expiry_date'],
  'Printer': ['model', 'ip_address', 'serial_number'],
  'Monitor': ['model', 'size_inches', 'resolution', 'serial_number'],
}

export default function AssetForm() {
  const navigate = useNavigate()
  const { id } = useParams()
  const isEdit = Boolean(id)
  const { showToast } = useToast()
  const [searchParams] = useSearchParams()
  const defaultType = searchParams.get('type') || 'asset'
  const { t } = useI18n()

  const [categories, setCategories] = useState([])
  const [departments, setDepartments] = useState([])
  const [locations, setLocations] = useState([])
  const [users, setUsers] = useState([])
  const [items, setItems] = useState([])
  const [saving, setSaving] = useState(false)
  const [selectedCategory, setSelectedCategory] = useState(null)

  const [form, setForm] = useState({
    name: '', category_id: '', assigned_user_id: '', department_id: '',
    location_id: '', current_status: 'Active', purchase_cost: '',
    start_using_date: '', warranty_expires: '', notes: '', details: {},
    useful_life_years: 5, salvage_value: 0,
    item_id: '', item_type: defaultType, unit: 'PCS',
    quantity_on_hand: 0, min_stock: '', max_stock: '', reorder_point: '',
    serial_number: '', model: '', purchase_date: '', lifecycle_status: '',
  })

  useEffect(() => {
    Promise.all([
      api.getCategories(),
      api.getDepartments(),
      api.getLocations(),
      api.getUsers({ limit: 100 }),
      api.getItems({ limit: 500, status: 'active' }),
    ]).then(([cats, deps, locs, usrs, itemRes]) => {
      setCategories(cats)
      setDepartments(deps)
      setLocations(locs)
      setUsers(usrs.data || [])
      setItems(itemRes.data || [])
    })

    if (isEdit) {
      api.getAsset(id).then(asset => {
        setForm({
          name: asset.name || '',
          category_id: asset.category_id || '',
          assigned_user_id: asset.assigned_user_id || '',
          department_id: asset.department_id || '',
          location_id: asset.location_id || '',
          current_status: asset.current_status || 'Active',
          purchase_cost: asset.purchase_cost || '',
          start_using_date: asset.start_using_date?.split('T')[0] || '',
          warranty_expires: asset.warranty_expires?.split('T')[0] || '',
          notes: asset.notes || '',
          details: asset.details || {},
          useful_life_years: asset.useful_life_years || 5,
          salvage_value: asset.salvage_value || 0,
          item_id: asset.item_id || '',
          item_type: asset.item_type || defaultType,
          unit: asset.unit || 'PCS',
          quantity_on_hand: asset.quantity_on_hand || 0,
          min_stock: asset.min_stock || '',
          max_stock: asset.max_stock || '',
          reorder_point: asset.reorder_point || '',
          serial_number: asset.serial_number || asset.details?.serial_number || asset.details?.imei || '',
          model: asset.model || asset.details?.model || '',
          purchase_date: asset.purchase_date?.split('T')[0] || '',
          lifecycle_status: asset.lifecycle_status || '',
        })
        setSelectedCategory(asset.category_name)
      })
    }
  }, [id])

  function updateForm(key, value) {
    setForm(f => ({ ...f, [key]: value }))
  }

  function updateDetail(key, value) {
    setForm(f => ({ ...f, details: { ...f.details, [key]: value } }))
  }

  function handleCategoryChange(catId) {
    updateForm('category_id', catId)
    const cat = categories.find(c => c.id === catId)
    setSelectedCategory(cat?.name || null)
    // Reset details for new category
    if (!isEdit) setForm(f => ({ ...f, details: {} }))
  }

  function handleItemChange(itemId) {
    const item = items.find(row => row.id === itemId)
    setForm(f => ({
      ...f,
      item_id: itemId,
      name: item && !isEdit ? item.name : f.name,
      item_type: item?.item_type || f.item_type,
      unit: item?.unit || f.unit,
      category_id: item?.category_id || f.category_id,
      reorder_point: item?.reorder_point ?? f.reorder_point,
    }))
    if (item?.category_id) {
      const cat = categories.find(c => c.id === item.category_id)
      setSelectedCategory(cat?.name || null)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    try {
      const payload = { ...form }
      if (!payload.assigned_user_id) delete payload.assigned_user_id
      if (!payload.department_id) delete payload.department_id
      if (!payload.location_id) delete payload.location_id

      if (isEdit) {
        await api.updateAsset(id, payload)
        showToast('Asset updated successfully!', 'success')
        // Use navigate with replace to force location.key change → AssetDetail reloads
        navigate(`/assets/${id}`, { replace: false, state: { refreshed: Date.now() } })
      } else {
        const created = await api.createAsset(payload)
        showToast('Asset created successfully!', 'success')
        navigate('/inventory', { state: { refresh: Date.now() } })
      }
    } catch (err) {
      showToast('Error: ' + err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleOCRScan(e) {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const result = await api.scanOCR(file)
      if (result.extracted) {
        const ext = result.extracted
        setForm(f => ({
          ...f,
          name: ext.model || f.name,
          details: { ...f.details, ...ext },
        }))
      }
    } catch (err) {
      alert('OCR scan failed: ' + err.message)
    }
  }

  const dynamicFields = CATEGORY_FIELDS[selectedCategory] || []

  return (
    <div>
      <div className="page-header">
        <div className="page-header-actions">
          <div>
            <h1>
              {isEdit ? t.asset.edit : (form.item_type === 'asset' ? t.asset.new : t.warehouse?.receive || 'New Stock Item')}
            </h1>
            <p>
              {isEdit
                ? 'Update asset information and technical specifications.'
                : 'Register a new device into the management system.'}
            </p>
          </div>
          <button className="btn btn-ghost" onClick={() => isEdit ? navigate(`/assets/${id}`) : navigate('/inventory')}>
            <span className="material-symbols-outlined icon-sm">close</span>
            {t.asset.cancel}
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="grid-2" style={{ alignItems: 'start' }}>
          {/* General Information */}
          <div className="card">
            <div className="chart-title" style={{ marginBottom: '24px' }}>
              <span className="material-symbols-outlined">inventory_2</span>
              General Information
            </div>

            <div className="form-group">
              <label className="form-label">{t.asset.name}</label>
              <input className="form-input" placeholder="e.g., MacBook Pro 16&quot; M3 Max"
                value={form.name} onChange={e => updateForm('name', e.target.value)} required />
            </div>

            <div className="form-group">
              <label className="form-label">Catalog Item</label>
              <select className="form-select" value={form.item_id} onChange={e => handleItemChange(e.target.value)}>
                <option value="">Auto-create from this asset</option>
                {items.map(item => (
                  <option key={item.id} value={item.id}>
                    {item.item_code} - {item.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Item Type + Unit */}
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Item Type</label>
                <select className="form-select" value={form.item_type}
                  onChange={e => updateForm('item_type', e.target.value)}>
                  <option value="asset">Asset (Fixed)</option>
                  <option value="consumable">Consumable</option>
                  <option value="spare_part">Spare Part</option>
                  <option value="raw_material">Raw Material</option>
                  <option value="tool">Tool</option>
                  <option value="service">Service</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Unit</label>
                <select className="form-select" value={form.unit}
                  onChange={e => updateForm('unit', e.target.value)}>
                  {['PCS','BOX','KG','G','METER','CM','ROLL','LITER','ML','PAIR','SET','HOUR'].map(u =>
                    <option key={u} value={u}>{u}</option>
                  )}
                </select>
              </div>
            </div>

            {/* Stock thresholds — only for consumables/spare_parts */}
            {['consumable','spare_part','raw_material'].includes(form.item_type) && (
              <div style={{ background: 'var(--surface-container-lowest)', borderRadius: 10, padding: '14px 16px', border: '1px solid var(--surface-container-highest)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, fontSize: '0.8125rem', fontWeight: 600, color: 'var(--on-surface)' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 16, color: '#fb923c' }}>inventory</span>
                  Stock Thresholds
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 10 }}>
                  {[['quantity_on_hand','On Hand'],['min_stock','Min Stock'],['reorder_point','Reorder At'],['max_stock','Max Stock']].map(([field,label]) => (
                    <div key={field} className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label" style={{ fontSize: '0.6875rem' }}>{label}</label>
                      <input className="form-input" type="number" min="0" step="0.01" placeholder="0"
                        value={form[field]} onChange={e => updateForm(field, e.target.value)} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Model</label>
                <input className="form-input" value={form.model} onChange={e => {
                  updateForm('model', e.target.value)
                  updateDetail('model', e.target.value)
                }} />
              </div>
              <div className="form-group">
                <label className="form-label">Serial Number</label>
                <input className="form-input" value={form.serial_number} onChange={e => {
                  updateForm('serial_number', e.target.value)
                  updateDetail('serial_number', e.target.value)
                }} />
              </div>
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">{t.asset.category}</label>
                <select className="form-select" value={form.category_id}
                  onChange={e => handleCategoryChange(e.target.value)} required>
                  <option value="">Select category</option>
                  {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">{t.asset.status}</label>
                <select className="form-select" value={form.current_status}
                  onChange={e => updateForm('current_status', e.target.value)}>
                  {['Active', 'In Storage', 'Maintenance', 'Wait Scrap'].map(s =>
                    <option key={s} value={s}>{t.status[s] || s}</option>
                  )}
                </select>
              </div>
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">{t.asset.assignedTo}</label>
                <select className="form-select" value={form.assigned_user_id}
                  onChange={e => updateForm('assigned_user_id', e.target.value)}>
                  <option value="">Unassigned</option>
                  {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">{t.asset.department}</label>
                <select className="form-select" value={form.department_id}
                  onChange={e => updateForm('department_id', e.target.value)}>
                  <option value="">Select</option>
                  {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">{t.asset.location}</label>
                <select className="form-select" value={form.location_id}
                  onChange={e => updateForm('location_id', e.target.value)}>
                  <option value="">Select</option>
                  {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">{t.asset.purchaseCost}</label>
                <input className="form-input" type="number" step="0.01" placeholder="0.00"
                  value={form.purchase_cost} onChange={e => updateForm('purchase_cost', e.target.value)} />
              </div>
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">{t.asset.startDate}</label>
                <input className="form-input" type="date"
                  value={form.start_using_date} onChange={e => updateForm('start_using_date', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">{t.asset.warranty}</label>
                <input className="form-input" type="date"
                  value={form.warranty_expires} onChange={e => updateForm('warranty_expires', e.target.value)} />
              </div>
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Purchase Date</label>
                <input className="form-input" type="date"
                  value={form.purchase_date} onChange={e => updateForm('purchase_date', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Lifecycle</label>
                <select className="form-select" value={form.lifecycle_status}
                  onChange={e => updateForm('lifecycle_status', e.target.value)}>
                  <option value="">Auto</option>
                  {['available', 'assigned', 'repair', 'retired', 'disposed', 'lost'].map(s =>
                    <option key={s} value={s}>{s}</option>
                  )}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">{t.asset.notes}</label>
              <textarea className="form-textarea" placeholder="Additional notes..."
                value={form.notes} onChange={e => updateForm('notes', e.target.value)} />
            </div>

            {/* Depreciation Settings */}
            <div style={{
              background: 'var(--surface-container-lowest)',
              borderRadius: 10, padding: '14px 16px',
              border: '1px solid var(--surface-container-highest)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, fontSize: '0.8125rem', fontWeight: 600, color: 'var(--on-surface)' }}>
                <span className="material-symbols-outlined" style={{ fontSize: 16, color: 'var(--primary)' }}>trending_down</span>
                {t.asset.depreciation} (Straight-line)
              </div>
              <div className="grid-2">
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">{t.asset.usefulLife}</label>
                  <input
                    className="form-input" type="number" min="1" max="30" step="1"
                    placeholder="5"
                    value={form.useful_life_years}
                    onChange={e => updateForm('useful_life_years', parseInt(e.target.value) || 5)}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">{t.asset.salvageValue}</label>
                  <input
                    className="form-input" type="number" min="0" step="0.01"
                    placeholder="0.00"
                    value={form.salvage_value}
                    onChange={e => updateForm('salvage_value', e.target.value)}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Dynamic Specs & OCR */}
          <div>
            <div className="card" style={{ marginBottom: '24px' }}>
              <div className="chart-title" style={{ marginBottom: '24px' }}>
                <span className="material-symbols-outlined">settings_input_component</span>
                Technical Specifications
              </div>

              {dynamicFields.length === 0 ? (
                <div className="empty-state" style={{ padding: '24px' }}>
                  <p>Select a category to see specification fields</p>
                </div>
              ) : (
                <div className="grid-2">
                  {dynamicFields.map(field => (
                    <div key={field} className="form-group">
                      <label className="form-label">{field.replace(/_/g, ' ')}</label>
                      <input
                        className="form-input"
                        placeholder={field.replace(/_/g, ' ')}
                        value={form.details[field] || ''}
                        onChange={e => updateDetail(field, e.target.value)}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* AI OCR Scanner */}
            <div className="card">
              <div className="chart-title" style={{ marginBottom: '16px' }}>
                <span className="material-symbols-outlined">document_scanner</span>
                AI Spec-Fill
              </div>
              <label className="upload-zone" style={{ display: 'block', padding: '32px' }}>
                <span className="material-symbols-outlined" style={{ fontSize: 36, color: 'var(--outline)', display: 'block', marginBottom: 8 }}>
                  cloud_upload
                </span>
                <p style={{ fontSize: '0.875rem', color: 'var(--on-surface-variant)', marginBottom: 4 }}>
                  Drop Receipt / Barcode image here
                </p>
                <p style={{ fontSize: '0.75rem', color: 'var(--outline)' }}>
                  Auto-fill specs using AI
                </p>
                <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleOCRScan} />
              </label>
            </div>
          </div>
        </div>

        {/* Submit */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '24px' }}>
          <button type="button" className="btn btn-secondary"
            onClick={() => isEdit ? navigate(`/assets/${id}`) : navigate('/inventory')}>
            {t.asset.cancel}
          </button>
          <button type="submit" className="btn btn-primary btn-lg" disabled={saving}>
            <span className="material-symbols-outlined icon-sm">{isEdit ? 'save' : 'add'}</span>
            {saving ? t.asset.saving : isEdit ? t.asset.save : t.asset.new}
          </button>
        </div>
      </form>
    </div>
  )
}
