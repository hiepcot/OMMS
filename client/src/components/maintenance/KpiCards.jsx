import { useI18n } from '../../i18n';

const kpiStyle = {
  display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
  gap: 16, marginBottom: 24
};
const cardStyle = (color) => ({
  background: 'var(--surface-1)', borderRadius: 12, padding: '20px 24px',
  borderLeft: `4px solid ${color}`, display: 'flex', flexDirection: 'column', gap: 4
});
const numStyle = { fontSize: '1.8rem', fontWeight: 700, lineHeight: 1 };
const labelStyle = { fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' };

export default function KpiCards({ stats }) {
  const { t } = useI18n();
  const wo = stats?.workOrders || {};
  const sc = stats?.schedules || {};
  const inc = stats?.incidents || {};

  const cards = [
    { label: t.maintenance?.kpiTotal || 'Total WOs', val: wo.total || 0, color: 'var(--primary)', icon: 'build' },
    { label: t.maintenance?.kpiPending || 'Pending', val: wo.pending || 0, color: 'var(--warning)', icon: 'pending' },
    { label: t.maintenance?.kpiInProgress || 'In Progress', val: wo.in_progress || 0, color: 'var(--info)', icon: 'sync' },
    { label: t.maintenance?.kpiCompleted || 'Completed', val: wo.completed || 0, color: 'var(--success)', icon: 'check_circle' },
    { label: t.maintenance?.kpiCritical || 'Critical', val: wo.critical || 0, color: 'var(--danger)', icon: 'warning' },
    { label: t.maintenance?.kpiOverdue || 'Overdue PM', val: sc.overdue || 0, color: '#ff5722', icon: 'schedule' },
    { label: t.maintenance?.kpiIncidents || 'Open Incidents', val: inc.open || 0, color: '#9c27b0', icon: 'report' },
    { label: t.maintenance?.kpiCost || 'Total Cost', val: `$${Number(wo.total_cost || 0).toLocaleString()}`, color: '#00897b', icon: 'payments' },
  ];

  return (
    <div style={kpiStyle}>
      {cards.map((c, i) => (
        <div key={i} style={cardStyle(c.color)}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ ...numStyle, color: c.color }}>{c.val}</span>
            <span className="material-symbols-outlined" style={{ fontSize: 28, color: c.color, opacity: 0.6 }}>{c.icon}</span>
          </div>
          <span style={labelStyle}>{c.label}</span>
        </div>
      ))}
    </div>
  );
}
