import { useState, useRef, useEffect } from 'react';

/**
 * AssetCombobox — Searchable asset picker with fuzzy-match dropdown
 * Props:
 *   assets     : array of { id, name, asset_tag, category, status }
 *   value      : selected asset id (string)
 *   onChange   : (id, assetObj) => void
 *   placeholder: string
 *   required   : bool
 */
export default function AssetCombobox({ assets = [], value, onChange, placeholder = '-- Search asset --', required = false }) {
  const [query, setQuery] = useState('');
  const [open, setOpen]   = useState(false);
  const ref               = useRef(null);

  // Derive display label from current value
  const selected = assets.find(a => a.id === value);
  const displayValue = selected ? `[${selected.asset_tag}] ${selected.name}` : '';

  // When external value changes (e.g. edit mode pre-fill), reset query
  useEffect(() => {
    if (selected && !query) setQuery('');
  }, [value]);

  // Click outside → close
  useEffect(() => {
    function handleClick(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // Fuzzy filter: match name OR asset_tag, case-insensitive
  const filtered = query.trim().length === 0 ? assets.slice(0, 50) : (() => {
    const q = query.toLowerCase();
    return assets
      .filter(a =>
        (a.name || '').toLowerCase().includes(q) ||
        (a.asset_tag || '').toLowerCase().includes(q) ||
        (a.category || '').toLowerCase().includes(q)
      )
      .slice(0, 80);
  })();

  function handleSelect(asset) {
    onChange(asset.id, asset);
    setQuery('');
    setOpen(false);
  }

  function handleInputChange(e) {
    setQuery(e.target.value);
    if (!open) setOpen(true);
    if (!e.target.value) onChange('', null); // clear selection when input cleared
  }

  function handleFocus() {
    setOpen(true);
  }

  // Highlight matching substring in text
  function highlight(text, q = '') {
    const safeText = text || '';
    if (!q.trim()) return safeText;
    const idx = safeText.toLowerCase().indexOf(q.toLowerCase());
    if (idx === -1) return safeText;
    return (
      <>
        {safeText.slice(0, idx)}
        <mark style={{ background: 'var(--primary)', color: '#fff', borderRadius: 2, padding: '0 2px' }}>
          {safeText.slice(idx, idx + q.length)}
        </mark>
        {safeText.slice(idx + q.length)}
      </>
    );
  }

  const statusDot = (status) => {
    const colors = { Active: '#4edea3', 'In Storage': '#60a5fa', Maintenance: '#fbbf24', Decommissioned: '#6b7280', Lost: '#f87171' };
    return <span style={{ width: 7, height: 7, borderRadius: '50%', background: colors[status] || '#6b7280', display: 'inline-block', flexShrink: 0, marginTop: 2 }} />;
  };

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      {/* Hidden native input for form validation */}
      <input type="hidden" value={value || ''} required={required} />

      {/* Text input */}
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <span className="material-symbols-outlined" style={{
          position: 'absolute', left: 10, fontSize: 18, color: 'var(--text-muted)', pointerEvents: 'none'
        }}>search</span>
        <input
          type="text"
          className="form-input"
          style={{ paddingLeft: 36, paddingRight: selected ? 36 : 12 }}
          placeholder={selected ? displayValue : placeholder}
          value={query}
          onChange={handleInputChange}
          onFocus={handleFocus}
          autoComplete="off"
        />
        {selected && !query && (
          <div style={{
            position: 'absolute', left: 36, right: 36, pointerEvents: 'none',
            fontSize: '0.9rem', color: 'var(--on-surface)', overflow: 'hidden',
            textOverflow: 'ellipsis', whiteSpace: 'nowrap'
          }}>
            <span style={{ color: 'var(--primary)', fontWeight: 600, marginRight: 6 }}>[{selected.asset_tag}]</span>
            {selected.name}
          </div>
        )}
        {(selected || query) && (
          <button type="button" style={{
            position: 'absolute', right: 6, width: 26, height: 26,
            background: 'var(--surface-2)', border: 'none', borderRadius: '50%',
            cursor: 'pointer', color: 'var(--on-surface-variant)', display: 'flex',
            alignItems: 'center', justifyContent: 'center', transition: 'all 0.15s ease'
          }} 
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--danger)'; e.currentTarget.style.color = '#fff'; }}
          onMouseLeave={e => { e.currentTarget.style.background = 'var(--surface-2)'; e.currentTarget.style.color = 'var(--on-surface-variant)'; }}
          onClick={() => { onChange('', null); setQuery(''); setOpen(false); }}>
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>close</span>
          </button>
        )}
      </div>

      {/* Dropdown */}
      {open && (
        <>
          {/* Invisible backdrop to capture outside clicks properly */}
          <div style={{
            position: 'fixed', inset: 0, zIndex: 1998,
            background: 'rgba(0,0,0,0.3)',
            backdropFilter: 'blur(3px)',
          }} onClick={() => setOpen(false)} />

          {/* Dropdown panel */}
          <div style={{
            position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 1999,
            background: 'var(--surface-1)', 
            border: '1px solid var(--primary)',
            borderRadius: 12, 
            boxShadow: '0 16px 48px rgba(0,0,0,0.5), 0 0 0 1px rgba(78,222,163,0.1)',
            maxHeight: 320, overflowY: 'auto', marginTop: 6,
          }}>
          {/* Count indicator */}
          <div style={{
            padding: '6px 12px', fontSize: '0.72rem', color: 'var(--text-muted)',
            borderBottom: '1px solid var(--border)', background: 'var(--surface-2)'
          }}>
            {filtered.length === 0 ? 'No results' : `${filtered.length} result${filtered.length > 1 ? 's' : ''}${filtered.length === 80 ? ' (type to narrow down)' : ''}`}
          </div>

          {filtered.map(asset => (
            <div
              key={asset.id}
              onClick={() => handleSelect(asset)}
              style={{
                display: 'flex', alignItems: 'center', gap: 10,
                padding: '9px 14px', cursor: 'pointer',
                borderBottom: '1px solid var(--border)',
                background: asset.id === value ? 'var(--primary-container)' : 'transparent',
                transition: 'background 0.1s',
              }}
              onMouseEnter={e => { if (asset.id !== value) e.currentTarget.style.background = 'var(--surface-2)'; }}
              onMouseLeave={e => { if (asset.id !== value) e.currentTarget.style.background = 'transparent'; }}
            >
              {statusDot(asset.status)}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.78rem', color: 'var(--primary)' }}>
                    {highlight(asset.asset_tag, query)}
                  </span>
                  <span style={{ fontWeight: 500, fontSize: '0.88rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {highlight(asset.name, query)}
                  </span>
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 1 }}>
                  {asset.category}{asset.department_name ? ` · ${asset.department_name}` : ''}
                  {asset.status && asset.status !== 'Active' && (
                    <span style={{ marginLeft: 8, color: '#fbbf24' }}>⚠ {asset.status}</span>
                  )}
                </div>
              </div>
              {asset.id === value && (
                <span className="material-symbols-outlined" style={{ fontSize: 18, color: 'var(--primary)' }}>check_circle</span>
              )}
            </div>
          ))}

          {filtered.length === 0 && (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
              <span className="material-symbols-outlined" style={{ fontSize: 32, display: 'block', opacity: 0.3, marginBottom: 8 }}>search_off</span>
              No assets found matching "{query}"
            </div>
          )}
        </div>
        </>
      )}
    </div>
  );
}
