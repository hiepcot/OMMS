import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useI18n } from '../i18n';
import { CheckoutModal, CheckinModal } from '../components/CheckinOutModals';
import api from '../api';

const STATUS_BADGES = {
  Active: 'badge-active',
  Maintenance: 'badge-maintenance',
  Decommissioned: 'badge-scrap',
  'Wait Scrap': 'badge-scrap',
  Lost: 'badge-scrap',
  'In Storage': 'badge-storage',
};

const ACTION_ICONS = {
  CREATE: { icon: 'add_circle', color: 'var(--success)' },
  UPDATE: { icon: 'edit', color: 'var(--primary)' },
  SOFT_DELETE: { icon: 'delete', color: 'var(--error)' },
  DECOMMISSION: { icon: 'delete_sweep', color: 'var(--warning)' },
  CHECKOUT: { icon: 'assignment_ind', color: 'var(--success)' },
  CHECKIN: { icon: 'assignment_return', color: 'var(--warning)' },
  ASSIGN: { icon: 'assignment_ind', color: 'var(--success)' },
  UNASSIGN: { icon: 'assignment_return', color: 'var(--warning)' },
  BULK_STATUS_UPDATE: { icon: 'tune', color: 'var(--primary)' },
  BULK_ASSIGN: { icon: 'group_work', color: 'var(--primary)' },
};

export default function AssetDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { t } = useI18n();

  const [asset, setAsset] = useState(null);
  const [history, setHistory] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [showCheckin, setShowCheckin] = useState(false);
  const [qrData, setQrData] = useState(null);
  const [showQr, setShowQr] = useState(false);

  // Reload whenever we navigate to this page (e.g. back from edit form)
  useEffect(() => {
    loadAsset();
  }, [id, location.key]);

  async function loadAsset() {
    try {
      setLoading(true);
      const [assetData, historyData, txnData] = await Promise.all([
        api.getAsset(id),
        api.getAssetHistory(id).catch(() => []),
        api.getAssetTransactions(id).catch(() => ({ data: [] })),
      ]);
      setAsset(assetData);
      setHistory(Array.isArray(historyData) ? historyData : historyData.data || []);
      setTransactions(txnData.data || []);
      // Load QR data in background (non-blocking)
      api.getAssetQrData(id).then(setQrData).catch(() => {});
    } catch (err) {
      showToast(t.asset?.loadError || 'Failed to load asset', 'error');
      navigate('/inventory');
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete() {
    const isWaitScrap = asset?.current_status === 'Wait Scrap'
    const confirmMsg = isWaitScrap
      ? `⚠️ Xác nhận THANH LÝ VĨNH VIỄN:\n"${asset?.name}"\n\nHành động này không thể hoàn tác. Thiết bị sẽ chuyển sang Decommissioned.`
      : `Chuyển "${asset?.name}" vào Wait Scrap (chờ thanh lý)?`
    if (!confirm(confirmMsg)) return
    try {
      const result = await api.deleteAsset(id)
      setShowDeleteConfirm(false)
      if (result?.step === 'decommissioned') {
        showToast(`🗑️ Đã thanh lý vĩnh viễn: ${asset?.name}`, 'success')
        navigate('/inventory')
      } else {
        showToast(`⏳ Đã chuyển "${asset?.name}" vào Wait Scrap — xóa lần nữa để thanh lý hoàn toàn`, 'warning')
        loadAsset() // reload to reflect new status
      }
    } catch (err) {
      showToast((t.common?.error || 'Error') + ': ' + err.message, 'error')
    }
  }

  function handleCheckoutSuccess() {
    setShowCheckout(false);
    showToast('Check out thành công!', 'success');
    loadAsset();
  }

  function handleCheckinSuccess() {
    setShowCheckin(false);
    showToast('Check in thành công!', 'success');
    loadAsset();
  }

  // ─── Depreciation (Straight-Line) ──────────────────────
  function calcDepreciation() {
    if (!asset?.purchase_cost || !asset?.start_using_date) return null;
    const cost = parseFloat(asset.purchase_cost);
    const usefulLife = asset.useful_life_years || 5;
    const salvage = parseFloat(asset.salvage_value || 0);
    const ageYears = (Date.now() - new Date(asset.start_using_date).getTime()) / (365.25 * 24 * 3600 * 1000);
    const annualDep = (cost - salvage) / usefulLife;
    const accumulated = Math.min(annualDep * ageYears, cost - salvage);
    const bookValue = Math.max(cost - accumulated, salvage);
    const pctDepreciated = Math.min((accumulated / (cost - salvage || 1)) * 100, 100);
    return { cost, annualDep, accumulated, bookValue, pctDepreciated, usefulLife, ageYears };
  }

  async function handlePrintQr() {
    if (!qrData) return;
    const win = window.open('', '_blank');
    win.document.write(`
      <html><head><title>QR — ${qrData.asset_tag}</title>
      <style>body{margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#060e20;font-family:monospace}
      .card{background:#0d1b3e;border:1px solid #1f3a6e;border-radius:12px;padding:24px;text-align:center;color:#e2e8f0}
      .tag{font-size:1.25rem;font-weight:700;color:#4ee8a3;margin-bottom:4px}
      .name{font-size:0.875rem;color:#94a3b8;margin-bottom:16px}
      svg{border-radius:8px}</style></head>
      <body><div class="card"><div class="tag">${qrData.asset_tag}</div><div class="name">${qrData.name}</div>${qrData.qr_svg}</div></body></html>
    `);
    win.document.close();
    setTimeout(() => { win.print(); }, 300);
  }

  if (loading) return <div className="loading-center"><div className="spinner" /></div>;

  if (!asset) {
    return (
      <div className="empty-state">
        <span className="material-symbols-outlined" style={{ fontSize: 48 }}>inventory_2</span>
        <p>{t.asset?.notFound || 'Asset not found'}</p>
        <Link to="/inventory" className="btn btn-primary" style={{ marginTop: 16 }}>{t.inventory?.title || 'Inventory'}</Link>
      </div>
    );
  }

  const details = asset.details || {};
  const age = asset.start_using_date
    ? ((Date.now() - new Date(asset.start_using_date).getTime()) / (365.25 * 24 * 60 * 60 * 1000)).toFixed(1)
    : null;

  const isDecommissioned = asset.current_status === 'Decommissioned' || !!asset.deleted_at;
  const isTerminated = asset.current_status === 'Terminated';

  const canEdit = (!isDecommissioned && !isTerminated) && ['SuperAdmin', 'Admin', 'SuperUser'].includes(user?.role);

  const canCheckout = canEdit && !asset.is_personnel && !asset.assigned_user_id &&
    ['In Storage', 'Active'].includes(asset.current_status);
  const canCheckin = canEdit && !asset.is_personnel && !!asset.assigned_user_id;

  async function handleOffboardPersonnel() {
    if (!confirm(`⚠️ Xác nhận OFFBOARD nhân viên:\n"${asset.name}"\n\nHành động này sẽ:\n- Thu hồi tài sản IT đang mượn\n- Giảm số lượng license O365\n- Vô hiệu hóa tài khoản đăng nhập (nếu có)\n- Đánh dấu trạng thái Terminated`)) return;
    try {
      await api.offboardPersonnel(id);
      showToast(`✅ Đã offboard nhân viên ${asset.name}`, 'success');
      loadAsset();
    } catch (err) {
      showToast((t.common?.error || 'Error') + ': ' + err.message, 'error');
    }
  }

  return (
    <div>
      {/* Header */}
      <div className="detail-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
            <button className="btn btn-ghost" onClick={() => navigate('/inventory')} style={{ padding: '4px 8px' }}>
              <span className="material-symbols-outlined">arrow_back</span>
            </button>
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', fontWeight: 700 }}>{asset.name}</h1>
            <span className={`badge ${asset.current_status === 'Terminated' ? 'badge-scrap' : (STATUS_BADGES[asset.current_status] || 'badge-storage')}`}>
              {t.status?.[asset.current_status] || asset.current_status}
            </span>
          </div>
          <div className="detail-tag" style={{ marginLeft: 44 }}>{asset.is_personnel ? 'EMP' : asset.asset_tag}</div>
        </div>

        <div className="detail-actions">
          {/* Check-out / Check-in Buttons */}
          {canCheckout && (
            <button className="btn btn-success" onClick={() => setShowCheckout(true)}>
              <span className="material-symbols-outlined icon-sm">assignment_ind</span>
              Check Out
            </button>
          )}
          {canCheckin && (
            <button className="btn btn-warning" onClick={() => setShowCheckin(true)}>
              <span className="material-symbols-outlined icon-sm">assignment_return</span>
              Check In
            </button>
          )}

          {canEdit && (
            <>
              <Link to={`/assets/${id}/edit`} className="btn btn-primary">
                <span className="material-symbols-outlined icon-sm">edit</span> {t.asset?.editAsset || 'Edit'}
              </Link>
              {asset.is_personnel ? (
                <button className="btn btn-danger" onClick={handleOffboardPersonnel}>
                  <span className="material-symbols-outlined icon-sm">person_off</span> Offboard
                </button>
              ) : (
                <button className="btn btn-danger" onClick={() => setShowDeleteConfirm(true)}>
                  <span className="material-symbols-outlined icon-sm">delete</span> {t.common?.delete || 'Delete'}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Decommission Retention Banner */}
      {isDecommissioned && asset.deleted_at && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 12,
          padding: '12px 20px', marginBottom: 16, borderRadius: 'var(--radius-lg)',
          background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.2)',
        }}>
          <span className="material-symbols-outlined" style={{ color: '#fbbf24', fontSize: 20 }}>lock_clock</span>
          <div style={{ fontSize: '0.8125rem', color: 'var(--on-surface-variant)' }}>
            <strong style={{ color: '#fbbf24' }}>Đã hủy</strong> ngày {new Date(asset.deleted_at).toLocaleDateString('vi-VN')}
            {' · '}
            Lưu trữ đến {(() => { const d = new Date(asset.deleted_at); d.setFullYear(d.getFullYear() + 10); return d.toLocaleDateString('vi-VN'); })()}
            {' · '}
            <span style={{ opacity: 0.7 }}>Không thể xóa thủ công — tự động xóa sau 10 năm</span>
          </div>
        </div>
      )}

      {/* Assignment Banner */}
      {asset.assigned_user_name && (
        <div className="assignment-banner">
          <span className="material-symbols-outlined">person_check</span>
          <span>{t.asset?.assignedTo || 'Assigned to'}: <strong>{asset.assigned_user_name}</strong></span>
          {asset.department_name && <span className="banner-dept">· {asset.department_name}</span>}
        </div>
      )}

      {/* Tabs */}
      <div className="tabs">
        {[
          { key: 'overview', icon: 'info', label: t.asset?.overview || 'Overview' },
          { key: 'specs', icon: 'settings', label: t.asset?.details || 'Specs' },
          { key: 'transactions', icon: 'swap_horiz', label: `${t.asset?.transactions || 'Transactions'} (${transactions.length})` },
          { key: 'history', icon: 'history', label: 'Audit Trail' },
        ].map(tab => (
          <button
            key={tab.key}
            className={`tab ${activeTab === tab.key ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.key)}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 16, marginRight: 6 }}>{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="detail-grid">
        {/* Main Panel */}
        <div>
          {/* ── Tab: Overview ─────────────────────────────── */}
          {activeTab === 'overview' && (
            <div className="detail-section">
              <h3>{t.asset?.overview || 'General Info'}</h3>
              {(asset.is_personnel ? [
                { label: 'Chức vụ', value: asset.employee_position },
                { label: 'Email / O365', value: asset.employee_email, color: 'var(--primary)' },
                { label: t.asset?.department || 'Department', value: asset.department_name },
                { label: 'Ngày vào làm', value: asset.employee_start_date ? new Date(asset.employee_start_date).toLocaleDateString('vi-VN') : '—' },
                { label: 'Ngày nghỉ việc', value: asset.employee_end_date ? new Date(asset.employee_end_date).toLocaleDateString('vi-VN') : '—', color: asset.employee_end_date ? 'var(--tertiary)' : undefined },
              ] : [
                { label: t.asset?.category || 'Category', value: asset.category_name },
                { label: t.asset?.department || 'Department', value: asset.department_name },
                { label: t.asset?.assignedTo || 'Assigned To', value: asset.assigned_user_name || '—' },
                { label: t.asset?.location || 'Location', value: asset.location_name },
                {
                  label: t.asset?.startDate || 'Start Date',
                  value: asset.start_using_date ? new Date(asset.start_using_date).toLocaleDateString('vi-VN') : '—',
                },
                {
                  label: t.asset?.warranty || 'Warranty',
                  value: asset.warranty_expires ? new Date(asset.warranty_expires).toLocaleDateString('vi-VN') : '—',
                  color: asset.warranty_expires && new Date(asset.warranty_expires) < new Date() ? 'var(--tertiary)' : undefined,
                },
                {
                  label: t.asset?.purchaseCost || 'Purchase Cost',
                  value: asset.purchase_cost ? `$${Number(asset.purchase_cost).toLocaleString()}` : '—',
                  color: 'var(--primary)',
                },
              ]).map(({ label, value, color }) => (
                <div className="detail-field" key={label}>
                  <span className="detail-field-label">{label}</span>
                  <span className="detail-field-value" style={color ? { color } : {}}>{value || '—'}</span>
                </div>
              ))}
              {asset.notes && (
                <div style={{ marginTop: 16 }}>
                  <div className="detail-field-label" style={{ marginBottom: 8 }}>{t.asset?.notes || 'Notes'}</div>
                  <p style={{ fontSize: '0.875rem', lineHeight: 1.6, color: 'var(--on-surface-variant)' }}>{asset.notes}</p>
                </div>
              )}
            </div>
          )}

          {/* ── Tab: Specs ────────────────────────────────── */}
          {activeTab === 'specs' && (
            <div className="detail-section">
              <h3>{t.asset?.details || 'Technical Specs'}</h3>
              {Object.keys(details).length > 0 ? (
                Object.entries(details).map(([key, value]) => (
                  <div className="detail-field" key={key}>
                    <span className="detail-field-label">{key.replace(/_/g, ' ').toUpperCase()}</span>
                    <span className="detail-field-value mono">{String(value)}</span>
                  </div>
                ))
              ) : (
                <div className="empty-state" style={{ padding: '32px 0' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 32, color: 'var(--outline)' }}>data_object</span>
                  <p style={{ marginTop: 8 }}>{t.common?.noData || 'No data'}</p>
                </div>
              )}
            </div>
          )}

          {/* ── Tab: Transactions ─────────────────────────── */}
          {activeTab === 'transactions' && (
            <div className="detail-section">
              <h3>{t.asset?.transactions || 'Transactions'}</h3>
              {transactions.length > 0 ? (
                <div className="txn-timeline">
                  {transactions.map((txn, i) => (
                    <div key={txn.id || i} className="txn-item">
                      <div className={`txn-icon ${txn.transaction_type === 'checkout' ? 'txn-icon--out' : 'txn-icon--in'}`}>
                        <span className="material-symbols-outlined">
                          {txn.transaction_type === 'checkout' ? 'assignment_ind' : 'assignment_return'}
                        </span>
                      </div>
                      <div className="txn-body">
                        <div className="txn-header">
                          <strong>{txn.transaction_type === 'checkout' ? 'Check Out' : 'Check In'}</strong>
                          <span className="txn-date">{new Date(txn.created_at).toLocaleString('vi-VN')}</span>
                        </div>
                        <div className="txn-detail">
                          {txn.transaction_type === 'checkout' ? (
                            <>
                              <span className="material-symbols-outlined icon-xs">arrow_forward</span>
                              Giao cho <strong>{txn.to_user_name || '—'}</strong>
                              {txn.expected_return_date && (
                                <span className="txn-meta">· Trả trước {new Date(txn.expected_return_date).toLocaleDateString('vi-VN')}</span>
                              )}
                            </>
                          ) : (
                            <>
                              <span className="material-symbols-outlined icon-xs">arrow_back</span>
                              Thu hồi từ <strong>{txn.from_user_name || '—'}</strong>
                              {txn.condition && (
                                <span className={`txn-condition txn-condition--${txn.condition.toLowerCase().replace(' ', '-')}`}>
                                  {txn.condition}
                                </span>
                              )}
                            </>
                          )}
                        </div>
                        {txn.notes && <p className="txn-notes">{txn.notes}</p>}
                        <div className="txn-footer">
                          <span className="material-symbols-outlined icon-xs">manage_accounts</span>
                          Thực hiện bởi {txn.performed_by_name || 'System'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-state" style={{ padding: '32px 0' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 32, color: 'var(--outline)' }}>swap_horiz</span>
                  <p style={{ marginTop: 8 }}>{t.common?.noData || 'No data'}</p>
                  {canCheckout && (
                    <button className="btn btn-success" style={{ marginTop: 16 }} onClick={() => setShowCheckout(true)}>
                      <span className="material-symbols-outlined icon-sm">assignment_ind</span> Check Out ngay
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── Tab: Audit Trail ──────────────────────────── */}
          {activeTab === 'history' && (
            <div className="detail-section">
              <h3>Audit Trail</h3>
              {history.length > 0 ? (
                <div className="timeline">
                  {history.map((entry, i) => {
                    const actionMeta = ACTION_ICONS[entry.action] || { icon: 'info', color: 'var(--on-surface-variant)' };
                    return (
                      <div className={`timeline-item ${i === 0 ? 'highlight' : ''}`} key={entry.id || i}>
                        <div className="timeline-dot" style={{ background: actionMeta.color }}>
                          <span className="material-symbols-outlined" style={{ fontSize: 10 }}>{actionMeta.icon}</span>
                        </div>
                        <div className="timeline-content">
                          <div className="timeline-meta">
                            <span className="material-symbols-outlined" style={{ fontSize: 14 }}>person</span>
                            <span>{entry.user_name || 'System'}</span>
                            <span>·</span>
                            <span>{new Date(entry.created_at).toLocaleString('vi-VN')}</span>
                          </div>
                          <div className="timeline-text">
                            <strong style={{ color: actionMeta.color }}>{entry.action}</strong>
                            {entry.new_values && typeof entry.new_values === 'object' && Object.keys(entry.new_values).length > 0 && (
                              <div style={{ marginTop: 8, fontSize: '0.8125rem', color: 'var(--on-surface-variant)' }}>
                                {Object.entries(entry.new_values).slice(0, 5).map(([k, v]) => (
                                  <div key={k}>{k}: <span className="mono">{String(v)}</span></div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="empty-state" style={{ padding: '32px 0' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 32, color: 'var(--outline)' }}>history</span>
                  <p style={{ marginTop: 8 }}>{t.common?.noData || 'No data'}</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div>
          {/* Age Card */}
          <div className="info-card">
            <div className="info-card-header">
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>schedule</span>
              {t.asset?.depreciation ? 'Age' : 'Tuổi thiết bị'}
            </div>
            <div className="info-card-value" style={{ color: age > 5 ? 'var(--tertiary)' : age > 3 ? '#ffa726' : 'var(--primary)' }}>
              {age ? `${age} năm` : '—'}
            </div>
            <div className="info-card-sub">
              {asset.start_using_date ? `Từ ${new Date(asset.start_using_date).toLocaleDateString('vi-VN')}` : 'Chưa xác định'}
            </div>
          </div>

          {/* Warranty Card */}
          <div className="info-card">
            <div className="info-card-header">
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>verified_user</span>
              Bảo hành
            </div>
            {asset.warranty_expires ? (
              <>
                <div className="info-card-value" style={{
                  color: new Date(asset.warranty_expires) < new Date() ? 'var(--tertiary)' : 'var(--success)',
                }}>
                  {new Date(asset.warranty_expires) < new Date() ? 'Hết hạn' : 'Còn hạn'}
                </div>
                <div className="info-card-sub">{new Date(asset.warranty_expires).toLocaleDateString('vi-VN')}</div>
              </>
            ) : (
              <div className="info-card-value" style={{ fontSize: '1rem', color: 'var(--on-surface-variant)' }}>Không có</div>
            )}
          </div>

          {/* Cost Card */}
          <div className="info-card">
            <div className="info-card-header">
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>payments</span>
              Giá trị
            </div>
            <div className="info-card-value">
              {asset.purchase_cost ? `$${Number(asset.purchase_cost).toLocaleString()}` : '—'}
            </div>
            <div className="info-card-sub">Giá mua ban đầu</div>
          </div>

          {/* Transactions Summary */}
          <div className="info-card">
            <div className="info-card-header">
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>swap_horiz</span>
              Lịch sử giao nhận
            </div>
            <div className="info-card-value">{transactions.length}</div>
            <div className="info-card-sub">lần giao / thu hồi</div>
          </div>

          {asset.image_url && (
            <div className="info-card" style={{ padding: 0, overflow: 'hidden' }}>
              <img src={asset.image_url} alt={asset.name} style={{ width: '100%', height: 200, objectFit: 'cover' }} />
            </div>
          )}

          {/* ─── Depreciation Card ─────────────────────────── */}
          {(() => {
            const dep = calcDepreciation();
            if (!dep) return null;
            return (
              <div className="info-card">
                <div className="info-card-header">
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>trending_down</span>
                  Khấu hao (Straight-line)
                </div>
                {/* Progress bar */}
                <div style={{ margin: '10px 0 6px', background: 'var(--surface-container-highest)', borderRadius: 4, height: 6, overflow: 'hidden' }}>
                  <div style={{
                    width: `${dep.pctDepreciated.toFixed(1)}%`,
                    height: '100%',
                    borderRadius: 4,
                    background: dep.pctDepreciated > 80
                      ? 'linear-gradient(90deg, var(--tertiary), #ff7043)'
                      : dep.pctDepreciated > 50
                      ? 'linear-gradient(90deg, #ffa726, var(--primary))'
                      : 'linear-gradient(90deg, var(--primary), #00e5ff)',
                    transition: 'width 0.8s ease',
                  }} />
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)', marginBottom: 8 }}>
                  Đã khấu hao {dep.pctDepreciated.toFixed(0)}% sau {dep.ageYears.toFixed(1)} năm
                </div>
                {[
                  { label: 'Giá trị sổ sách', value: `$${dep.bookValue.toLocaleString(undefined, {maximumFractionDigits:0})}`, color: dep.pctDepreciated > 80 ? 'var(--tertiary)' : 'var(--primary)' },
                  { label: 'KH hàng năm', value: `$${dep.annualDep.toLocaleString(undefined, {maximumFractionDigits:0})}` },
                  { label: 'Tổng đã KH', value: `$${dep.accumulated.toLocaleString(undefined, {maximumFractionDigits:0})}` },
                ].map(({ label, value, color }) => (
                  <div key={label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', padding: '3px 0', borderBottom: '1px solid var(--surface-container-highest)' }}>
                    <span style={{ color: 'var(--on-surface-variant)' }}>{label}</span>
                    <span style={{ fontWeight: 600, color: color || 'var(--on-surface)', fontFamily: 'var(--font-mono)' }}>{value}</span>
                  </div>
                ))}
              </div>
            );
          })()}

          {/* ─── QR Code Card ────────────────────────────── */}
          <div className="info-card">
            <div className="info-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>qr_code_2</span>
                QR Code
              </span>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '2px 6px', fontSize: '0.7rem' }}
                  onClick={() => setShowQr(v => !v)}
                >
                  {showQr ? 'Thu gọn' : 'Xem'}
                </button>
                {qrData && (
                  <button
                    className="btn btn-ghost btn-sm"
                    style={{ padding: '2px 6px', fontSize: '0.7rem' }}
                    onClick={handlePrintQr}
                    title="In QR code"
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 14 }}>print</span>
                  </button>
                )}
              </div>
            </div>
            {showQr && (
              <div style={{ marginTop: 10, textAlign: 'center' }}>
                {qrData ? (
                  <>
                    <div
                      style={{ background: '#060e20', borderRadius: 8, padding: 8, display: 'inline-block' }}
                      dangerouslySetInnerHTML={{ __html: qrData.qr_svg }}
                    />
                    <div style={{ fontSize: '0.6875rem', color: 'var(--on-surface-variant)', marginTop: 6 }}>
                      {qrData.asset_tag} — scan để xem chi tiết
                    </div>
                  </>
                ) : (
                  <div style={{ color: 'var(--outline)', fontSize: '0.8rem', padding: '12px 0' }}>
                    <div className="spinner" style={{ width: 20, height: 20, margin: '0 auto 8px' }} />
                    Đang tạo QR...
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Check-out Modal ────────────────────────────────── */}
      {showCheckout && (
        <CheckoutModal
          assetId={id}
          assetName={asset.name}
          onSuccess={handleCheckoutSuccess}
          onClose={() => setShowCheckout(false)}
        />
      )}

      {/* ── Check-in Modal ─────────────────────────────────── */}
      {showCheckin && (
        <CheckinModal
          assetId={id}
          assetName={asset.name}
          assignedUserName={asset.assigned_user_name}
          onSuccess={handleCheckinSuccess}
          onClose={() => setShowCheckin(false)}
        />
      )}

      {/* ── Delete Confirmation ────────────────────────────── */}
      {showDeleteConfirm && (
        <div className="modal-overlay" onClick={() => setShowDeleteConfirm(false)}>
          <div className="modal-container" onClick={e => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <div className="modal-body" style={{ textAlign: 'center', padding: '32px' }}>
              <span className="material-symbols-outlined" style={{ fontSize: 48, color: 'var(--warning)' }}>delete_sweep</span>
              <h3 style={{ marginTop: 12 }}>Hủy thiết bị này?</h3>
              <p style={{ color: 'var(--on-surface-variant)', marginTop: 8 }}>
                Thiết bị <strong>{asset.name}</strong> ({asset.asset_tag}) sẽ được chuyển vào mục <strong>Đã hủy</strong>.
              </p>
              <p style={{ color: 'var(--on-surface-variant)', fontSize: '0.8125rem', marginTop: 8 }}>
                Toàn bộ lịch sử hoạt động sẽ được giữ nguyên để bạn có thể kiểm tra lại khi cần.
              </p>
              <div className="modal-footer" style={{ marginTop: 24 }}>
                <button className="btn btn-secondary" onClick={() => setShowDeleteConfirm(false)}>Hủy bỏ</button>
                <button className="btn btn-danger" onClick={handleDelete}>
                  <span className="material-symbols-outlined icon-sm">delete_sweep</span> Xác nhận hủy
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
