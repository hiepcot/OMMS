import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell, PieChart, Pie, Legend,
} from 'recharts'
import { useToast } from '../context/ToastContext'
import { useAuth } from '../context/AuthContext'
import { useI18n } from '../i18n'
import api from '../api'

const SCORE_COLOR = (s) => s >= 0.9 ? '#f87171' : s >= 0.7 ? '#fbbf24' : s >= 0.5 ? '#60a5fa' : '#4edea3'
const PRIORITY_COLOR = { High:'#f87171', Critical:'#f87171', Medium:'#fbbf24', Low:'#4edea3' }
const DEPT_COLORS = ['#6750A4','#625B71','#4CAF50','#FF9800','#2196F3','#E91E63','#009688','#FF5722']

function ScoreBar({ score }) {
  const pct = Math.round(score * 100)
  const color = SCORE_COLOR(score)
  return (
    <div style={{ display:'flex', alignItems:'center', gap:8 }}>
      <div style={{ flex:1, height:8, borderRadius:4, background:'var(--surface-2)', overflow:'hidden' }}>
        <div style={{ width:`${pct}%`, height:'100%', borderRadius:4, background:color, transition:'width 600ms ease' }} />
      </div>
      <span style={{ fontSize:'0.78rem', fontWeight:700, color, minWidth:34, textAlign:'right' }}>{pct}%</span>
    </div>
  )
}

function StatCard({ icon, label, value, sub, color='var(--primary)', glass=false }) {
  return (
    <div className="stat-card" style={glass ? { background:'rgba(255,255,255,0.04)', backdropFilter:'blur(12px)', border:'1px solid rgba(255,255,255,0.08)' } : {}}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
        <div>
          <div className="stat-label">{label}</div>
          <div className="stat-value" style={{ color, fontSize:'1.6rem', marginTop:4 }}>{value}</div>
          {sub && <div style={{ fontSize:'0.75rem', color:'var(--text-muted)', marginTop:4 }}>{sub}</div>}
        </div>
        <span className="material-symbols-outlined" style={{ fontSize:32, color, opacity:0.6 }}>{icon}</span>
      </div>
    </div>
  )
}

function fmtCurrency(n) {
  if (!n) return '$0'
  if (n >= 1_000_000) return `$${(n/1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `$${(n/1_000).toFixed(0)}K`
  return `$${n.toLocaleString()}`
}

function toCSV(rows, t) {
  const headers = [
    t('budget.assetName'), t('inventory.fields.tag'), t('inventory.fields.dept'),
    t('inventory.fields.factory'), t('budget.replaceScore'), t('budget.reason'),
    t('budget.age'), t('budget.repairCount'), t('budget.estCost'), t('budget.priority')
  ]
  const lines = [headers.join(',')]
  rows.forEach(a => lines.push([
    `"${a.name||''}"`, a.asset_tag||'', `"${a.department_name||''}"`, `"${a.factory_name||''}"`,
    `${Math.round((a.replacement_score||0)*100)}%`,
    `"${a.replacement_reason||''}"`, `${(a.age_score||0)*100|0}%`,
    a.repair_count_12m||0, a.estimated_cost||0, a.priority||''
  ].join(',')))
  return '\uFEFF' + lines.join('\n')
}

export default function Budget() {
  const { showToast } = useToast()
  const { user }      = useAuth()
  const { t }         = useI18n()
  const navigate      = useNavigate()

  const [loading,   setLoading]   = useState(true)
  const [saving,    setSaving]    = useState(false)
  const [threshold, setThreshold] = useState(0.5)
  const [data,      setData]      = useState({ candidates:[], stats:{}, byDept:[], byFactory:[] })
  const [selected,  setSelected]  = useState(new Set()) // selected asset IDs for budget
  const [editCost,  setEditCost]  = useState({})        // { [assetId]: newCost }
  const [forecasts, setForecasts] = useState([])
  const [activeTab, setActiveTab] = useState('analyze') // analyze | history
  const [filterDept, setFilterDept] = useState('')
  const [sortBy, setSortBy]      = useState('score')

  useEffect(() => { load() }, [threshold])
  useEffect(() => { if (activeTab==='history') loadForecasts() }, [activeTab])

  async function load() {
    setLoading(true)
    try {
      const res = await api.getBudgetAnalysis(threshold)
      setData(res)
      // Pre-select all critical (>= 90%)
      const critical = res.candidates.filter(a => a.replacement_score >= 0.9).map(a => a.id)
      setSelected(new Set(critical))
    } catch (err) { showToast('❌ ' + err.message, 'error') }
    finally { setLoading(false) }
  }
  async function loadForecasts() {
    try { setForecasts(await api.getBudgetForecasts()) } catch {}
  }

  const candidates = [...data.candidates]
    .filter(a => !filterDept || a.department_name === filterDept)
    .sort((a,b) => {
      if (sortBy==='score')  return b.replacement_score - a.replacement_score
      if (sortBy==='cost')   return (b.estimated_cost||0) - (a.estimated_cost||0)
      if (sortBy==='repair') return b.repair_count_12m - a.repair_count_12m
      return 0
    })

  const depts = [...new Set(data.candidates.map(a=>a.department_name).filter(Boolean))]

  const selectedItems = data.candidates.filter(a => selected.has(a.id))
  const totalSelected = selectedItems.reduce((s,a) => s + (editCost[a.id] ?? parseFloat(a.estimated_cost||0)), 0)

  function toggleAll() {
    if (selected.size === candidates.length) setSelected(new Set())
    else setSelected(new Set(candidates.map(a=>a.id)))
  }
  function toggleOne(id) {
    setSelected(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  }

  async function handleSave() {
    if (!selectedItems.length) { showToast('Chọn ít nhất 1 thiết bị', 'error'); return }
    setSaving(true)
    try {
      const items = selectedItems.map(a => ({
        ...a, estimated_cost: editCost[a.id] ?? a.estimated_cost,
      }))
      const res = await api.generateBudget({
        fiscal_year: new Date().getFullYear() + 1,
        items,
        notes: `Tạo bởi ${user?.name} ngày ${new Date().toLocaleDateString('vi-VN')}`,
      })
      showToast(`✅ Đã lưu kịch bản ngân sách ${res.forecast.fiscal_year} — ${res.itemCount} thiết bị`, 'success')
      setActiveTab('history')
    } catch (err) { showToast('❌ ' + err.message, 'error') }
    finally { setSaving(false) }
  }

  function exportCSV() {
    const rows = selectedItems.length ? selectedItems : candidates
    const csv = toCSV(rows, t)
    const blob = new Blob([csv], { type:'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `budget-proposal-${new Date().getFullYear()+1}.csv`
    a.click()
    showToast(t('common.exportSuccess').replace('{format}', 'CSV'), 'success')
  }

  const tabStyle = (id) => ({
    padding:'8px 20px', borderRadius:8, border:'none', cursor:'pointer', fontWeight:600, fontSize:'0.85rem',
    background: activeTab===id ? 'var(--primary)' : 'var(--surface-2)',
    color:      activeTab===id ? 'var(--on-primary)' : 'var(--on-surface-variant)',
    transition:'all 150ms',
  })

  return (
    <div>
      {/* ── Header ── */}
      <div className="page-header">
        <div className="page-header-actions">
          <div>
            <h1>💰 Ngân sách & Dự báo thay thế</h1>
            <h1 style={{ fontSize:'2rem', fontWeight:800, background:'linear-gradient(to right, var(--primary), var(--tertiary))', WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent' }}>
              {t('budget.title')}
            </h1>
            <p style={{ color:'var(--on-surface-variant)', marginTop:4, fontSize:'0.95rem' }}>{t('budget.subtitle')}</p>
          </div>
          <div style={{ display:'flex', gap:10 }}>
            <button className="btn btn-outline" onClick={() => {
              const csv = toCSV(candidates, t)
              const blob = new Blob([csv], { type:'text/csv;charset=utf-8;' })
              const url = URL.createObjectURL(blob)
              const link = document.createElement('a')
              link.href = url
              link.setAttribute('download', `budget_${new Date().toISOString().slice(0,10)}.csv`)
              link.click()
            }}>
              <span className="material-symbols-outlined">download</span>
              {t('common.export')}
            </button>
            <button className="btn btn-primary" style={{ background:'var(--primary)' }} disabled={saving || selected.size===0} onClick={handleSave}>
              {saving ? t('common.saving') : `🚀 ${t('budget.saveForecast')}`}
            </button>
          </div>
        </div>

        <div style={{ display:'flex', gap:12, marginTop:24 }}>
          <button style={tabStyle('analyze')} onClick={()=>setActiveTab('analyze')}>
            <span className="material-symbols-outlined" style={{ fontSize:18 }}>analytics</span>
            {t('budget.analyzeTab')}
          </button>
          <button style={tabStyle('history')} onClick={()=>setActiveTab('history')}>
            <span className="material-symbols-outlined" style={{ fontSize:18 }}>history</span>
            {t('budget.historyTab')}
          </button>
        </div>
      </div>

      {activeTab==='analyze' && (
        <div>
          <div className="stats-grid" style={{ gridTemplateColumns:'repeat(4,1fr)', marginBottom:32, gap:20 }}>
            <StatCard icon="inventory_2" label={t('budget.totalCandidates')} value={data.stats.total || 0} sub={t('budget.aboveThreshold')} color="var(--primary)" glass />
            <StatCard icon="priority_high" label={t('budget.criticalAssets')} value={data.stats.critical || 0} sub={t('budget.urgentSub')} color="#f87171" glass />
            <StatCard icon="payments" label={t('budget.estBudget')} value={fmtCurrency(totalSelected)} sub={`${selected.size} ${t('budget.selected')}`} color="#fbbf24" glass />
            <StatCard icon="query_stats" label={t('budget.avgHealth')} value={`${Math.round(data.stats.avgScore*100 || 0)}%`} sub={t('budget.systemHealth')} color="#4edea3" glass />
          </div>

          <div style={{ display:'flex', gap:12, marginBottom:20, flexWrap:'wrap', alignItems:'center', background:'var(--surface-1)', padding:'12px 16px', borderRadius:10, border:'1px solid var(--border)' }}>
            <div style={{ display:'flex', alignItems:'center', gap:10, flex:1, minWidth:280 }}>
              <span style={{ fontSize:'0.82rem', color:'var(--text-muted)', whiteSpace:'nowrap' }}>{t('budget.threshold')}:</span>
              <input type="range" min={0} max={100} value={Math.round(threshold*100)}
                onChange={e=>setThreshold(e.target.value/100)}
                style={{ flex:1, accentColor:'var(--primary)' }} />
              <span style={{ fontWeight:700, fontSize:'0.9rem', color:'var(--primary)', minWidth:42 }}>≥ {Math.round(threshold*100)}%</span>
            </div>
            <select className="form-select" style={{ width:'auto', minWidth:160 }} value={filterDept} onChange={e=>setFilterDept(e.target.value)}>
              <option value="">{t('budget.allDepts')}</option>
              {depts.map(d=><option key={d} value={d}>{d}</option>)}
            </select>
            <select className="form-select" style={{ width:'auto', minWidth:140 }} value={sortBy} onChange={e=>setSortBy(e.target.value)}>
              <option value="score">{t('budget.sortByScore')}</option>
              <option value="cost">{t('budget.sortByCost')}</option>
              <option value="repair">{t('budget.sortByRepair')}</option>
            </select>
          </div>

          {/* Charts */}
          {(data.byDept.length > 0 || data.byFactory.length > 0) && (
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:20 }}>
              <div className="report-card">
                <div className="report-card-header">
                  <span className="material-symbols-outlined" style={{ color:'var(--primary)' }}>domain</span>
                  <h3>{t('budget.deptBudget')}</h3>
                </div>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={data.byDept.slice(0,8)} margin={{ top:5, right:10, left:-10, bottom:60 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--surface-container-highest)" />
                    <XAxis dataKey="department" tick={{ fill:'var(--on-surface-variant)', fontSize:11 }} angle={-35} textAnchor="end" interval={0} />
                    <YAxis tick={{ fill:'var(--on-surface-variant)', fontSize:10 }} tickFormatter={v=>fmtCurrency(v)} />
                    <Tooltip formatter={(v)=>[fmtCurrency(v), t('budget.estBudget')]} />
                    <Bar dataKey="budget" radius={[4,4,0,0]}>
                      {data.byDept.map((_, i) => <Cell key={i} fill={DEPT_COLORS[i % DEPT_COLORS.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="report-card">
                <div className="report-card-header">
                  <span className="material-symbols-outlined" style={{ color:'#fbbf24' }}>factory</span>
                  <h3>{t('budget.factoryBudget')}</h3>
                </div>
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie data={data.byFactory} dataKey="budget" nameKey="factory" cx="50%" cy="45%" outerRadius={80} innerRadius={40} paddingAngle={3}>
                      {data.byFactory.map((_, i) => <Cell key={i} fill={DEPT_COLORS[i % DEPT_COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v)=>[fmtCurrency(v), t('budget.estBudget')]} />
                    <Legend iconType="circle" iconSize={8} formatter={(v)=><span style={{ fontSize:'0.75rem', color:'var(--on-surface-variant)' }}>{v}</span>} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Candidates Table */}
          {loading ? (
            <div className="loading-center"><div className="spinner" /></div>
          ) : candidates.length === 0 ? (
            <div style={{ textAlign:'center', padding:'60px 0', color:'var(--text-muted)' }}>
              <span className="material-symbols-outlined" style={{ fontSize:48, display:'block', opacity:0.3 }}>verified</span>
              <p style={{ marginTop:12 }}>{t('budget.noCandidates')} {Math.round(threshold*100)}%</p>
              <button className="btn btn-secondary btn-sm" style={{ marginTop:12 }} onClick={()=>setThreshold(0.3)}>{t('budget.reduceThreshold')}</button>
            </div>
          ) : (
            <div className="data-table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width:40 }}>
                      <input type="checkbox" checked={candidates.length>0 && selected.size===candidates.length} onChange={toggleAll} />
                    </th>
                    <th>{t('budget.assetName')}</th>
                    <th>{t('inventory.fields.dept')}</th>
                    <th style={{ minWidth:140 }}>{t('budget.replaceScore')}</th>
                    <th>{t('budget.reason')}</th>
                    <th style={{ textAlign:'right' }}>{t('budget.repairCountShort')}</th>
                    <th style={{ minWidth:140, textAlign:'right' }}>{t('budget.estCost')}</th>
                    <th>{t('budget.priority')}</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {candidates.map(a => {
                    const cost = editCost[a.id] ?? parseFloat(a.estimated_cost||0)
                    const isEditing = editCost[a.id] !== undefined
                    return (
                      <tr key={a.id} style={{ opacity: selected.has(a.id) ? 1 : 0.65 }}>
                        <td><input type="checkbox" checked={selected.has(a.id)} onChange={()=>toggleOne(a.id)} /></td>
                        <td>
                          <div style={{ fontWeight:600, fontSize:'0.88rem' }}>{a.name}</div>
                          <div style={{ fontSize:'0.72rem', color:'var(--text-muted)' }} className="mono">{a.asset_tag}</div>
                        </td>
                        <td style={{ fontSize:'0.82rem' }}>{a.department_name||'—'}</td>
                        <td><ScoreBar score={a.replacement_score} /></td>
                        <td>
                          <div style={{ fontSize:'0.78rem', color:'var(--on-surface-variant)', maxWidth:240, lineHeight:1.5 }}>
                            {a.replacement_reason}
                          </div>
                          <div style={{ display:'flex', gap:4, marginTop:4, flexWrap:'wrap' }}>
                            {a.age_score >= 0.8 && <span style={{ fontSize:'0.65rem', padding:'1px 6px', borderRadius:4, background:'rgba(248,113,113,0.1)', color:'#f87171' }}>{t('budget.tags.old')}</span>}
                            {a.repair_count_12m >= 3 && <span style={{ fontSize:'0.65rem', padding:'1px 6px', borderRadius:4, background:'rgba(251,191,36,0.1)', color:'#fbbf24' }}>{t('budget.tags.repair')}</span>}
                            {(a.priority==='High'||a.priority==='Critical') && <span style={{ fontSize:'0.65rem', padding:'1px 6px', borderRadius:4, background:'rgba(248,113,113,0.1)', color:'#f87171' }}>{t('budget.tags.critical')}</span>}
                          </div>
                        </td>
                        <td style={{ textAlign:'right', fontSize:'0.85rem' }}>
                          {a.repair_count_12m > 0
                            ? <span style={{ color: a.repair_count_12m>=5?'#f87171':a.repair_count_12m>=3?'#fbbf24':'var(--on-surface)', fontWeight:600 }}>{a.repair_count_12m}×</span>
                            : <span style={{ color:'var(--outline)' }}>—</span>}
                        </td>
                        <td style={{ textAlign:'right' }}>
                          {/* Inline edit cost */}
                          <div style={{ display:'flex', alignItems:'center', justifyContent:'flex-end', gap:4 }}>
                            {isEditing ? (
                              <>
                                <input
                                  type="number" min={0} step={100}
                                  value={editCost[a.id]}
                                  onChange={e=>setEditCost(ec=>({...ec,[a.id]:parseFloat(e.target.value)||0}))}
                                  style={{ width:100, padding:'4px 8px', borderRadius:6, border:'1px solid var(--primary)', background:'var(--surface-2)', color:'var(--on-surface)', fontSize:'0.82rem', textAlign:'right' }}
                                />
                                <button className="btn btn-ghost btn-sm" onClick={()=>setEditCost(ec=>{const n={...ec};delete n[a.id];return n})} title="Hủy">✕</button>
                              </>
                            ) : (
                              <>
                                <span style={{ fontWeight:600, color:'var(--primary)' }}>{fmtCurrency(cost)}</span>
                                <button className="btn btn-ghost btn-sm" onClick={()=>setEditCost(ec=>({...ec,[a.id]:cost}))} title="Sửa chi phí">
                                  <span className="material-symbols-outlined" style={{ fontSize:14 }}>edit</span>
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                        <td>
                          <span style={{ fontSize:'0.72rem', padding:'2px 8px', borderRadius:4, background:`${PRIORITY_COLOR[a.priority]||'#6b7280'}15`, color:PRIORITY_COLOR[a.priority]||'#6b7280', fontWeight:600 }}>
                            {a.priority||'Medium'}
                          </span>
                        </td>
                        <td>
                          <button className="btn btn-ghost btn-sm" title="Xem lịch sử sửa chữa" onClick={()=>navigate(`/assets/${a.id}`)}>
                            <span className="material-symbols-outlined" style={{ fontSize:16 }}>open_in_new</span>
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

      {/* ── HISTORY TAB ── */}
      {activeTab==='history' && (
        <div>
          {forecasts.length === 0 ? (
            <div style={{ textAlign:'center', padding:'60px 0', color:'var(--text-muted)' }}>
              <span className="material-symbols-outlined" style={{ fontSize:48, display:'block', opacity:0.3 }}>history</span>
              <p style={{ marginTop:12 }}>Chưa có kịch bản ngân sách nào được lưu</p>
              <button className="btn btn-primary btn-sm" style={{ marginTop:12 }} onClick={()=>setActiveTab('analyze')}>← Về phân tích</button>
            </div>
          ) : (
            <div className="data-table-wrapper">
              <table className="data-table">
                <thead><tr>
                  <th>{t('budget.fiscalYear')}</th>
                  <th style={{ textAlign:'right' }}>{t('budget.itemCount')}</th>
                  <th style={{ textAlign:'right' }}>{t('budget.estBudget')}</th>
                  <th>{t('inventory.fields.status')}</th>
                  <th>{t('employee.createdBy')}</th>
                  <th>{t('inventory.fields.date')}</th>
                  <th style={{ textAlign:'right' }}>{t('common.actions')}</th>
                </tr></thead>
                <tbody>
                  {forecasts.map(f=>(
                    <tr key={f.id}>
                      <td style={{ fontWeight:700, fontSize:'1rem' }}>FY {f.fiscal_year}</td>
                      <td style={{ textAlign:'right' }}>{f.item_count}</td>
                      <td style={{ textAlign:'right', color:'var(--primary)', fontWeight:700 }}>{fmtCurrency(f.total_estimated_budget)}</td>
                      <td>
                        <span style={{
                          fontSize:'0.75rem', padding:'3px 10px', borderRadius:999, fontWeight:600,
                          background: f.status==='approved'?'rgba(78,222,163,0.15)':f.status==='rejected'?'rgba(248,113,113,0.15)':'rgba(251,191,36,0.15)',
                          color:      f.status==='approved'?'#4edea3':f.status==='rejected'?'#f87171':'#fbbf24',
                        }}>
                          {f.status==='approved'?`✅ ${t('budget.status.approved')}`:f.status==='rejected'?`❌ ${t('budget.status.rejected')}`:`📝 ${t('budget.status.draft')}`}
                        </span>
                      </td>
                      <td style={{ fontSize:'0.82rem' }}>{f.created_by_name||'—'}</td>
                      <td style={{ fontSize:'0.8rem', color:'var(--text-muted)' }}>{new Date(f.created_at).toLocaleDateString(t('common.locale')||'en-US')}</td>
                      <td style={{ textAlign:'right' }}>
                        {f.status==='draft' && user?.role!=='SuperUser' && (
                          <div style={{ display:'flex', gap:4, justifyContent:'flex-end' }}>
                            <button className="btn btn-ghost btn-sm" style={{ color:'#4edea3' }} onClick={async()=>{ await api.updateForecastStatus(f.id,'approved'); showToast('✅ Đã phê duyệt','success'); loadForecasts() }}>
                              <span className="material-symbols-outlined" style={{ fontSize:16 }}>check</span>
                            </button>
                            <button className="btn btn-ghost btn-sm" style={{ color:'#f87171' }} onClick={async()=>{ await api.updateForecastStatus(f.id,'rejected'); showToast('Đã từ chối','success'); loadForecasts() }}>
                              <span className="material-symbols-outlined" style={{ fontSize:16 }}>close</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
