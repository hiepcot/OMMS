import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '../i18n'
import api from '../api'

export default function ImportWizard() {
  const navigate = useNavigate()
  const { t } = useI18n()
  const [step, setStep] = useState(1)
  const [file, setFile] = useState(null)
  const [uploadResult, setUploadResult] = useState(null)
  const [selectedSheet, setSelectedSheet] = useState(null)
  const [categories, setCategories] = useState([])
  const [selectedCategory, setSelectedCategory] = useState('')
  const [categoryType, setCategoryType] = useState('')
  const [columnMapping, setColumnMapping] = useState({})
  const [preview, setPreview] = useState(null)
  const [commitResult, setCommitResult] = useState(null)
  const [loading, setLoading] = useState(false)

  const TARGET_FIELDS = [
    '', 'name', 'employee_email', 'employee_position', 'employee_start_date', 'model', 'cpu', 'ram', 'year', 'serial_number',
    'ip_address', 'ssid', 'mac_address', 'poe_ports', 'firmware',
    'imei', 'phone_number', 'nvr', 'channel', 'user', 'department',
    'status', 'location', 'start_year', 'using_yr', 'notes',
    'item_type', 'unit', 'quantity_on_hand', 'min_stock', 'reorder_point',
  ]

  useEffect(() => {
    api.getCategories().then(setCategories).catch(console.error)
  }, [])

  function generateSmartMapping(headers) {
    const mapping = {};
    const smartDict = {
      'name': ['tên', 'name', 'thiết bị', 'tài sản', 'ap name', 'device', 'item', 'product', 'sản phẩm', 'host', 'hostname', 'máy tính', 'laptop', 'họ tên', 'nhân viên', 'employee'],
      'employee_email': ['email', 'thư điện tử', 'tài khoản', 'account'],
      'employee_position': ['chức vụ', 'position', 'chức danh', 'role', 'title', 'công việc'],
      'employee_start_date': ['ngày vào', 'ngày tham gia', 'start date', 'vào làm', 'join date', 'bắt đầu làm'],
      'model': ['model', 'mã máy', 'loại', 'dòng', 'kiểu', 'chủng loại', 'version', 'loại thiết bị'],
      'cpu': ['cpu', 'chip', 'vi xử lý', 'processor', 'core'],
      'ram': ['ram', 'bộ nhớ trong', 'memory', 'dung lượng ram'],
      'year': ['năm', 'year', 'sản xuất', 'mfg', 'đời máy'],
      'serial_number': ['serial', 's/n', 'số sê ri', 'số sê-ri', 'seri', 'sn', 'service tag', 'imei', 'mã vạch'],
      'ip_address': ['ip', 'địa chỉ ip', 'ip address', 'địa chỉ mạng'],
      'ssid': ['ssid', 'tên mạng', 'wifi', 'mạng'],
      'mac_address': ['mac', 'địa chỉ mac', 'mac address', 'phần cứng', 'địa chỉ vật lý'],
      'poe_ports': ['poe', 'cổng poe', 'ports', 'số cổng'],
      'firmware': ['firmware', 'phiên bản', 'os', 'hệ điều hành'],
      'phone_number': ['sđt', 'số điện thoại', 'phone', 'sim', 'số đt'],
      'nvr': ['nvr', 'đầu ghi', 'camera'],
      'channel': ['kênh', 'channel', 'số kênh'],
      'department': ['phòng', 'ban', 'bộ phận', 'department', 'khoa', 'đơn vị', 'phân xưởng', 'chuyền'],
      'user': ['người sử dụng', 'user', 'sử dụng', 'cán bộ', 'chủ', 'owner', 'phụ trách', 'quản lý'],
      'status': ['trạng thái', 'tình trạng', 'status', 'hiện trạng', 'điều kiện'],
      'location': ['vị trí', 'chỗ', 'địa điểm', 'location', 'khu vực', 'tầng', 'kho', 'phòng máy'],
      'start_year': ['ngày mua', 'mua từ', 'purchase', 'nhập'],
      'using_yr': ['thâm niên', 'năm sử dụng', 'using yr', 'tuổi thọ', 'khấu hao'],
      'notes': ['ghi chú', 'note', 'mô tả', 'description', 'chi tiết', 'thông tin thêm', 'remark'],
      'item_type': ['loại mặt hàng', 'item type', 'kiểu', 'chủng loại vật tư'],
      'unit': ['đơn vị', 'unit', 'đv tính', 'uom'],
      'quantity_on_hand': ['số lượng', 'tồn kho', 'quantity', 'on hand', 'qty'],
      'min_stock': ['tồn tối thiểu', 'min stock', 'mức tối thiểu'],
      'reorder_point': ['điểm đặt hàng', 'reorder point', 'ngưỡng đặt hàng']
    };

    headers.forEach(h => {
      const lower = h.toLowerCase().trim();
      const clean = lower.replace(/\s+/g, '_');
      
      if (TARGET_FIELDS.includes(clean)) {
        mapping[h] = clean;
      } else {
        let matched = '';
        for (const [field, keywords] of Object.entries(smartDict)) {
          if (keywords.some(k => lower.includes(k) || clean.includes(k.replace(/\s+/g, '_')))) {
            matched = field;
            break;
          }
        }
        mapping[h] = matched;
      }
    });
    return mapping;
  }

  // Step 1: Upload
  async function handleUpload(e) {
    const f = e.target.files?.[0]
    if (!f) return
    setFile(f)
    setLoading(true)
    try {
      const result = await api.uploadFile(f)
      setUploadResult(result)
      if (result.sheets?.length > 0) {
        setSelectedSheet(result.sheets[0])
        setColumnMapping(generateSmartMapping(result.sheets[0].headers))
      }
      setStep(2)
    } catch (err) {
      alert('Upload failed: ' + err.message)
    } finally {
      setLoading(false)
    }
  }

  function handleSheetSelect(sheetName) {
    const sheet = uploadResult.sheets.find(s => s.name === sheetName)
    setSelectedSheet(sheet)
    setColumnMapping(generateSmartMapping(sheet.headers))
  }

  // Step 2: Preview
  async function handlePreview() {
    setLoading(true)
    try {
      const result = await api.previewImport({
        sessionId: uploadResult.sessionId,
        sheetName: selectedSheet.name,
        columnMapping,
        categoryId: selectedCategory,
        categoryType
      })
      setPreview(result)
      setStep(3)
    } catch (err) {
      alert('Preview failed: ' + err.message)
    } finally {
      setLoading(false)
    }
  }

  // Step 3: Commit
  async function handleCommit() {
    setLoading(true)
    try {
      const result = await api.commitImport({
        sessionId: uploadResult.sessionId,
        sheetName: selectedSheet.name,
        columnMapping,
        categoryId: selectedCategory,
        categoryType
      })
      setCommitResult(result)
    } catch (err) {
      alert('Import failed: ' + err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <div className="page-header">
        <div className="page-header-actions" style={{ width: '100%' }}>
          <div>
            <h1>{t.import.title}</h1>
            <p>{t.import.subtitle}</p>
          </div>
          <button className="btn btn-secondary" onClick={() => window.location.href = api.getImportTemplate()}>
            <span className="material-symbols-outlined">download</span> Download Template
          </button>
        </div>
      </div>

      {/* Stepper */}
      <div className="stepper">
        <div className={`step ${step >= 1 ? 'active' : ''} ${step > 1 ? 'completed' : ''}`}>
          <div className="step-number">{step > 1 ? '✓' : '1'}</div>
          <span className="step-label">{t.import.upload}</span>
        </div>
        <div className={`step-line ${step > 1 ? 'completed' : ''}`} />
        <div className={`step ${step >= 2 ? 'active' : ''} ${step > 2 ? 'completed' : ''}`}>
          <div className="step-number">{step > 2 ? '✓' : '2'}</div>
          <span className="step-label">{t.import.mapColumns}</span>
        </div>
        <div className={`step-line ${step > 2 ? 'completed' : ''}`} />
        <div className={`step ${step >= 3 ? 'active' : ''}`}>
          <div className="step-number">3</div>
          <span className="step-label">{t.import.importDB}</span>
        </div>
      </div>

      {/* Step 1: Upload */}
      {step === 1 && (
        <div className="card" style={{ maxWidth: 600, margin: '0 auto' }}>
          <label className="upload-zone" style={{ display: 'block' }}>
            <span className="material-symbols-outlined" style={{ fontSize: 48, color: 'var(--outline)', display: 'block', marginBottom: 16 }}>
              cloud_upload
            </span>
            <p style={{ fontSize: '1.125rem', fontWeight: 600, marginBottom: 8 }}>
              {file ? file.name : t.import.dropHere}
            </p>
            <p style={{ fontSize: '0.875rem', color: 'var(--on-surface-variant)' }}>
              {t.import.supports}
            </p>
            <input type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }}
              onChange={handleUpload} />
          </label>
          {loading && <div className="loading-center" style={{ padding: 24 }}><div className="spinner" /></div>}
        </div>
      )}

      {/* Step 2: Map Columns */}
      {step === 2 && selectedSheet && (
        <div>
          {/* Sheet tabs & Category selector */}
          <div style={{ display: 'flex', gap: 16, marginBottom: 24, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: 8 }}>
              {uploadResult.sheets.map(sh => (
                <button key={sh.name}
                  className={`chip ${sh.name === selectedSheet.name ? 'active' : ''}`}
                  onClick={() => handleSheetSelect(sh.name)}>
                  {sh.name} ({sh.rowCount} rows)
                </button>
              ))}
            </div>

            <select className="form-select" style={{ width: 'auto', minWidth: 200 }}
              value={selectedCategory}
              onChange={e => {
                setSelectedCategory(e.target.value)
                const cat = categories.find(c => c.id === e.target.value)
                setCategoryType(cat?.name || '')
              }}>
              <option value="">{t.import.targetCategory}</option>
              {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>

          {/* Mapping Grid */}
          <div className="grid-2" style={{ alignItems: 'start' }}>
            <div className="card">
              <div className="chart-title" style={{ marginBottom: 16 }}>
                <span className="material-symbols-outlined icon-sm">swap_horiz</span>
                Source → Destination
              </div>
              <div style={{ fontSize: '0.8125rem', color: 'var(--on-surface-variant)', marginBottom: 16, padding: '8px 12px', background: 'var(--surface-container-low)', borderRadius: 'var(--radius-md)' }}>
                File: <strong style={{ color: 'var(--on-surface)' }}>{uploadResult.filename}</strong>
              </div>
              <table className="mapping-table">
                <thead>
                  <tr>
                    <th>{t.import.source}</th>
                    <th>→</th>
                    <th>{t.import.target}</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedSheet.headers.map(header => (
                    <tr key={header}>
                      <td>
                        <span className="mono" style={{ fontSize: '0.8125rem' }}>{header}</span>
                      </td>
                      <td style={{ textAlign: 'center', color: 'var(--primary)' }}>→</td>
                      <td>
                        <select className="form-select" style={{ padding: '6px 10px', fontSize: '0.8125rem' }}
                          value={columnMapping[header] || ''}
                          onChange={e => setColumnMapping(m => ({ ...m, [header]: e.target.value }))}>
                          {TARGET_FIELDS.map(f => (
                            <option key={f} value={f}>{f || t.import.skip}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Live Preview */}
            <div className="card">
              <div className="chart-title" style={{ marginBottom: 16 }}>
                <span className="material-symbols-outlined icon-sm">visibility</span>
                Live Data Preview
              </div>
              {selectedSheet.sampleRows?.length > 0 ? (
                <div style={{ overflowX: 'auto' }}>
                  <table className="data-table" style={{ fontSize: '0.75rem' }}>
                    <thead>
                      <tr>
                        {selectedSheet.headers.map(h => <th key={h}>{h}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {selectedSheet.sampleRows.map((row, i) => (
                        <tr key={i}>
                          {selectedSheet.headers.map(h => (
                            <td key={h}>{row[h] || ''}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p style={{ color: 'var(--outline)', fontSize: '0.875rem' }}>No preview data available</p>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 24 }}>
            <button className="btn btn-secondary" onClick={() => setStep(1)}>{t.import.back}</button>
            <button className="btn btn-primary" onClick={handlePreview} disabled={!selectedCategory || loading}>
              {loading ? t.import.validating : t.import.validate}
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Import */}
      {step === 3 && (
        <div>
          {!commitResult ? (
            <div className="card" style={{ maxWidth: 600, margin: '0 auto' }}>
              <div className="chart-title" style={{ marginBottom: 24 }}>
                <span className="material-symbols-outlined icon-sm">fact_check</span>
                Validation Results
              </div>

              <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginBottom: 24 }}>
                <div style={{ textAlign: 'center' }}>
                  <div className="label-md" style={{ marginBottom: 4 }}>Total</div>
                  <div className="display-sm">{preview?.total}</div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div className="label-md" style={{ marginBottom: 4 }}>Valid</div>
                  <div className="display-sm" style={{ color: 'var(--primary)' }}>{preview?.valid}</div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div className="label-md" style={{ marginBottom: 4 }}>Failed</div>
                  <div className="display-sm" style={{ color: preview?.failed > 0 ? 'var(--tertiary)' : 'var(--on-surface-variant)' }}>
                    {preview?.failed}
                  </div>
                </div>
              </div>

              {preview?.failed > 0 && preview?.failedPreview?.length > 0 && (
                <div style={{ marginBottom: 24 }}>
                  <div className="label-md" style={{ marginBottom: 8, color: 'var(--tertiary)' }}>Failed Rows Preview</div>
                  {preview.failedPreview.slice(0, 3).map((f, i) => (
                    <div key={i} className="alert-card" style={{ background: 'rgba(255, 120, 134, 0.06)' }}>
                      <div className="alert-icon warning">
                        <span className="material-symbols-outlined icon-sm">error</span>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.8125rem', fontWeight: 600 }}>Row {f.rowNumber}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--tertiary)' }}>
                          {f.errors.join(', ')}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
                <button className="btn btn-secondary" onClick={() => setStep(2)}>{t.import.back}</button>
                <button className="btn btn-primary btn-lg" onClick={handleCommit} disabled={loading || preview?.valid === 0}>
                  {loading ? t.import.importing : `${t.import.importRecords} ${preview?.valid}`}
                </button>
              </div>
            </div>
          ) : (
            <div className="card" style={{ maxWidth: 600, margin: '0 auto', textAlign: 'center' }}>
              <span className="material-symbols-outlined" style={{
                fontSize: 64, color: 'var(--primary)', display: 'block', marginBottom: 16,
              }}>
                check_circle
              </span>
              <h2 className="headline-md" style={{ marginBottom: 8 }}>{t.import.complete}</h2>
              <p style={{ color: 'var(--on-surface-variant)', marginBottom: 24 }}>
                {commitResult.imported} records successfully imported. {commitResult.failed} rows failed.
              </p>

              {commitResult.failedRowsUrl && (
                <a href={commitResult.failedRowsUrl} className="btn btn-secondary btn-sm"
                  style={{ marginBottom: 16, display: 'inline-flex' }} download>
                  <span className="material-symbols-outlined icon-sm">download</span>
                  {t.import.failedRowsDownload}
                </a>
              )}

              <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginTop: 16 }}>
                <button className="btn btn-secondary" onClick={() => { setStep(1); setCommitResult(null); setPreview(null); }}>
                  {t.import.importMore}
                </button>
                <button className="btn btn-primary" onClick={() => navigate('/inventory')}>
                  {t.import.viewInventory}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
