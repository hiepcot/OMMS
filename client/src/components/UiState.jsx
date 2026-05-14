export function LoadingState({ label }) {
  return (
    <div className="loading-center" role="status" aria-live="polite">
      <div className="spinner" />
      {label && <span style={{ marginLeft: 10, color: 'var(--text-muted)', fontSize: '0.875rem' }}>{label}</span>}
    </div>
  )
}

export function EmptyState({ icon = 'inbox', message, action }) {
  return (
    <div className="empty-state">
      <span className="material-symbols-outlined" style={{ fontSize: 48, opacity: 0.3 }}>{icon}</span>
      {message && <p style={{ marginTop: 12 }}>{message}</p>}
      {action && <div style={{ marginTop: 12 }}>{action}</div>}
    </div>
  )
}

export function ErrorState({ icon = 'error', message, action }) {
  return (
    <div className="empty-state" role="alert">
      <span className="material-symbols-outlined" style={{ fontSize: 48, opacity: 0.3, color: 'var(--tertiary)' }}>{icon}</span>
      {message && <p style={{ marginTop: 12 }}>{message}</p>}
      {action && <div style={{ marginTop: 12 }}>{action}</div>}
    </div>
  )
}
