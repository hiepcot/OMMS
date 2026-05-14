const DOMAIN_META = {
  employee: { icon: 'badge', color: '#60a5fa', label: 'Employee' },
  user: { icon: 'manage_accounts', color: '#a78bfa', label: 'User Account' },
  item: { icon: 'category', color: '#fbbf24', label: 'Item' },
  asset: { icon: 'devices', color: '#4edea3', label: 'Asset' },
  assignment: { icon: 'assignment_ind', color: '#fb7185', label: 'Assignment' },
  software: { icon: 'deployed_code', color: '#38bdf8', label: 'Software' },
  entitlement: { icon: 'verified_user', color: '#c084fc', label: 'Entitlement' },
  stock: { icon: 'inventory_2', color: '#f97316', label: 'Stock Item' },
  service: { icon: 'room_service', color: '#94a3b8', label: 'Service' },
}

export function DomainBadge({ type, label, title }) {
  const meta = DOMAIN_META[type] || DOMAIN_META.item

  return (
    <span
      title={title || meta.label}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        borderRadius: 999,
        border: `1px solid ${meta.color}35`,
        background: `${meta.color}14`,
        color: meta.color,
        fontSize: '0.7rem',
        fontWeight: 700,
        lineHeight: 1,
        padding: '4px 9px',
        whiteSpace: 'nowrap',
      }}
    >
      <span className="material-symbols-outlined" style={{ fontSize: 13 }}>{meta.icon}</span>
      {label || meta.label}
    </span>
  )
}

export function itemTypeToDomain(type) {
  if (type === 'asset') return 'asset'
  if (type === 'software') return 'software'
  if (type === 'service') return 'service'
  return 'stock'
}
