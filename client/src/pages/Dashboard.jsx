import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  PieChart, Pie, Cell, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { useAuth } from '../context/AuthContext'
import { useI18n } from '../i18n'
import api from '../api'

const CHART_COLORS = ['#4edea3', '#60a5fa', '#f472b6', '#fb923c', '#a78bfa', '#34d399', '#fbbf24']

const STATUS_COLORS = {
  Active:         '#4edea3',
  'In Storage':   '#60a5fa',
  Maintenance:    '#fbbf24',
  'Wait Scrap':   '#f87171',
  Decommissioned: '#6b7280',
  Lost:           '#ef4444',
}

// ─── Animated Stat Card ──────────────────────────────────────────────────────
function StatCard({ label, value, sub, icon, accent, trend, onClick }) {
  return (
    <div className="stat-card" style={{ position: 'relative', overflow: 'hidden', cursor: onClick ? 'pointer' : 'default' }} onClick={onClick}>
      {/* Decorative glow */}
      <div style={{
        position: 'absolute', top: -20, right: -20,
        width: 80, height: 80, borderRadius: '50%',
        background: accent || 'var(--primary)',
        opacity: 0.08, filter: 'blur(20px)',
      }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div className="stat-label">{label}</div>
          <div className="stat-value" style={{ color: accent || 'var(--on-surface)' }}>{value}</div>
          {sub && <div style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)', marginTop: 4 }}>{sub}</div>}
        </div>
        {icon && (
          <div style={{
            width: 40, height: 40, borderRadius: 10, flexShrink: 0,
            background: `${accent || 'var(--primary)'}18`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <span className="material-symbols-outlined" style={{ fontSize: 22, color: accent || 'var(--primary)' }}>{icon}</span>
          </div>
        )}
      </div>
      {trend !== undefined && (
        <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.75rem' }}>
          <span className="material-symbols-outlined" style={{ fontSize: 14, color: trend >= 0 ? '#4edea3' : '#f87171' }}>
            {trend >= 0 ? 'trending_up' : 'trending_down'}
          </span>
          <span style={{ color: trend >= 0 ? '#4edea3' : '#f87171' }}>
            {Math.abs(trend)}{t('dashboard.trendLabel')}
          </span>
        </div>
      )}
    </div>
  )
}

// ─── Alert Card ──────────────────────────────────────────────────────────────
function AlertCard({ alert }) {
  const colors = {
    warning: { bg: 'rgba(251,191,36,0.08)', border: 'rgba(251,191,36,0.2)', icon: '#fbbf24' },
    error:   { bg: 'rgba(248,113,113,0.08)', border: 'rgba(248,113,113,0.2)', icon: '#f87171' },
    info:    { bg: 'rgba(96,165,250,0.08)',  border: 'rgba(96,165,250,0.2)',  icon: '#60a5fa' },
    success: { bg: 'rgba(78,222,163,0.08)',  border: 'rgba(78,222,163,0.2)',  icon: '#4edea3' },
  }
  const c = colors[alert.type] || colors.info
  return (
    <div style={{
      display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 16px',
      background: c.bg, border: `1px solid ${c.border}`, borderRadius: 10, marginBottom: 8,
    }}>
      <div style={{
        width: 32, height: 32, borderRadius: 8, flexShrink: 0,
        background: `${c.icon}20`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <span className="material-symbols-outlined" style={{ fontSize: 18, color: c.icon }}>{alert.icon || 'info'}</span>
      </div>
      <div style={{ flex: 1, fontSize: '0.875rem', color: 'var(--on-surface)', lineHeight: 1.5 }}>
        {alert.message}
        {alert.items?.length > 0 && (
          <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {alert.items.slice(0, 4).map((item, i) => (
              <span key={i} style={{
                fontSize: '0.6875rem', padding: '2px 8px', borderRadius: 999,
                background: `${c.icon}20`, color: c.icon, fontWeight: 600,
              }}>{item}</span>
            ))}
            {alert.items.length > 4 && (
              <span style={{ fontSize: '0.6875rem', color: 'var(--on-surface-variant)' }}>
                +{alert.items.length - 4} more
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Custom Tooltip ───────────────────────────────────────────────────────────
const ChartTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div style={{
      background: '#1a2744', border: '1px solid #2a3a5e', borderRadius: 8,
      padding: '8px 12px', fontSize: '0.8125rem', color: '#dae2fd',
    }}>
      {label && <div style={{ marginBottom: 4, color: '#94a3b8' }}>{label}</div>}
      {payload.map((p, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ width: 8, height: 8, borderRadius: '50%', background: p.color || p.fill }} />
          <span>{p.name || p.dataKey}: </span>
          <strong>{typeof p.value === 'number' ? p.value.toLocaleString() : p.value}</strong>
        </div>
      ))}
    </div>
  )
}

// ─── User Dashboard ──────────────────────────────────────────────────────────
function UserDashboard({ user, t, navigate }) {
  const [assets, setAssets] = useState([])
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadData() {
      try {
        const [assetsRes, requestsRes] = await Promise.all([
          api.getAssets({ assigned_user_id: user.id }),
          api.getRequests({ limit: 10 })
        ])
        setAssets(assetsRes.data || [])
        setRequests(requestsRes.data || [])
      } catch (err) {
        console.error('Failed to load user dashboard', err)
      } finally {
        setLoading(false)
      }
    }
    loadData()
  }, [user.id])

  if (loading) return <div className="loading-center"><div className="spinner" /></div>

  return (
    <div>
      <div className="page-header">
        <div className="page-header-actions">
          <div>
            <h1>Dashboard</h1>
            <p>{t('dashboard.userSubtitle')}</p>
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => navigate('/requests')}>
            <span className="material-symbols-outlined icon-sm">add</span>
            {t('dashboard.newRequest')}
          </button>
        </div>
      </div>

      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)', marginBottom: 24 }}>
        <StatCard
          label={t('dashboard.myDevices')}
          value={assets.length}
          icon="devices"
          accent="var(--primary)"
        />
        <StatCard
          label={t('dashboard.myRequests')}
          value={requests.length}
          icon="confirmation_number"
          accent="#60a5fa"
        />
      </div>

      <div className="grid-2">
        <div className="chart-container">
          <div className="chart-title" style={{ marginBottom: 16 }}>
            <span className="material-symbols-outlined icon-sm">inventory_2</span>
            {t('dashboard.deviceList')}
          </div>
          {assets.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {assets.map(a => (
                <div key={a.id} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '12px 16px', background: 'var(--surface-container)',
                  borderRadius: 8, border: '1px solid var(--surface-container-highest)'
                }}>
                  <div>
                    <div style={{ fontWeight: 600, color: 'var(--on-surface)' }}>{a.name}</div>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--on-surface-variant)', marginTop: 4 }}>
                      <span className="mono">{a.asset_tag}</span> · {a.category_name}
                    </div>
                  </div>
                  <span className={`badge ${STATUS_COLORS[a.current_status] ? '' : 'badge-storage'}`} style={{
                    backgroundColor: STATUS_COLORS[a.current_status] ? `${STATUS_COLORS[a.current_status]}20` : undefined,
                    color: STATUS_COLORS[a.current_status] || undefined
                  }}>
                    {a.current_status}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state" style={{ padding: '32px 0' }}>
              <span className="material-symbols-outlined" style={{ fontSize: 32, opacity: 0.3 }}>devices</span>
              <p style={{ marginTop: 8 }}>{t('dashboard.noDevices')}</p>
            </div>
          )}
        </div>

        <div className="chart-container">
          <div className="chart-title" style={{ marginBottom: 16 }}>
            <span className="material-symbols-outlined icon-sm">history</span>
            {t('dashboard.recentRequests')}
          </div>
          {requests.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {requests.map(r => (
                <div key={r.id} style={{
                  padding: '12px 16px', background: 'var(--surface-container)',
                  borderRadius: 8, border: '1px solid var(--surface-container-highest)'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <div style={{ fontWeight: 600, color: 'var(--on-surface)' }}>{r.title}</div>
                    <span className="badge badge-storage">{r.status}</span>
                  </div>
                  <div style={{ fontSize: '0.8125rem', color: 'var(--on-surface-variant)' }}>
                    {r.type} · {new Date(r.created_at).toLocaleDateString(t('common.locale'))}
                  </div>
                </div>
              ))}
              <button className="btn btn-ghost btn-sm" style={{ alignSelf: 'center', marginTop: 8 }} onClick={() => navigate('/requests')}>
                {t('dashboard.viewAll')}
              </button>
            </div>
          ) : (
            <div className="empty-state" style={{ padding: '32px 0' }}>
              <span className="material-symbols-outlined" style={{ fontSize: 32, opacity: 0.3 }}>inbox</span>
              <p style={{ marginTop: 8 }}>{t('dashboard.noRequests')}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Main Dashboard ──────────────────────────────────────────────────────────
export default function Dashboard() {
  const { user } = useAuth()
  const { t } = useI18n()
  const navigate = useNavigate()
  const [stats, setStats] = useState(null)
  const [distribution, setDistribution] = useState([])
  const [alerts, setAlerts] = useState([])
  const [categoryStats, setCategoryStats] = useState([])
  const [stockAlerts, setStockAlerts] = useState([])
  const [systemStatus, setSystemStatus] = useState(null)
  const [loading, setLoading] = useState(true)
  const [lastRefresh, setLastRefresh] = useState(null)

  useEffect(() => {
    if (user?.role !== 'User') {
      loadDashboard()
    }
  }, [user])

  async function loadDashboard() {
    setLoading(true)
    try {
      const [s, d, a, c, st] = await Promise.all([
        api.getStats(),
        api.getDistribution(),
        api.getAlerts(),
        api.getCategoryStats(),
        api.getStockAlerts().catch(() => ({ data: [] })),
      ])
      setStats(s)
      setDistribution(d)
      setAlerts(a)
      setCategoryStats(c.map(cat => ({
        ...cat,
        count: parseInt(cat.count),
        total_value: parseFloat(cat.total_value) || 0,
      })))
      setStockAlerts(st?.data || [])
      setLastRefresh(new Date())

      // Load system status (non-blocking, SuperAdmin only)
      if (user?.role === 'SuperAdmin') {
        api.getSystemStatus().then(setSystemStatus).catch(() => {})
      }
    } catch (err) {
      console.error('Dashboard load error:', err)
    } finally {
      setLoading(false)
    }
  }

  // Build status distribution for pie chart from distribution data
  const totalAssets = distribution.reduce((s, d) => s + d.count, 0)
  const maxCatCount = Math.max(...categoryStats.map(c => c.count), 1)

  if (user?.role === 'User') {
    return <UserDashboard user={user} t={t} navigate={navigate} />
  }

  if (loading) return <div className="loading-center"><div className="spinner" /></div>

  return (
    <div>
      {/* ── Page Header ─────────────────────────────────────────────── */}
      <div className="page-header">
        <div className="page-header-actions">
          <div>
            <h1>{t('dashboard.title')}</h1>
            <p style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {t('dashboard.subtitle')}
              {lastRefresh && (
                <span style={{ fontSize: '0.75rem', color: 'var(--outline)' }}>
                  · {t('dashboard.lastUpdated')} {lastRefresh.toLocaleTimeString()}
                </span>
              )}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-secondary btn-sm" onClick={loadDashboard}>
              <span className="material-symbols-outlined icon-sm">refresh</span>
              {t('dashboard.refresh')}
            </button>
            {user?.role !== 'User' && (
              <button className="btn btn-primary btn-sm" onClick={() => navigate('/assets/new')}>
                <span className="material-symbols-outlined icon-sm">add</span>
                {t('dashboard.addAsset')}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Stat Cards ──────────────────────────────────────────────── */}
      {stats && (
        <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)', marginBottom: 24 }}>
          <StatCard
            label={t('dashboard.totalAssets')}
            value={stats.totalAssets?.toLocaleString()}
            icon="inventory_2"
            accent="var(--primary)"
            onClick={() => navigate('/inventory')}
          />
          <StatCard
            label={t('dashboard.totalValue')}
            value={stats.totalValue >= 1e6
              ? `$${(stats.totalValue / 1e6).toFixed(2)}M`
              : `$${(stats.totalValue || 0).toLocaleString()}`}
            icon="payments"
            accent="#60a5fa"
          />
          <StatCard
            label={t('dashboard.activeRate')}
            value={`${stats.activePercentage}%`}
            icon="check_circle"
            accent="#4edea3"
            onClick={() => navigate('/inventory', { state: { status: 'Active' } })}
          />
          <StatCard
            label={t('dashboard.needsReplacement')}
            value={stats.assetsToReplace}
            sub="Wait Scrap / EOL"
            icon="warning"
            accent={stats.assetsToReplace > 0 ? '#f87171' : '#4edea3'}
            onClick={() => navigate('/inventory', { state: { status: 'Wait Scrap' } })}
          />
        </div>
      )}

      {/* ── Charts Row ──────────────────────────────────────────────── */}
      <div className="grid-2" style={{ marginBottom: 24 }}>

        {/* Distribution Pie */}
        <div className="chart-container">
          <div className="chart-title">
            <span className="material-symbols-outlined icon-sm">donut_large</span>
            {t('dashboard.byDepartment')}
          </div>
          {distribution.length > 0 ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
              <ResponsiveContainer width="45%" height={200}>
                <PieChart>
                  <Pie
                    data={distribution}
                    dataKey="count"
                    nameKey="department"
                    cx="50%" cy="50%"
                    innerRadius={52} outerRadius={82}
                    paddingAngle={2}
                    strokeWidth={0}
                    onClick={(data) => {
                      if (data.department_id) navigate('/inventory', { state: { department_id: data.department_id } })
                    }}
                  >
                    {distribution.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} style={{ cursor: 'pointer' }} />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {distribution.map((d, i) => (
                  <div key={d.department} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: d.department_id ? 'pointer' : 'default' }} onClick={() => { if (d.department_id) navigate('/inventory', { state: { department_id: d.department_id } }) }}>
                    <div style={{
                      width: 8, height: 8, borderRadius: '50%', flexShrink: 0,
                      background: CHART_COLORS[i % CHART_COLORS.length],
                    }} />
                    <span style={{ fontSize: '0.8125rem', color: 'var(--on-surface-variant)', flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {d.department}
                    </span>
                    <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--on-surface)' }}>
                      {d.count}
                    </span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--outline)', minWidth: 32, textAlign: 'right' }}>
                      {d.percentage}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="empty-state" style={{ height: 200 }}>
              <span className="material-symbols-outlined" style={{ fontSize: 36, opacity: 0.3 }}>donut_large</span>
              <p style={{ marginTop: 8 }}>{t('dashboard.noDistData')}</p>
            </div>
          )}
        </div>

        {/* Category Bar Chart */}
        <div className="chart-container">
          <div className="chart-title">
            <span className="material-symbols-outlined icon-sm">analytics</span>
            {t('dashboard.byCategory')}
          </div>
          {categoryStats.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={categoryStats} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f2f4a" horizontal={false} />
                <XAxis type="number" stroke="#4a5568" fontSize={11} tickLine={false} />
                <YAxis type="category" dataKey="category" stroke="#4a5568" fontSize={11} width={90} tickLine={false} />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(78,222,163,0.05)' }} />
                <Bar 
                  dataKey="count" 
                  name="Số lượng" 
                  fill="#4edea3" 
                  radius={[0, 4, 4, 0]} 
                  barSize={12} 
                  onClick={(data) => {
                    if (data.category_id) navigate('/inventory', { state: { category_id: data.category_id } })
                  }}
                  style={{ cursor: 'pointer' }}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="empty-state" style={{ height: 200 }}>
              <span className="material-symbols-outlined" style={{ fontSize: 36, opacity: 0.3 }}>bar_chart</span>
              <p style={{ marginTop: 8 }}>{t('dashboard.noCatData')}</p>
            </div>
          )}
        </div>
      </div>

      {/* ── Category Breakdown + Alerts Row ─────────────────────────── */}
      <div className="grid-2" style={{ marginBottom: 24, alignItems: 'start' }}>

        {/* Category breakdown with progress bars */}
        <div className="chart-container">
          <div className="chart-title" style={{ marginBottom: 16 }}>
            <span className="material-symbols-outlined icon-sm">category</span>
            {t('dashboard.categoryDetail')}
          </div>
          {categoryStats.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {categoryStats.slice(0, 8).map((cat, i) => (
                <div key={cat.category} style={{ cursor: cat.category_id ? 'pointer' : 'default' }} onClick={() => { if (cat.category_id) navigate('/inventory', { state: { category_id: cat.category_id } }) }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 16, color: CHART_COLORS[i % CHART_COLORS.length] }}>
                        {cat.icon || 'devices'}
                      </span>
                      <span style={{ fontSize: '0.8125rem', color: 'var(--on-surface)' }}>{cat.category}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                      {cat.total_value > 0 && (
                        <span style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)' }}>
                          ${cat.total_value.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                        </span>
                      )}
                      <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: CHART_COLORS[i % CHART_COLORS.length], minWidth: 24, textAlign: 'right' }}>
                        {cat.count}
                      </span>
                    </div>
                  </div>
                  <div style={{ height: 5, background: 'var(--surface-container-highest)', borderRadius: 3, overflow: 'hidden' }}>
                    <div style={{
                      height: '100%',
                      width: `${(cat.count / maxCatCount) * 100}%`,
                      background: CHART_COLORS[i % CHART_COLORS.length],
                      borderRadius: 3,
                      transition: 'width 0.8s ease',
                    }} />
                  </div>
                </div>
              ))}
              <button
                className="btn btn-ghost btn-sm"
                style={{ marginTop: 4, alignSelf: 'flex-end' }}
                onClick={() => navigate('/inventory')}
              >
                {t('dashboard.viewInventory')}
                <span className="material-symbols-outlined icon-sm">arrow_forward</span>
              </button>
            </div>
          ) : (
            <div className="empty-state" style={{ padding: '32px 0' }}>
              <span className="material-symbols-outlined" style={{ fontSize: 32, opacity: 0.3 }}>category</span>
              <p style={{ marginTop: 8 }}>{t('dashboard.noData')}</p>
            </div>
          )}
        </div>

        {/* AI Alerts + System Status */}
        <div>
          <div className="chart-container" style={{ marginBottom: 16 }}>
            <div className="chart-title" style={{ marginBottom: 12 }}>
              <span className="material-symbols-outlined icon-sm">psychology</span>
              {t('dashboard.alerts')}
              <span style={{
                marginLeft: 'auto', fontSize: '0.6875rem', padding: '2px 8px',
                background: alerts.length > 0 ? 'rgba(248,113,113,0.15)' : 'rgba(78,222,163,0.15)',
                color: alerts.length > 0 ? '#f87171' : '#4edea3',
                borderRadius: 999, fontWeight: 600,
              }}>
                {alerts.length > 0 ? t('dashboard.alertsCount').replace('{n}', alerts.length) : t('dashboard.allNormal')}
              </span>
            </div>
            {alerts.length > 0 ? (
              alerts.map((alert, i) => <AlertCard key={i} alert={alert} />)
            ) : (
              <div style={{
                display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px',
                background: 'rgba(78,222,163,0.06)', borderRadius: 10,
                border: '1px solid rgba(78,222,163,0.15)',
              }}>
                <span className="material-symbols-outlined" style={{ color: '#4edea3' }}>check_circle</span>
                <span style={{ fontSize: '0.875rem', color: 'var(--on-surface)' }}>
                  {t('dashboard.allSystemsOk')}
                </span>
              </div>
            )}
          </div>

          {/* Low Stock Alerts (Phase A) */}
          {stockAlerts.length > 0 && (
            <div className="chart-container" style={{ marginBottom: 16 }}>
              <div className="chart-title" style={{ marginBottom: 12 }}>
                <span className="material-symbols-outlined icon-sm">inventory_2</span>
                {t('dashboard.lowStockAlerts')}
                <span style={{
                  marginLeft: 'auto', fontSize: '0.6875rem', padding: '2px 8px',
                  background: 'rgba(251,146,60,0.15)', color: '#fb923c',
                  borderRadius: 999, fontWeight: 600,
                }}>
                  {stockAlerts.length} items
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {stockAlerts.map(item => (
                  <div key={item.id} style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '8px 12px', background: 'rgba(251,146,60,0.06)',
                    border: '1px solid rgba(251,146,60,0.2)', borderRadius: 8
                  }}>
                    <div>
                      <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--on-surface)' }}>
                        {item.name}
                      </div>
                      <div style={{ fontSize: '0.6875rem', color: 'var(--on-surface-variant)', marginTop: 2 }}>
                        {item.asset_tag} · {item.location_name || 'No Location'}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#fb923c' }}>
                        {item.quantity_on_hand} {item.unit}
                      </div>
                      <div style={{ fontSize: '0.6875rem', color: 'var(--on-surface-variant)', marginTop: 2 }}>
                        Min: {item.reorder_point || item.min_stock} {item.unit}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* System Health (SuperAdmin only) */}
          {user?.role === 'SuperAdmin' && systemStatus && (
            <div className="chart-container">
              <div className="chart-title" style={{ marginBottom: 12 }}>
                <span className="material-symbols-outlined icon-sm">monitor_heart</span>
                {t('dashboard.systemHealth')}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {[
                  {
                    label: 'Database',
                    status: systemStatus.database?.connected ? 'online' : 'offline',
                    detail: systemStatus.database?.connected ? 'PostgreSQL connected' : 'Disconnected',
                  },
                  {
                    label: 'Email SMTP',
                    status: systemStatus.email?.enabled ? 'online' : 'warning',
                    detail: systemStatus.email?.enabled
                      ? `${systemStatus.email?.host || 'Configured'}`
                      : t('dashboard.notConfigured'),
                  },
                  {
                    label: 'EOL Cron Job',
                    status: systemStatus.cron?.enabled ? 'online' : 'warning',
                    detail: systemStatus.cron?.schedule || t('dashboard.cronSchedule'),
                  },
                  {
                    label: 'Uptime',
                    status: 'online',
                    detail: systemStatus.uptime
                      ? `${Math.floor(systemStatus.uptime / 3600)}h ${Math.floor((systemStatus.uptime % 3600) / 60)}m`
                      : '—',
                  },
                ].map(({ label, status, detail }) => (
                  <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid var(--surface-container-highest)' }}>
                    <div style={{
                      width: 8, height: 8, borderRadius: '50%', flexShrink: 0,
                      background: status === 'online' ? '#4edea3' : status === 'warning' ? '#fbbf24' : '#f87171',
                      boxShadow: `0 0 6px ${status === 'online' ? '#4edea3' : status === 'warning' ? '#fbbf24' : '#f87171'}80`,
                    }} />
                    <span style={{ fontSize: '0.8125rem', fontWeight: 500, color: 'var(--on-surface)', flex: 1 }}>{label}</span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)' }}>{detail}</span>
                  </div>
                ))}
                <button
                  className="btn btn-ghost btn-sm"
                  style={{ alignSelf: 'flex-end', marginTop: 4 }}
                  onClick={() => navigate('/settings')}
                >
                  <span className="material-symbols-outlined icon-sm">settings</span>
                  {t('dashboard.systemConfig')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Quick Actions ────────────────────────────────────────────── */}
      {user?.role !== 'User' && (
        <div className="chart-container">
          <div className="chart-title" style={{ marginBottom: 16 }}>
            <span className="material-symbols-outlined icon-sm">bolt</span>
            {t('dashboard.quickActions')}
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            {[
              { label: t('dashboard.addAsset'), icon: 'add_box', path: '/assets/new', color: 'var(--primary)' },
              { label: t('dashboard.viewInventory'), icon: 'inventory_2', path: '/inventory', color: '#60a5fa' },
              { label: `${t('nav.import')} Excel`, icon: 'upload_file', path: '/import', color: '#a78bfa', roles: ['SuperAdmin'] },
              { label: t('nav.reports'), icon: 'bar_chart', path: '/reports', color: '#fb923c' },
              { label: t('nav.audit'), icon: 'manage_search', path: '/audit', color: '#f472b6', roles: ['SuperAdmin'] },
              { label: t('nav.settings'), icon: 'settings', path: '/settings', color: '#34d399', roles: ['SuperAdmin'] },
            ]
              .filter(a => !a.roles || a.roles.includes(user?.role))
              .map(action => (
                <button
                  key={action.path}
                  className="btn btn-secondary"
                  style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 16px' }}
                  onClick={() => navigate(action.path)}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 20, color: action.color }}>{action.icon}</span>
                  <span style={{ fontSize: '0.875rem' }}>{action.label}</span>
                </button>
              ))}
          </div>
        </div>
      )}
    </div>
  )
}
