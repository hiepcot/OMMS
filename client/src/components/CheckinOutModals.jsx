import { useState, useEffect } from 'react'
import api from '../api'

/**
 * CheckoutModal — Giao thiết bị cho nhân viên
 * Props: assetId, assetName, onSuccess, onClose
 */
export function CheckoutModal({ assetId, assetName, onSuccess, onClose }) {
  const [users, setUsers] = useState([])
  const [form, setForm] = useState({ user_id: '', expected_return_date: '', notes: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')

  useEffect(() => {
    api.getUserList({ limit: 200 }).then(r => setUsers(r.data || [])).catch(console.error)
  }, [])

  const filteredUsers = users.filter(u =>
    u.name?.toLowerCase().includes(search.toLowerCase()) ||
    u.email?.toLowerCase().includes(search.toLowerCase())
  )

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.user_id) { setError('Vui lòng chọn nhân viên nhận thiết bị'); return }
    setLoading(true)
    setError('')
    try {
      await api.checkoutAsset(assetId, form)
      onSuccess()
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const selectedUser = users.find(u => u.id === form.user_id)

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-container" style={{ maxWidth: 520 }}>
        {/* Header */}
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="modal-icon modal-icon--success">
              <span className="material-symbols-outlined">assignment_ind</span>
            </div>
            <div>
              <h2 className="modal-title">Check Out Asset</h2>
              <p className="modal-subtitle">{assetName}</p>
            </div>
          </div>
          <button className="modal-close" onClick={onClose}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body">
          {error && <div className="alert alert-error">{error}</div>}

          {/* User Picker */}
          <div className="form-group">
            <label className="form-label">
              <span className="material-symbols-outlined icon-sm">person</span>
              Nhân viên nhận thiết bị <span className="required">*</span>
            </label>
            <div className="user-picker">
              <input
                className="form-input"
                placeholder="Tìm theo tên hoặc email..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                autoFocus
              />
              {search && (
                <div className="user-picker-dropdown">
                  {filteredUsers.length === 0 ? (
                    <div className="user-picker-empty">Không tìm thấy nhân viên</div>
                  ) : filteredUsers.slice(0, 8).map(u => (
                    <button
                      key={u.id}
                      type="button"
                      className={`user-picker-item ${form.user_id === u.id ? 'selected' : ''}`}
                      onClick={() => { setForm(f => ({ ...f, user_id: u.id })); setSearch('') }}
                    >
                      <div className="user-picker-avatar">
                        {u.name?.charAt(0)?.toUpperCase()}
                      </div>
                      <div className="user-picker-info">
                        <div className="user-picker-name">{u.name}</div>
                        <div className="user-picker-meta">{u.email} · {u.department_name || 'No dept'}</div>
                      </div>
                      {form.user_id === u.id && (
                        <span className="material-symbols-outlined icon-sm" style={{ color: 'var(--primary)', flexShrink: 0 }}>check</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {/* Selected user display */}
            {selectedUser && !search && (
              <div className="selected-user-chip">
                <div className="user-picker-avatar" style={{ width: 24, height: 24, fontSize: '0.75rem' }}>
                  {selectedUser.name?.charAt(0)?.toUpperCase()}
                </div>
                <span>{selectedUser.name}</span>
                <span style={{ color: 'var(--on-surface-variant)', fontSize: '0.75rem' }}>· {selectedUser.department_name}</span>
                <button type="button" onClick={() => setForm(f => ({ ...f, user_id: '' }))} className="chip-remove">
                  <span className="material-symbols-outlined" style={{ fontSize: 14 }}>close</span>
                </button>
              </div>
            )}
          </div>

          {/* Expected Return Date */}
          <div className="form-group">
            <label className="form-label">
              <span className="material-symbols-outlined icon-sm">event</span>
              Ngày trả dự kiến
            </label>
            <input
              type="date"
              className="form-input"
              value={form.expected_return_date}
              min={new Date().toISOString().slice(0, 10)}
              onChange={e => setForm(f => ({ ...f, expected_return_date: e.target.value }))}
            />
          </div>

          {/* Notes */}
          <div className="form-group">
            <label className="form-label">
              <span className="material-symbols-outlined icon-sm">notes</span>
              Ghi chú
            </label>
            <textarea
              className="form-input"
              rows={3}
              placeholder="Mục đích sử dụng, ghi chú bàn giao..."
              value={form.notes}
              onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
            />
          </div>

          {/* Footer */}
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={loading}>
              Hủy
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading || !form.user_id}>
              {loading ? (
                <><div className="spinner-sm" /> Đang xử lý...</>
              ) : (
                <><span className="material-symbols-outlined icon-sm">assignment_ind</span> Xác nhận Check Out</>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/**
 * CheckinModal — Thu hồi thiết bị từ nhân viên
 * Props: assetId, assetName, assignedUserName, onSuccess, onClose
 */
export function CheckinModal({ assetId, assetName, assignedUserName, onSuccess, onClose }) {
  const [form, setForm] = useState({ condition: 'Good', notes: '', new_status: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const conditionOptions = [
    { value: 'Good',        label: 'Tốt',           icon: 'check_circle',      color: 'var(--success)' },
    { value: 'Needs Repair',label: 'Cần sửa chữa',  icon: 'build',             color: 'var(--warning)' },
    { value: 'Damaged',     label: 'Hư hỏng',        icon: 'warning',           color: 'var(--tertiary)' },
    { value: 'Lost',        label: 'Mất thiết bị',   icon: 'device_unknown',    color: 'var(--error)' },
  ]

  // Auto-suggest new status based on condition
  const suggestedStatus = {
    Good: 'In Storage',
    'Needs Repair': 'Maintenance',
    Damaged: 'Maintenance',
    Lost: 'Lost',
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      await api.checkinAsset(assetId, form)
      onSuccess()
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-container" style={{ maxWidth: 500 }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="modal-icon modal-icon--warning">
              <span className="material-symbols-outlined">assignment_return</span>
            </div>
            <div>
              <h2 className="modal-title">Check In Asset</h2>
              <p className="modal-subtitle">{assetName} · Thu hồi từ {assignedUserName}</p>
            </div>
          </div>
          <button className="modal-close" onClick={onClose}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body">
          {error && <div className="alert alert-error">{error}</div>}

          {/* Condition Selection */}
          <div className="form-group">
            <label className="form-label">Tình trạng thiết bị khi trả</label>
            <div className="condition-grid">
              {conditionOptions.map(opt => (
                <button
                  key={opt.value}
                  type="button"
                  className={`condition-card ${form.condition === opt.value ? 'selected' : ''}`}
                  onClick={() => setForm(f => ({ ...f, condition: opt.value, new_status: suggestedStatus[opt.value] }))}
                  style={{ '--condition-color': opt.color }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 28, color: opt.color }}>{opt.icon}</span>
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Trạng thái mới */}
          <div className="form-group">
            <label className="form-label">
              <span className="material-symbols-outlined icon-sm">inventory</span>
              Trạng thái mới
            </label>
            <select
              className="form-select"
              value={form.new_status || suggestedStatus[form.condition]}
              onChange={e => setForm(f => ({ ...f, new_status: e.target.value }))}
            >
              <option value="In Storage">In Storage — Nhập kho</option>
              <option value="Maintenance">Maintenance — Đang sửa chữa</option>
              <option value="Active">Active — Sẵn sàng giao lại</option>
              <option value="Wait Scrap">Wait Scrap — Chờ thanh lý</option>
              <option value="Lost">Lost — Mất thiết bị</option>
            </select>
          </div>

          {/* Notes */}
          <div className="form-group">
            <label className="form-label">
              <span className="material-symbols-outlined icon-sm">notes</span>
              Ghi chú thu hồi
            </label>
            <textarea
              className="form-input"
              rows={3}
              placeholder="Mô tả tình trạng, hư hỏng cụ thể nếu có..."
              value={form.notes}
              onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
            />
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={loading}>
              Hủy
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? (
                <><div className="spinner-sm" /> Đang xử lý...</>
              ) : (
                <><span className="material-symbols-outlined icon-sm">assignment_return</span> Xác nhận Check In</>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
