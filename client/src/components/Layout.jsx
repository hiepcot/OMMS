import React, { useEffect, useState } from 'react'
import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useI18n } from '../i18n'
import api from '../api'
import { routePermissions } from '../permissions'

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { t, lang, changeLang, LANG_NAMES, LANG_FLAGS } = useI18n()
  const [factories, setFactories] = useState([])
  const [selectedFactoryId, setSelectedFactoryId] = useState(localStorage.getItem('vault_factory_id') || 'all')

  // Enforce language rules based on factory
  useEffect(() => {
    if (user?.role === 'SuperAdmin') {
      api.getFactories().then(setFactories).catch(console.error)
    }
    const allowedLangs = user?.factory_name === 'Mascot Laos' ? ['en', 'lo'] : ['en', 'vi'];
    if (!allowedLangs.includes(lang)) {
      changeLang('en');
    }
  }, [lang, user?.factory_name, changeLang, user?.role]);

  const handleFactoryChange = (e) => {
    const val = e.target.value;
    localStorage.setItem('vault_factory_id', val);
    window.location.reload();
  };

  const navItems = [
    { path: '/dashboard', icon: 'grid_view',          label: t.nav.dashboard,  roles: ['SuperAdmin', 'Admin', 'SuperUser', 'User'] },
    { path: '/items',     icon: 'category',           label: 'Item Master',    roles: ['SuperAdmin', 'Admin', 'SuperUser'] },
    { path: '/inventory', icon: 'laptop_mac',          label: t.nav.assets,     roles: ['SuperAdmin', 'Admin', 'SuperUser'] },
    { path: '/stock',     icon: 'inventory_2',         label: t.warehouse?.title || 'Warehouse', roles: ['SuperAdmin', 'Admin', 'SuperUser'] },
    { path: '/scan',      icon: 'qr_code_scanner',      label: t.nav.scan || 'Scan', roles: ['SuperAdmin', 'Admin', 'SuperUser', 'User'] },
    { path: '/requests',  icon: 'confirmation_number', label: t.nav.requests,   roles: ['SuperAdmin', 'Admin', 'SuperUser', 'User'] },
    { path: '/maintenance',icon: 'build',              label: t.nav.maintenance || 'Maintenance', roles: ['SuperAdmin', 'Admin', 'SuperUser'] },
    { path: '/documents', icon: 'library_books',       label: t.nav.documents || 'Documents', roles: ['SuperAdmin', 'Admin', 'SuperUser', 'User'] },

    { path: '/reports',   icon: 'bar_chart',           label: t.nav.reports,    roles: ['SuperAdmin', 'Admin', 'SuperUser'] },
    { path: '/budget',    icon: 'account_balance_wallet', label: t.nav.budget || 'Ngân sách', roles: ['SuperAdmin', 'Admin', 'SuperUser'] },
    { path: '/licenses',  icon: 'verified',            label: t.nav.licenses,   roles: ['SuperAdmin', 'Admin', 'SuperUser'] },
    { path: '/import',    icon: 'upload_file',         label: t.nav.import,     roles: ['SuperAdmin', 'Admin', 'SuperUser'] },
    { path: '/audit',     icon: 'manage_search',       label: t.nav.audit,      roles: ['SuperAdmin', 'Admin'] },
    { path: '/users',     icon: 'group',               label: t.nav.users,      roles: ['SuperAdmin', 'Admin'] },
    { path: '/settings',  icon: 'settings',            label: t.nav.settings,   roles: ['SuperAdmin', 'Admin'] },
  ]

  const visibleNavItems = navItems.filter(item => (routePermissions[item.path] || item.roles || []).includes(user?.role))

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-brand" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '12px 8px' }}>
          <img
            src="/logomasscot.png"
            alt="MASCOT WORKWEAR"
            style={{ width: '100%', maxWidth: 120, height: 'auto', objectFit: 'contain', borderRadius: 6 }}
          />
        </div>

        {user?.role === 'SuperAdmin' && (
          <div style={{ padding: '0 16px', marginBottom: '16px' }}>
            <div style={{ fontSize: '0.6rem', color: 'var(--outline)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4, paddingLeft: 4 }}>
              Factory Scope
            </div>
            <select 
              value={selectedFactoryId} 
              onChange={handleFactoryChange}
              style={{
                width: '100%',
                padding: '8px',
                borderRadius: '6px',
                border: '1px solid var(--outline-variant)',
                background: 'var(--surface-container)',
                color: 'var(--on-surface)',
                fontSize: '0.75rem',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              <option value="all">🌍 All Factories</option>
              {factories.map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </div>
        )}

        <nav className="sidebar-nav">
          {visibleNavItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <span className="material-symbols-outlined">{item.icon}</span>
              <span className="nav-label">{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          {/* Language Switcher */}
          <div style={{ padding: '6px 0', marginBottom: 4 }}>
            <div style={{ fontSize: '0.6rem', color: 'var(--outline)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6, paddingLeft: 4 }}>
              Language
            </div>
            <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
              {Object.entries(LANG_FLAGS)
                .filter(([code]) => {
                  // SuperAdmin sees all 3 languages
                  if (user?.role === 'SuperAdmin') return true;
                  // Mascot Laos users see EN + Lao
                  if (user?.factory_name === 'Mascot Laos') return ['en', 'lo'].includes(code);
                  // Default (Vietnam, GiaLai, unknown): EN + VI
                  return ['en', 'vi'].includes(code);
                })
                .map(([code, flag]) => (
                <button
                  key={code}
                  onClick={() => changeLang(code)}
                  title={LANG_NAMES[code]}
                  style={{
                    width: 36, height: 36,
                    border: 'none', cursor: 'pointer', borderRadius: '50%',
                    fontSize: '1.2rem', lineHeight: 1,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: lang === code ? 'rgba(78,222,163,0.25)' : 'var(--surface-container)',
                    outline: lang === code ? '2px solid rgba(78,222,163,0.7)' : '2px solid transparent',
                    boxShadow: lang === code
                      ? '0 0 10px 3px rgba(78,222,163,0.45), 0 0 20px 6px rgba(78,222,163,0.2)'
                      : 'none',
                    transition: 'all 200ms ease',
                    transform: lang === code ? 'scale(1.2)' : 'scale(1)',
                    filter: lang === code ? 'brightness(1.2)' : 'brightness(0.8)',
                  }}
                >
                  {flag}
                </button>
              ))}
            </div>
          </div>

          <button className="nav-item" onClick={logout}>
            <span className="material-symbols-outlined">logout</span>
            <span className="nav-label">{t.nav.logout}</span>
          </button>

          <button
            className="nav-item"
            onClick={() => navigate('/profile')}
            style={{ marginTop: 4, borderTop: '1px solid var(--surface-container-highest)', paddingTop: 10, overflow: 'hidden' }}
          >
            <div style={{
              width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
              background: 'linear-gradient(135deg, var(--primary), var(--primary-container))',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '0.6875rem', fontWeight: 700, color: 'var(--on-primary)'
            }}>
              {user?.name?.charAt(0) || 'U'}
            </div>
            <div style={{ overflow: 'hidden', textAlign: 'left', minWidth: 0, flex: 1 }}>
              <div className="nav-label" style={{ fontSize: '0.75rem', fontWeight: 600, whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                {user?.name || 'Unknown'}
              </div>
              <div className="nav-label" style={{ fontSize: '0.625rem', color: 'var(--on-surface-variant)', textTransform: 'none', letterSpacing: 0, whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                {user?.role} {user?.department_name ? `· ${user.department_name}` : ''}
              </div>
            </div>
          </button>
        </div>
      </aside>

      <main className="main-content">
        <Outlet />
      </main>
    </div>
  )
}
