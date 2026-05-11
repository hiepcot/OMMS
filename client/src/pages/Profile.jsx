import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../api';
import { useI18n } from '../i18n';

export default function Profile() {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();
  const { t } = useI18n();
  const [form, setForm] = useState({ name: '', email: '' });
  const [passwordForm, setPasswordForm] = useState({ old_password: '', new_password: '', confirm_password: '' });
  const [myAssets, setMyAssets] = useState([]);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState('info');

  useEffect(() => {
    if (user) {
      setForm({ name: user.name || '', email: user.email || '' });
      loadMyAssets();
    }
  }, [user]);

  async function loadMyAssets() {
    try {
      const data = await api.getAssets({ assigned_to: 'me' });
      setMyAssets(data.data || []);
    } catch { /* ignore */ }
  }

  async function handleUpdateProfile(e) {
    e.preventDefault();
    try {
      setSaving(true);
      await api.updateProfile({ name: form.name });
      showToast(t.profile?.updateProfile + ' ' + (t.common?.success || 'Success'), 'success');
      if (refreshUser) refreshUser();
    } catch (err) {
      showToast(t.common?.error + ': ' + err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    if (passwordForm.new_password !== passwordForm.confirm_password) {
      showToast(t.profile?.passMismatch || 'Passwords do not match', 'error');
      return;
    }
    if (passwordForm.new_password.length < 6) {
      showToast(t.profile?.passTooShort || 'Password must be at least 6 characters', 'warning');
      return;
    }
    try {
      setSaving(true);
      await api.changePassword({
        old_password: passwordForm.old_password,
        new_password: passwordForm.new_password,
      });
      showToast(t.profile?.passChanged || 'Password changed', 'success');
      setPasswordForm({ old_password: '', new_password: '', confirm_password: '' });
    } catch (err) {
      showToast(t.common?.error + ': ' + err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <h1>{t.profile?.title || 'Profile'}</h1>
        <p>{t.profile?.subtitle || 'Manage account info and security'}</p>
      </div>

      {/* Profile Card */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginBottom: 32, background: 'var(--surface-container)', borderRadius: 'var(--radius-lg)', padding: 24 }}>
        <div style={{
          width: 64, height: 64, borderRadius: '50%',
          background: 'linear-gradient(135deg, var(--primary), var(--primary-container))',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '1.5rem', fontWeight: 700, color: 'var(--on-primary)', flexShrink: 0,
        }}>
          {user?.name?.charAt(0) || 'U'}
        </div>
        <div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.25rem', fontWeight: 700 }}>{user?.name}</h2>
          <p style={{ fontSize: '0.875rem', color: 'var(--on-surface-variant)' }}>
            {user?.role} {user?.department_name ? `· ${user.department_name}` : ''}
          </p>
          <p style={{ fontSize: '0.8125rem', color: 'var(--outline)' }}>{user?.email}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs">
        <button className={`tab ${activeTab === 'info' ? 'active' : ''}`} onClick={() => setActiveTab('info')}>
          <span className="material-symbols-outlined" style={{ fontSize: 16, marginRight: 6 }}>person</span>{t.profile?.info || 'Information'}
        </button>
        <button className={`tab ${activeTab === 'password' ? 'active' : ''}`} onClick={() => setActiveTab('password')}>
          <span className="material-symbols-outlined" style={{ fontSize: 16, marginRight: 6 }}>lock</span>{t.profile?.changePass || 'Change Password'}
        </button>
        <button className={`tab ${activeTab === 'assets' ? 'active' : ''}`} onClick={() => setActiveTab('assets')}>
          <span className="material-symbols-outlined" style={{ fontSize: 16, marginRight: 6 }}>laptop_mac</span>{t.profile?.myAssets || 'My Assets'}
        </button>
      </div>

      {activeTab === 'info' && (
        <div className="detail-section" style={{ maxWidth: 560 }}>
          <h3>{t.profile?.updateProfile || 'Update Profile'}</h3>
          <form onSubmit={handleUpdateProfile}>
            <div className="form-group">
              <label className="form-label">{t.profile?.fullName || 'Full Name'}</label>
              <input className="form-input" required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">Email</label>
              <input className="form-input" value={form.email} disabled style={{ opacity: 0.5 }} />
              <small style={{ color: 'var(--outline)', fontSize: '0.75rem' }}>{t.profile?.emailFixed || 'Email cannot be changed'}</small>
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? (t.common?.save || 'Saving...') : (t.common?.save || 'Save')}
            </button>
          </form>
        </div>
      )}

      {activeTab === 'password' && (
        <div className="detail-section" style={{ maxWidth: 560 }}>
          <h3>{t.profile?.changePass || 'Change Password'}</h3>
          <form onSubmit={handleChangePassword}>
            <div className="form-group">
              <label className="form-label">{t.profile?.currentPass || 'Current Password'}</label>
              <input className="form-input" type="password" required value={passwordForm.old_password}
                onChange={e => setPasswordForm({ ...passwordForm, old_password: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">{t.profile?.newPass || 'New Password'}</label>
              <input className="form-input" type="password" required minLength={6} value={passwordForm.new_password}
                onChange={e => setPasswordForm({ ...passwordForm, new_password: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">{t.profile?.confirmPass || 'Confirm Password'}</label>
              <input className="form-input" type="password" required value={passwordForm.confirm_password}
                onChange={e => setPasswordForm({ ...passwordForm, confirm_password: e.target.value })} />
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? (t.common?.save || 'Saving...') : (t.profile?.changePass || 'Change Password')}
            </button>
          </form>
        </div>
      )}

      {activeTab === 'assets' && (
        <div className="detail-section">
          <h3>{t.profile?.myAssets || 'My Assets'} ({myAssets.length})</h3>
          {myAssets.length > 0 ? (
            <div className="data-table-wrapper">
              <table className="data-table">
                <thead>
                  <tr><th>Asset Tag</th><th>{t.common?.name || 'Name'}</th><th>{t.common?.status || 'Status'}</th></tr>
                </thead>
                <tbody>
                  {myAssets.map(a => (
                    <tr key={a.id}>
                      <td className="mono">{a.asset_tag}</td>
                      <td>{a.name}</td>
                      <td><span className={`badge ${a.current_status === 'Active' ? 'badge-active' : 'badge-storage'}`}>{t.status?.[a.current_status] || a.current_status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state" style={{ padding: '32px 0' }}>
              <span className="material-symbols-outlined" style={{ fontSize: 32, color: 'var(--outline)' }}>laptop_mac</span>
              <p style={{ marginTop: 8 }}>{t.profile?.noAssets || 'No assets'}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
