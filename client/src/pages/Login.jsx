import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

export default function Login() {
  const { login, loginLdap, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { t, lang, changeLang, LANG_FLAGS, LANG_NAMES } = useI18n();

  // ── Local login state ──────────────────────────────────────
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');

  // ── Domain (LDAP) login state ──────────────────────────────
  const [showDomain, setShowDomain]         = useState(false);
  const [domainUser, setDomainUser]         = useState('');
  const [domainPass, setDomainPass]         = useState('');
  const [domainLoading, setDomainLoading]   = useState(false);
  const [domainError, setDomainError]       = useState('');

  const from = location.state?.from?.pathname || '/dashboard';

  useEffect(() => {
    if (user) navigate(from, { replace: true });
  }, [user, navigate, from]);

  // ── Handlers ───────────────────────────────────────────────
  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      await login(email, password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message || 'Invalid credentials. Please try again.');
    } finally { setLoading(false); }
  };

  const handleDomainSubmit = async (e) => {
    e.preventDefault();
    setDomainLoading(true); setDomainError('');
    try {
      await loginLdap(domainUser, domainPass);
      navigate(from, { replace: true });
    } catch (err) {
      setDomainError(err.message || 'Domain login failed. Check your credentials.');
    } finally { setDomainLoading(false); }
  };

  const demoAccounts = [
    { label: 'SuperAdmin', email: 'admin@vault.local',  dept: 'Admin' },
    { label: 'Manager',    email: 'tran.a@vault.local', dept: 'Production' },
    { label: 'Manager',    email: 'vo.e@vault.local',   dept: 'Finance' },
    { label: 'User',       email: 'le.b@vault.local',   dept: 'Logistics' },
  ];

  return (
    <div style={{
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      minHeight: '100vh', padding: '24px',
      background: 'var(--surface)',
    }}>
      {/* Language picker — fixed top-right */}
      <div style={{ position: 'fixed', top: 20, right: 20, display: 'flex', gap: 6 }}>
        {Object.entries(LANG_FLAGS).map(([code, flag]) => (
          <button
            key={code}
            onClick={() => changeLang(code)}
            title={LANG_NAMES[code]}
            style={{
              width: 38, height: 38,
              border: 'none', cursor: 'pointer', borderRadius: '50%',
              fontSize: '1.35rem', lineHeight: 1,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: lang === code ? 'rgba(78,222,163,0.25)' : 'var(--surface-container)',
              outline: lang === code ? '2px solid rgba(78,222,163,0.7)' : '2px solid transparent',
              boxShadow: lang === code
                ? '0 0 10px 3px rgba(78,222,163,0.45), 0 0 20px 6px rgba(78,222,163,0.2)'
                : 'none',
              transition: 'all 200ms ease',
              transform: lang === code ? 'scale(1.2)' : 'scale(1)',
              filter: lang === code ? 'brightness(1.2)' : 'brightness(0.85)',
            }}
          >
            {flag}
          </button>
        ))}
      </div>

      {/* Login card */}
      <div className="card" style={{ maxWidth: 440, width: '100%', padding: 0, overflow: 'hidden' }}>

        {/* ── Logo banner ── */}
        <div style={{
          width: '100%', background: '#000',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '20px 0',
        }}>
          <img
            src="/logomasscot.png"
            alt="MASCOT WORKWEAR"
            style={{ height: 110, width: 'auto', display: 'block', objectFit: 'contain' }}
          />
        </div>

        {/* ── Login mode toggle ── */}
        <div style={{
          display: 'flex', borderBottom: '1px solid var(--outline-variant)',
        }}>
          <button
            type="button"
            onClick={() => { setShowDomain(false); setError(''); setDomainError(''); }}
            style={{
              flex: 1, padding: '12px 0', border: 'none', cursor: 'pointer',
              fontSize: '0.8125rem', fontWeight: 600,
              background: !showDomain ? 'var(--surface-container)' : 'transparent',
              color: !showDomain ? 'var(--primary)' : 'var(--on-surface-variant)',
              borderBottom: !showDomain ? '2px solid var(--primary)' : '2px solid transparent',
              transition: 'all 150ms ease',
            }}
          >
            <span style={{ marginRight: 6 }}>🔑</span>
            {t.auth?.localLogin || 'Local Account'}
          </button>
          <button
            type="button"
            onClick={() => { setShowDomain(true); setError(''); setDomainError(''); }}
            style={{
              flex: 1, padding: '12px 0', border: 'none', cursor: 'pointer',
              fontSize: '0.8125rem', fontWeight: 600,
              background: showDomain ? 'var(--surface-container)' : 'transparent',
              color: showDomain ? 'var(--primary)' : 'var(--on-surface-variant)',
              borderBottom: showDomain ? '2px solid var(--primary)' : '2px solid transparent',
              transition: 'all 150ms ease',
            }}
          >
            <span style={{ marginRight: 6 }}>🏢</span>
            {t.auth?.domainLogin || 'Domain / AD'}
          </button>
        </div>

        {/* ── Form section ── */}
        <div style={{ padding: '24px 28px 28px' }}>

          <p style={{ color: 'var(--on-surface-variant)', fontSize: '0.875rem', textAlign: 'center', marginBottom: 20 }}>
            {showDomain
              ? 'Đăng nhập bằng tài khoản Windows / Active Directory'
              : t.auth.subtitle}
          </p>

          {/* ── Local login form ── */}
          {!showDomain && (
            <>
              {error && (
                <div style={{
                  marginBottom: 16, padding: '10px 14px', borderRadius: 8,
                  background: 'rgba(248,113,113,0.1)', border: '1px solid rgba(248,113,113,0.25)',
                  color: '#f87171', fontSize: '0.875rem',
                }}>⚠️ {error}</div>
              )}
              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="form-group">
                  <label className="form-label">{t.auth.email}</label>
                  <input
                    type="email" required className="form-input"
                    value={email} onChange={e => setEmail(e.target.value)}
                    placeholder="admin@vault.local"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">{t.auth.password}</label>
                  <input
                    type="password" required className="form-input"
                    value={password} onChange={e => setPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </div>
                <button
                  type="submit" disabled={loading}
                  className="btn btn-primary"
                  style={{ marginTop: 8, justifyContent: 'center', padding: 12 }}
                >
                  {loading
                    ? <div className="spinner" style={{ width: 20, height: 20, borderWidth: 2 }} />
                    : `🚀 ${t.auth.loginBtn}`}
                </button>
              </form>

              {/* Quick Demo Login */}
              <div style={{ marginTop: 28, borderTop: '1px solid var(--outline-variant)', paddingTop: 20 }}>
                <p style={{ fontSize: '0.6875rem', color: 'var(--on-surface-variant)', textAlign: 'center', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Demo — {t.auth.loginAs}
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {demoAccounts.map(acct => (
                    <button
                      key={acct.email} type="button"
                      onClick={() => { setEmail(acct.email); setPassword('vault1234'); setError(''); }}
                      className="btn btn-secondary"
                      style={{ fontSize: '0.75rem', padding: '8px', textAlign: 'center', lineHeight: 1.4 }}
                    >
                      <div style={{ fontWeight: 700, color: 'var(--primary)' }}>{acct.label}</div>
                      <div style={{ opacity: 0.8, fontSize: '0.6875rem' }}>{acct.dept}</div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* ── Domain / LDAP login form ── */}
          {showDomain && (
            <>
              {domainError && (
                <div style={{
                  marginBottom: 16, padding: '10px 14px', borderRadius: 8,
                  background: 'rgba(248,113,113,0.1)', border: '1px solid rgba(248,113,113,0.25)',
                  color: '#f87171', fontSize: '0.875rem',
                }}>⚠️ {domainError}</div>
              )}

              <form onSubmit={handleDomainSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="form-group">
                  <label className="form-label">Windows Username</label>
                  <input
                    type="text" required className="form-input"
                    value={domainUser} onChange={e => setDomainUser(e.target.value)}
                    placeholder="nguyen.van.a  (không cần @domain)"
                    autoComplete="username"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Domain Password</label>
                  <input
                    type="password" required className="form-input"
                    value={domainPass} onChange={e => setDomainPass(e.target.value)}
                    placeholder="Mật khẩu máy tính / Windows"
                    autoComplete="current-password"
                  />
                </div>
                <button
                  type="submit" disabled={domainLoading}
                  className="btn btn-primary"
                  style={{ marginTop: 8, justifyContent: 'center', padding: 12 }}
                >
                  {domainLoading
                    ? <div className="spinner" style={{ width: 20, height: 20, borderWidth: 2 }} />
                    : '🏢 Đăng nhập Domain'}
                </button>
              </form>

              {/* Info box */}
              <div style={{
                marginTop: 20, padding: '12px 14px', borderRadius: 8,
                background: 'rgba(33,150,243,0.07)', border: '1px solid rgba(33,150,243,0.2)',
                fontSize: '0.8rem', color: 'var(--on-surface-variant)', lineHeight: 1.6,
              }}>
                <strong style={{ color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>info</span>
                  Active Directory Login
                </strong>
                Dùng username Windows (VD: <code>nguyen.van.a</code>). Tài khoản sẽ tự được tạo với quyền tương ứng nhóm AD.
                Nếu tính năng chưa được bật, liên hệ IT Admin để cấu hình LDAP trong Settings.
              </div>
            </>
          )}

        </div>{/* end form section */}
      </div>{/* end card */}
    </div>
  );
}
