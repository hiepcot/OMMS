import { useState, useEffect } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, AreaChart, Area,
} from 'recharts'
import { useToast } from '../context/ToastContext'
import { useI18n } from '../i18n'
import api from '../api'

const COLORS = ['#6750A4', '#625B71', '#7D5260', '#4CAF50', '#FF9800', '#2196F3', '#E91E63', '#009688']
const STATUS_COLORS = {
  Active: '#4CAF50', Maintenance: '#FF9800', 'Wait Scrap': '#F44336',
  'In Storage': '#9E9E9E', Decommissioned: '#607D8B', Lost: '#FF5722',
}

// ── Export helpers ────────────────────────────────────────────────────────────
function toCSV(rows, headers) {
  const escape = (v) => {
    if (v === null || v === undefined) return ''
    const s = String(v)
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s
  }
  const lines = [headers.map(escape).join(',')]
  rows.forEach(row => lines.push(headers.map(h => escape(row[h])).join(',')))
  return lines.join('\n')
}
function downloadCSV(csv, filename) {
  const bom = '\uFEFF' // UTF-8 BOM for Vietnamese chars in Excel
  const blob = new Blob([bom + csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click()
  URL.revokeObjectURL(url)
}
function downloadJSON(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click()
  URL.revokeObjectURL(url)
}

// Export dropdown button component
function ExportBtn({ label, onCSV, onJSON, disabled }) {
  const [open, setOpen] = useState(false)
  return (
    <div style={{ position: 'relative' }}>
      <button
        className="btn btn-secondary btn-sm"
        onClick={() => setOpen(o => !o)}
        disabled={disabled}
        style={{ display: 'flex', alignItems: 'center', gap: 6 }}
      >
        <span className="material-symbols-outlined" style={{ fontSize: 16 }}>download</span>
        Export
        <span className="material-symbols-outlined" style={{ fontSize: 14 }}>{open ? 'expand_less' : 'expand_more'}</span>
      </button>
      {open && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 99 }} onClick={() => setOpen(false)} />
          <div style={{
            position: 'absolute', top: '110%', right: 0, zIndex: 100,
            background: 'var(--surface-container-high)', border: '1px solid var(--border)',
            borderRadius: 10, boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
            minWidth: 160, overflow: 'hidden',
          }}>
            <button className="dropdown-item" onClick={() => { onCSV(); setOpen(false) }}
              style={{ width: '100%', textAlign: 'left', padding: '10px 14px', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: 8, color: 'var(--on-surface)' }}>
              <span className="material-symbols-outlined" style={{ fontSize: 16, color: '#4edea3' }}>table_view</span>
              Export CSV
            </button>
            <button className="dropdown-item" onClick={() => { onJSON(); setOpen(false) }}
              style={{ width: '100%', textAlign: 'left', padding: '10px 14px', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: 8, color: 'var(--on-surface)', borderTop: '1px solid var(--border)' }}>
              <span className="material-symbols-outlined" style={{ fontSize: 16, color: '#fbbf24' }}>data_object</span>
              Export Excel
            </button>
          </div>
        </>
      )}
    </div>
  )
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div style={{
      background: 'var(--surface-container-high)', border: '1px solid var(--surface-container-highest)',
      borderRadius: 10, padding: '10px 14px', boxShadow: '0 4px 20px rgba(0,0,0,0.3)', fontSize: '0.8125rem',
    }}>
      <div style={{ fontWeight: 600, marginBottom: 6, color: 'var(--on-surface)' }}>{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color || 'var(--primary)', display: 'flex', gap: 8 }}>
          <span>{p.name}:</span>
          <strong>{typeof p.value === 'number' && p.name?.includes('cost') ? `$${p.value.toLocaleString()}` : p.value.toLocaleString()}</strong>
        </div>
      ))}
    </div>
  )
}

function SummaryCard({ icon, label, value, sub, color = 'var(--primary)' }) {
  return (
    <div className="stat-card" style={{ textAlign: 'left' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <div style={{ width: 36, height: 36, borderRadius: 10, background: color + '22', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <span className="material-symbols-outlined" style={{ fontSize: 20, color }}>{icon}</span>
        </div>
        <span className="stat-label">{label}</span>
      </div>
      <div className="stat-value" style={{ color, fontSize: '1.75rem' }}>{value}</div>
      {sub && <div className="stat-label" style={{ marginTop: 4 }}>{sub}</div>}
    </div>
  )
}

export default function Reports() {
  const { showToast } = useToast()
  const { t, lang } = useI18n()
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [data, setData] = useState({ byDept: [], byStatus: [], byCategory: [], eolForecast: [], costSummary: [] })
  const [filters, setFilters] = useState({ date_from:'', date_to:'', department_id:'', location_id:'', status:'' })
  const [departments, setDepartments] = useState([])
  const [locations, setLocations] = useState([])
  const [schedules, setSchedules] = useState([])
  const [scheduleForm, setScheduleForm] = useState({ name:'', report_type:'all', format:'csv', frequency:'weekly', recipients:'' })

  useEffect(() => { loadRefData(); loadSchedules() }, [])
  useEffect(() => { loadAll() }, [filters])

  async function loadRefData() {
    try {
      const [dept, loc] = await Promise.all([api.getDepartments(), api.getLocations()])
      setDepartments(Array.isArray(dept) ? dept : (dept.data || []))
      setLocations(Array.isArray(loc) ? loc : (loc.data || []))
    } catch {}
  }

  async function loadSchedules() {
    try {
      const res = await api.getReportSchedules()
      setSchedules(res.data || [])
    } catch {}
  }

  async function loadAll() {
    setLoading(true)
    try {
      const [dept, status, cat, eol, cost] = await Promise.all([
        api.getReportByDepartment(filters).catch(() => ({ data: [] })),
        api.getReportByStatus(filters).catch(() => ({ data: [] })),
        api.getReportByCategory(filters).catch(() => ({ data: [] })),
        api.getEolForecast(filters).catch(() => ({ data: [] })),
        api.getCostSummary(filters).catch(() => ({ data: [] })),
      ])
      setData({
        byDept: dept.data || [], byStatus: status.data || [],
        byCategory: cat.data || [], eolForecast: eol.data || [], costSummary: cost.data || [],
      })
    } catch { showToast(t.errors?.loadFailed || 'Failed to load reports', 'error') }
    finally { setLoading(false) }
  }

  // ── Export all reports as one combined CSV bundle ─────────────────────────
  async function exportAll(format = 'csv') {
    setExporting(true)
    try {
      const stamp = new Date().toISOString().slice(0, 10)
      if (format === 'json') {
        downloadJSON({
          exported_at: new Date().toISOString(),
          summary: { totalAssets, activeAssets, totalValue, eolNext3 },
          by_department: data.byDept,
          by_status: data.byStatus,
          by_category: data.byCategory,
          eol_forecast: data.eolForecast,
          cost_summary: data.costSummary,
        }, `report-all-${stamp}.json`)
        showToast('✅ Đã export toàn bộ dữ liệu (JSON)', 'success')
        return
      }
      // CSV — export each section then join
      const sections = [
        `=== BÁO CÁO TỔNG HỢP — ${stamp} ===\n`,
        `\n[1] ASSETS THEO PHÒNG BAN\n` + toCSV(data.byDept, ['department', 'total']),
        `\n[2] ASSETS THEO TRẠNG THÁI\n` + toCSV(data.byStatus, ['status', 'total']),
        `\n[3] ASSETS THEO DANH MỤC\n` + toCSV(data.byCategory, ['category', 'total', 'active_count', 'maintenance_count']),
        `\n[4] DỰ BÁO HẾT HẠN BẢO HÀNH (12 tháng)\n` + toCSV(data.eolForecast, ['month', 'count']),
        `\n[5] TỔNG HỢP CHI PHÍ THEO PHÒNG BAN\n` + toCSV(data.costSummary, ['department', 'asset_count', 'total_cost', 'avg_cost', 'active_value']),
      ]
      downloadCSV(sections.join('\n'), `report-all-${stamp}.csv`)
      showToast('✅ Đã export toàn bộ báo cáo (CSV)', 'success')
    } catch (err) { showToast('❌ ' + err.message, 'error') }
    finally { setExporting(false) }
  }

  async function exportServer(reportType = 'all', format = 'csv') {
    setExporting(true)
    try {
      await api.exportReports({ ...filters, report_type: reportType, format })
      showToast(t.common?.exportSuccess?.replace('{format}', format.toUpperCase()) || 'Exported', 'success')
    } catch (err) { showToast(err.message, 'error') }
    finally { setExporting(false) }
  }

  async function createSchedule(e) {
    e.preventDefault()
    try {
      await api.createReportSchedule({ ...scheduleForm, filters })
      setScheduleForm({ name:'', report_type:'all', format:'csv', frequency:'weekly', recipients:'' })
      await loadSchedules()
      showToast(t.common?.success || 'Action successful', 'success')
    } catch(err) { showToast(err.message, 'error') }
  }

  async function toggleSchedule(schedule) {
    try {
      await api.updateReportSchedule(schedule.id, { is_active: !schedule.is_active })
      await loadSchedules()
    } catch(err) { showToast(err.message, 'error') }
  }

  async function sendScheduleNow(id) {
    try {
      await api.sendReportScheduleNow(id)
      await loadSchedules()
      showToast('Report sent', 'success')
    } catch(err) { showToast(err.message, 'error') }
  }

  // Per-section exports
  const exports = {
    byDept:      { csv: () => { downloadCSV(toCSV(data.byDept, ['department','total']), 'report-by-department.csv'); showToast('Exported','success') }, json: () => { downloadJSON(data.byDept,'report-by-department.json'); showToast('Exported','success') } },
    byStatus:    { csv: () => { downloadCSV(toCSV(data.byStatus, ['status','total']), 'report-by-status.csv'); showToast('Exported','success') }, json: () => { downloadJSON(data.byStatus,'report-by-status.json'); showToast('Exported','success') } },
    byCategory:  { csv: () => { downloadCSV(toCSV(data.byCategory, ['category','total','active_count','maintenance_count']), 'report-by-category.csv'); showToast('Exported','success') }, json: () => { downloadJSON(data.byCategory,'report-by-category.json'); showToast('Exported','success') } },
    eol:         { csv: () => { downloadCSV(toCSV(data.eolForecast, ['month','count']), 'report-eol-forecast.csv'); showToast('Exported','success') }, json: () => { downloadJSON(data.eolForecast,'report-eol-forecast.json'); showToast('Exported','success') } },
    cost:        { csv: () => { downloadCSV(toCSV(data.costSummary, ['department','asset_count','total_cost','avg_cost','active_value']), 'report-cost-summary.csv'); showToast('Exported','success') }, json: () => { downloadJSON(data.costSummary,'report-cost-summary.json'); showToast('Exported','success') } },
  }

  const totalAssets  = data.byStatus.reduce((s, r) => s + Number(r.total), 0)
  const activeAssets = data.byStatus.find(r => r.status === 'Active')?.total || 0
  const totalValue   = data.costSummary.reduce((s, r) => s + (r.total_cost || 0), 0)
  const eolNext3     = data.eolForecast.slice(0, 3).reduce((s, r) => s + r.count, 0)
  const eolFormatted = data.eolForecast.map(r => ({
    ...r, monthLabel: new Date(r.month + '-01').toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { month: 'short', year: '2-digit' }),
  }))

  if (loading) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 400, gap: 16 }}>
      <div className="spinner" style={{ width: 40, height: 40 }} />
      <p style={{ color: 'var(--on-surface-variant)' }}>{t.common.loading}</p>
    </div>
  )

  return (
    <div>
      {/* Header */}
      <div className="page-header">
        <div className="page-header-actions">
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <img src="/logomasscot.png" alt="MASCOT WORKWEAR" style={{ height: 52, width: 'auto', objectFit: 'contain', borderRadius: 6, flexShrink: 0 }} />
            <div>
              <h1>{t.reports.title}</h1>
              <p>{t.reports.subtitle}</p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-secondary btn-sm" onClick={loadAll}>
              <span className="material-symbols-outlined icon-sm">refresh</span>
              {t.common.refresh || 'Refresh'}
            </button>
            {/* Export All button */}
            <ExportBtn
              label="Export All"
              disabled={exporting || loading}
              onCSV={() => exportServer('all', 'csv')}
              onJSON={() => exportServer('all', 'xlsx')}
            />
          </div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(150px, 1fr))', gap:12, alignItems:'end' }}>
          <div className="form-group" style={{ marginBottom:0 }}>
            <label className="form-label">{t('reports.filterFrom')}</label>
            <input type="date" className="form-input" value={filters.date_from} onChange={e => setFilters({...filters, date_from:e.target.value})} />
          </div>
          <div className="form-group" style={{ marginBottom:0 }}>
            <label className="form-label">{t('reports.filterTo')}</label>
            <input type="date" className="form-input" value={filters.date_to} onChange={e => setFilters({...filters, date_to:e.target.value})} />
          </div>
          <div className="form-group" style={{ marginBottom:0 }}>
            <label className="form-label">{t.reports.dept}</label>
            <select className="form-select" value={filters.department_id} onChange={e => setFilters({...filters, department_id:e.target.value})}>
              <option value="">{t('reports.filterAll')}</option>
              {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="form-group" style={{ marginBottom:0 }}>
            <label className="form-label">{t('reports.filterLocation')}</label>
            <select className="form-select" value={filters.location_id} onChange={e => setFilters({...filters, location_id:e.target.value})}>
              <option value="">{t('reports.filterAll')}</option>
              {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </div>
          <div className="form-group" style={{ marginBottom:0 }}>
            <label className="form-label">{t('reports.filterStatus')}</label>
            <select className="form-select" value={filters.status} onChange={e => setFilters({...filters, status:e.target.value})}>
              <option value="">{t('reports.filterAll')}</option>
              {Object.keys(STATUS_COLORS).map(s => <option key={s} value={s}>{t.status?.[s] || s}</option>)}
            </select>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={() => setFilters({ date_from:'', date_to:'', department_id:'', location_id:'', status:'' })}>
            <span className="material-symbols-outlined icon-sm">filter_alt_off</span>
            {t.common.clear}
          </button>
        </div>
      </div>

      {/* Summary Metrics */}
      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)', marginBottom: 32 }}>
        <SummaryCard icon="devices"       label={t.reports.totalAssets}  value={totalAssets.toLocaleString()}             sub={t.reports.managed}       color="var(--primary)" />
        <SummaryCard icon="check_circle"  label={t.reports.activeAssets} value={activeAssets.toLocaleString()}            sub={`${totalAssets ? Math.round(activeAssets / totalAssets * 100) : 0}% ${t.reports.ofTotal}`} color="#4CAF50" />
        <SummaryCard icon="payments"      label={t.reports.totalValue}   value={`$${(totalValue / 1000).toFixed(0)}K`}   sub={t.reports.initialCost}   color="#FF9800" />
        <SummaryCard icon="warning"       label={t.reports.eolNext3}     value={eolNext3}                                 sub={t.reports.needsAttention} color={eolNext3 > 0 ? '#F44336' : '#4CAF50'} />
      </div>

      <div className="report-card" style={{ marginBottom: 20 }}>
        <div className="report-card-header">
          <div style={{ display:'flex', alignItems:'center', gap:8 }}>
            <span className="material-symbols-outlined" style={{ color:'var(--primary)' }}>schedule_send</span>
            <h3>{t('reports.schedDelivery')}</h3>
          </div>
        </div>
        <form onSubmit={createSchedule} style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(150px, 1fr))', gap:10, alignItems:'end', marginBottom:14 }}>
          <div className="form-group" style={{ marginBottom:0 }}>
            <label className="form-label">{t('reports.schedName')}</label>
            <input className="form-input" required value={scheduleForm.name} onChange={e => setScheduleForm({...scheduleForm, name:e.target.value})} />
          </div>
          <div className="form-group" style={{ marginBottom:0 }}>
            <label className="form-label">{t('reports.schedReport')}</label>
            <select className="form-select" value={scheduleForm.report_type} onChange={e => setScheduleForm({...scheduleForm, report_type:e.target.value})}>
              <option value="all">{t('reports.filterAll')}</option>
              <option value="assets">{t('nav.assets')}</option>
              <option value="licenses">{t('nav.licenses')}</option>
              <option value="maintenance">{t('nav.maintenance')}</option>
            </select>
          </div>
          <div className="form-group" style={{ marginBottom:0 }}>
            <label className="form-label">{t('reports.schedFormat')}</label>
            <select className="form-select" value={scheduleForm.format} onChange={e => setScheduleForm({...scheduleForm, format:e.target.value})}>
              <option value="csv">CSV</option>
              <option value="xlsx">Excel</option>
            </select>
          </div>
          <div className="form-group" style={{ marginBottom:0 }}>
            <label className="form-label">{t('reports.schedFrequency')}</label>
            <select className="form-select" value={scheduleForm.frequency} onChange={e => setScheduleForm({...scheduleForm, frequency:e.target.value})}>
              <option value="daily">{t('reports.schedDaily')}</option>
              <option value="weekly">{t('reports.schedWeekly')}</option>
              <option value="monthly">{t('reports.schedMonthly')}</option>
            </select>
          </div>
          <div className="form-group" style={{ marginBottom:0 }}>
            <label className="form-label">{t('reports.schedRecipients')}</label>
            <input className="form-input" required placeholder="it@example.com, manager@example.com" value={scheduleForm.recipients} onChange={e => setScheduleForm({...scheduleForm, recipients:e.target.value})} />
          </div>
          <button className="btn btn-primary btn-sm" type="submit">
            <span className="material-symbols-outlined icon-sm">add</span>
            {t('common.create')}
          </button>
        </form>
        {schedules.length > 0 && (
          <div style={{ display:'grid', gap:8 }}>
            {schedules.map(schedule => (
              <div key={schedule.id} style={{ display:'grid', gridTemplateColumns:'minmax(160px,1fr) 120px 120px 110px 150px auto', gap:10, alignItems:'center', padding:'8px 0', borderTop:'1px solid var(--border)' }}>
                <strong>{schedule.name}</strong>
                <span>{schedule.report_type}</span>
                <span>{schedule.frequency}</span>
                <span>{schedule.format?.toUpperCase()}</span>
                <span style={{ color:'var(--text-muted)', fontSize:'0.8rem' }}>{schedule.next_run_at ? new Date(schedule.next_run_at).toLocaleString() : '-'}</span>
                <div style={{ display:'flex', gap:6, justifyContent:'flex-end' }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => sendScheduleNow(schedule.id)} title="Send now">
                    <span className="material-symbols-outlined icon-sm">send</span>
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={() => toggleSchedule(schedule)} title={schedule.is_active ? 'Pause' : 'Activate'}>
                    <span className="material-symbols-outlined icon-sm">{schedule.is_active ? 'pause' : 'play_arrow'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Charts Row 1 */}
      <div className="reports-grid">
        {/* Assets by Department */}
        <div className="report-card">
          <div className="report-card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="material-symbols-outlined" style={{ color: 'var(--primary)' }}>domain</span>
              <h3>{t.reports.byDept}</h3>
            </div>
            <ExportBtn onCSV={exports.byDept.csv} onJSON={exports.byDept.json} disabled={!data.byDept.length} />
          </div>
          {data.byDept.length === 0 ? <div className="chart-empty">{t.reports.noData}</div> : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={data.byDept} margin={{ top: 5, right: 10, left: -10, bottom: 60 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--surface-container-highest)" />
                <XAxis dataKey="department" tick={{ fill: 'var(--on-surface-variant)', fontSize: 11 }} angle={-35} textAnchor="end" interval={0} />
                <YAxis tick={{ fill: 'var(--on-surface-variant)', fontSize: 11 }} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="total" name={t.inventory?.assets || 'Assets'} fill="var(--primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Assets by Status */}
        <div className="report-card">
          <div className="report-card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="material-symbols-outlined" style={{ color: '#FF9800' }}>donut_large</span>
              <h3>{t.reports.byStatus}</h3>
            </div>
            <ExportBtn onCSV={exports.byStatus.csv} onJSON={exports.byStatus.json} disabled={!data.byStatus.length} />
          </div>
          {data.byStatus.length === 0 ? <div className="chart-empty">{t.reports.noData}</div> : (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={data.byStatus} dataKey="total" nameKey="status" cx="50%" cy="45%" outerRadius={90} innerRadius={45} paddingAngle={2}>
                  {data.byStatus.map((entry, i) => (
                    <Cell key={entry.status} fill={STATUS_COLORS[entry.status] || COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(val, name) => [val.toLocaleString(), t.status?.[name] || name]} />
                <Legend iconType="circle" iconSize={8} formatter={(val) => <span style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)' }}>{t.status?.[val] || val}</span>} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="reports-grid" style={{ marginTop: 20 }}>
        {/* EOL Forecast */}
        <div className="report-card">
          <div className="report-card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="material-symbols-outlined" style={{ color: '#F44336' }}>event_busy</span>
              <h3>{t.reports.eolForecast}</h3>
            </div>
            <ExportBtn onCSV={exports.eol.csv} onJSON={exports.eol.json} disabled={!data.eolForecast.length} />
          </div>
          {eolFormatted.every(r => r.count === 0) ? (
            <div className="chart-empty">
              <span className="material-symbols-outlined" style={{ fontSize: 32, color: '#4CAF50' }}>verified</span>
              <p>{t.reports.noEol}</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={eolFormatted} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="eolGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F44336" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#F44336" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--surface-container-highest)" />
                <XAxis dataKey="monthLabel" tick={{ fill: 'var(--on-surface-variant)', fontSize: 11 }} />
                <YAxis tick={{ fill: 'var(--on-surface-variant)', fontSize: 11 }} allowDecimals={false} />
                <Tooltip content={<CustomTooltip />} />
                <Area type="monotone" dataKey="count" name="Assets" stroke="#F44336" fill="url(#eolGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Category Breakdown */}
        <div className="report-card">
          <div className="report-card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="material-symbols-outlined" style={{ color: '#9C27B0' }}>category</span>
              <h3>{t.reports.byCategory}</h3>
            </div>
            <ExportBtn onCSV={exports.byCategory.csv} onJSON={exports.byCategory.json} disabled={!data.byCategory.length} />
          </div>
          {data.byCategory.length === 0 ? <div className="chart-empty">{t.reports.noData}</div> : (
            <div className="category-breakdown">
              {data.byCategory.map((cat, i) => {
                const pct = totalAssets ? Math.round(Number(cat.total) / totalAssets * 100) : 0
                return (
                  <div key={cat.category} className="cat-row">
                    <div className="cat-info">
                      <span className="material-symbols-outlined icon-sm" style={{ color: COLORS[i % COLORS.length] }}>{cat.icon || 'devices'}</span>
                      <span className="cat-name">{cat.category || t.reports.unclassified}</span>
                    </div>
                    <div className="cat-bar-wrap">
                      <div className="cat-bar">
                        <div className="cat-bar-fill" style={{ width: `${pct}%`, background: COLORS[i % COLORS.length] }} />
                      </div>
                      <span className="cat-count">{Number(cat.total).toLocaleString()}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Cost Summary Table */}
      {data.costSummary.length > 0 && (
        <div className="report-card" style={{ marginTop: 20 }}>
          <div className="report-card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="material-symbols-outlined" style={{ color: '#FF9800' }}>payments</span>
              <h3>{t.reports.costSummary}</h3>
            </div>
            <ExportBtn onCSV={exports.cost.csv} onJSON={exports.cost.json} disabled={!data.costSummary.length} />
          </div>
          <div className="data-table-wrapper" style={{ marginTop: 0, border: 'none' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t.reports.dept}</th>
                  <th style={{ textAlign: 'right' }}>{t.reports.assetCount}</th>
                  <th style={{ textAlign: 'right' }}>{t.reports.totalValue}</th>
                  <th style={{ textAlign: 'right' }}>{t.reports.avgValue}</th>
                  <th style={{ textAlign: 'right' }}>{t.reports.activeValue}</th>
                </tr>
              </thead>
              <tbody>
                {data.costSummary.map(row => (
                  <tr key={row.department}>
                    <td style={{ fontWeight: 500 }}>{row.department || t.reports.unknown}</td>
                    <td style={{ textAlign: 'right' }}>{row.asset_count.toLocaleString()}</td>
                    <td style={{ textAlign: 'right', color: 'var(--primary)', fontWeight: 600 }}>${row.total_cost.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                    <td style={{ textAlign: 'right', color: 'var(--on-surface-variant)' }}>${row.avg_cost.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                    <td style={{ textAlign: 'right', color: '#4CAF50' }}>${row.active_value.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                  </tr>
                ))}
                <tr style={{ borderTop: '2px solid var(--surface-container-highest)', fontWeight: 700 }}>
                  <td>{t.reports.total}</td>
                  <td style={{ textAlign: 'right' }}>{totalAssets.toLocaleString()}</td>
                  <td style={{ textAlign: 'right', color: 'var(--primary)' }}>${totalValue.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                  <td style={{ textAlign: 'right' }}>—</td>
                  <td style={{ textAlign: 'right', color: '#4CAF50' }}>${data.costSummary.reduce((s, r) => s + r.active_value, 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
