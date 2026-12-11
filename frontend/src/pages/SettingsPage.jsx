import { useCallback, useEffect, useState } from 'react';
import { Building2, KeyRound, Plus, Settings as SettingsIcon, User, Users } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { Modal } from '../components/common/Modal';
import { StatusBadge } from '../components/common/StatusBadge';

export function SettingsPage() {
  const { user, business, settings, setUser, setBusiness, setSettings, hasRole } = useAuth();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();
  const isAdmin = hasRole('Admin');
  const canManageTeam = hasRole('Admin', 'Manager');

  const [activeTab, setActiveTab] = useState('profile');
  const [saving, setSaving] = useState(false);

  // User Profile
  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
  });

  // Password Change
  const [pwForm, setPwForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });

  // Business Profile
  const [bizForm, setBizForm] = useState({
    name: business?.name || '',
    industry: business?.industry || '',
    email: business?.email || '',
    phone: business?.phone || '',
    address: business?.address || '',
    currency: business?.currency || 'INR',
  });

  // Preferences & Inventory
  const [prefForm, setPrefForm] = useState({
    theme: settings?.theme || theme,
    low_stock_default: settings?.low_stock_default ?? 10,
    auto_generate_alerts: settings?.auto_generate_alerts ?? true,
    barcode_prefix: settings?.barcode_prefix || '8901001',
    notifications: settings?.notifications || {
      low_stock_alerts: true,
      out_of_stock_alerts: true,
      pending_po_alerts: true,
      daily_digest: false,
    },
  });

  // Team Management
  const [team, setTeam] = useState([]);
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [newMember, setNewMember] = useState({
    name: '',
    email: '',
    password: '',
    role: 'Employee',
    phone: '',
  });

  const loadTeam = useCallback(async () => {
    if (!canManageTeam) return;
    try {
      const res = await apiRequest('/api/auth/users');
      setTeam(res.users || []);
    } catch {
      // ignore
    }
  }, [canManageTeam]);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await apiRequest('/api/auth/profile', {
        method: 'PUT',
        body: profileForm,
      });
      setUser(res.user);
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (pwForm.new_password !== pwForm.confirm_password) {
      toast.error('New passwords do not match.');
      return;
    }
    try {
      setSaving(true);
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: {
          current_password: pwForm.current_password,
          new_password: pwForm.new_password,
        },
      });
      setPwForm({ current_password: '', new_password: '', confirm_password: '' });
      toast.success('Password changed successfully.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleBusinessSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await apiRequest('/api/settings/business', {
        method: 'PUT',
        body: bizForm,
      });
      setBusiness(res.business);
      toast.success('Business profile saved.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handlePrefSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await apiRequest('/api/settings/preferences', {
        method: 'PUT',
        body: {
          ...prefForm,
          low_stock_default: Number(prefForm.low_stock_default),
        },
      });
      setSettings(res.settings);
      setTheme(prefForm.theme);
      toast.success('Preferences saved.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateMember = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await apiRequest('/api/auth/users', { method: 'POST', body: newMember });
      toast.success('Team member added.');
      setTeamModalOpen(false);
      setNewMember({ name: '', email: '', password: '', role: 'Employee', phone: '' });
      loadTeam();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRoleUpdate = async (memberId, nextRole) => {
    try {
      await apiRequest(`/api/auth/users/${memberId}`, {
        method: 'PATCH',
        body: { role: nextRole },
      });
      toast.success('Role updated.');
      loadTeam();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">
            Manage your personal profile, security, workspace preferences, and team roles.
          </p>
        </div>
      </div>

      <div className="tabs">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'profile' ? 'active' : ''}`}
          onClick={() => setActiveTab('profile')}
        >
          <User size={16} /> User Profile
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'security' ? 'active' : ''}`}
          onClick={() => setActiveTab('security')}
        >
          <KeyRound size={16} /> Security
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'preferences' ? 'active' : ''}`}
          onClick={() => setActiveTab('preferences')}
        >
          <SettingsIcon size={16} /> Preferences &amp; Alerts
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'business' ? 'active' : ''}`}
          onClick={() => setActiveTab('business')}
        >
          <Building2 size={16} /> Business Profile
        </button>
        {canManageTeam && (
          <button
            type="button"
            className={`tab-btn ${activeTab === 'team' ? 'active' : ''}`}
            onClick={() => setActiveTab('team')}
          >
            <Users size={16} /> Team &amp; RBAC
          </button>
        )}
      </div>

      {activeTab === 'profile' && (
        <div className="card card-body" style={{ maxWidth: 640 }}>
          <h2 className="card-title" style={{ marginBottom: 16 }}>
            Personal Details
          </h2>
          <form onSubmit={handleProfileSave} className="form-grid">
            <div className="form-group full">
              <label className="form-label">Email Address</label>
              <input className="form-control" disabled value={user?.email || ''} />
            </div>
            <div className="form-group">
              <label className="form-label">Full Name</label>
              <input
                className="form-control"
                required
                value={profileForm.name}
                onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Phone</label>
              <input
                className="form-control"
                value={profileForm.phone}
                onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
              />
            </div>
            <div className="form-group full">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>
        </div>
      )}

      {activeTab === 'security' && (
        <div className="card card-body" style={{ maxWidth: 560 }}>
          <h2 className="card-title" style={{ marginBottom: 16 }}>
            Change Password
          </h2>
          {user?.is_demo_account ? (
            <div className="alert-banner info">
              Demo account passwords are protected so evaluators always have reliable access.
            </div>
          ) : (
            <form onSubmit={handlePasswordChange} className="form-grid">
              <div className="form-group full">
                <label className="form-label">Current Password</label>
                <input
                  type="password"
                  required
                  className="form-control"
                  value={pwForm.current_password}
                  onChange={(e) => setPwForm((p) => ({ ...p, current_password: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">New Password</label>
                <input
                  type="password"
                  required
                  className="form-control"
                  value={pwForm.new_password}
                  onChange={(e) => setPwForm((p) => ({ ...p, new_password: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Confirm New Password</label>
                <input
                  type="password"
                  required
                  className="form-control"
                  value={pwForm.confirm_password}
                  onChange={(e) => setPwForm((p) => ({ ...p, confirm_password: e.target.value }))}
                />
              </div>
              <div className="form-group full">
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  Update Password
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {activeTab === 'preferences' && (
        <div className="card card-body" style={{ maxWidth: 680 }}>
          <h2 className="card-title" style={{ marginBottom: 16 }}>
            Theme, Notifications &amp; Inventory Rules
          </h2>
          <form onSubmit={handlePrefSave} className="form-grid">
            <div className="form-group">
              <label className="form-label">Appearance Theme</label>
              <select
                className="form-control"
                value={prefForm.theme}
                onChange={(e) => {
                  const next = e.target.value;
                  setPrefForm((p) => ({ ...p, theme: next }));
                  setTheme(next);
                }}
              >
                <option value="light">Light Theme (Default)</option>
                <option value="dark">Dark Theme</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Default Min Stock Threshold</label>
              <input
                type="number"
                min="0"
                disabled={!hasRole('Admin', 'Manager')}
                className="form-control"
                value={prefForm.low_stock_default}
                onChange={(e) => setPrefForm((p) => ({ ...p, low_stock_default: e.target.value }))}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Auto-Barcode Prefix</label>
              <input
                className="form-control mono"
                disabled={!hasRole('Admin', 'Manager')}
                value={prefForm.barcode_prefix}
                onChange={(e) => setPrefForm((p) => ({ ...p, barcode_prefix: e.target.value }))}
              />
            </div>

            <div className="form-group full" style={{ gap: 10 }}>
              <label className="form-label">Notification Preferences</label>
              {[
                ['low_stock_alerts', 'Low-stock warning notifications'],
                ['out_of_stock_alerts', 'Critical out-of-stock notifications'],
                ['pending_po_alerts', 'Pending purchase order reminders'],
                ['daily_digest', 'Daily inventory summary digest'],
              ].map(([key, label]) => (
                <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.9rem' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(prefForm.notifications?.[key])}
                    onChange={(e) =>
                      setPrefForm((p) => ({
                        ...p,
                        notifications: { ...p.notifications, [key]: e.target.checked },
                      }))
                    }
                  />
                  {label}
                </label>
              ))}
            </div>

            <div className="form-group full">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                Save Preferences
              </button>
            </div>
          </form>
        </div>
      )}

      {activeTab === 'business' && (
        <div className="card card-body" style={{ maxWidth: 680 }}>
          <h2 className="card-title" style={{ marginBottom: 16 }}>
            Business Workspace Profile
          </h2>
          <form onSubmit={handleBusinessSave} className="form-grid">
            <div className="form-group">
              <label className="form-label">Business Name</label>
              <input
                className="form-control"
                disabled={!isAdmin}
                value={bizForm.name}
                onChange={(e) => setBizForm((b) => ({ ...b, name: e.target.value }))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Currency</label>
              <select
                className="form-control"
                disabled={!isAdmin}
                value={bizForm.currency}
                onChange={(e) => setBizForm((b) => ({ ...b, currency: e.target.value }))}
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Business Email</label>
              <input
                className="form-control"
                disabled={!isAdmin}
                value={bizForm.email}
                onChange={(e) => setBizForm((b) => ({ ...b, email: e.target.value }))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Business Phone</label>
              <input
                className="form-control"
                disabled={!isAdmin}
                value={bizForm.phone}
                onChange={(e) => setBizForm((b) => ({ ...b, phone: e.target.value }))}
              />
            </div>
            <div className="form-group full">
              <label className="form-label">Address</label>
              <textarea
                rows={2}
                className="form-control"
                disabled={!isAdmin}
                value={bizForm.address}
                onChange={(e) => setBizForm((b) => ({ ...b, address: e.target.value }))}
              />
            </div>
            {isAdmin && (
              <div className="form-group full">
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  Save Business Profile
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {activeTab === 'team' && canManageTeam && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Team Members &amp; Role Access</h2>
              <div className="card-subtitle">
                Permissions are strictly enforced on the Flask backend.
              </div>
            </div>
            {isAdmin && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setTeamModalOpen(true)}
              >
                <Plus size={15} /> Add Member
              </button>
            )}
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {team.map((m) => (
                  <tr key={m.id}>
                    <td style={{ fontWeight: 600 }}>{m.name}</td>
                    <td>{m.email}</td>
                    <td>
                      {isAdmin && !m.is_demo_account && m.id !== user?.id ? (
                        <select
                          className="form-control"
                          style={{ width: 140, padding: '5px 8px' }}
                          value={m.role}
                          onChange={(e) => handleRoleUpdate(m.id, e.target.value)}
                        >
                          <option value="Admin">Admin</option>
                          <option value="Manager">Manager</option>
                          <option value="Employee">Employee</option>
                        </select>
                      ) : (
                        <StatusBadge status={m.role} />
                      )}
                    </td>
                    <td>
                      <StatusBadge status={m.is_active ? 'active' : 'archived'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        isOpen={teamModalOpen}
        onClose={() => setTeamModalOpen(false)}
        title="Add Team Member"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setTeamModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="team-form" className="btn btn-primary" disabled={saving}>
              Create Member
            </button>
          </>
        }
      >
        <form id="team-form" onSubmit={handleCreateMember} className="form-grid">
          <div className="form-group full">
            <label className="form-label">Full Name</label>
            <input
              className="form-control"
              required
              value={newMember.name}
              onChange={(e) => setNewMember((m) => ({ ...m, name: e.target.value }))}
            />
          </div>
          <div className="form-group full">
            <label className="form-label">Email</label>
            <input
              type="email"
              className="form-control"
              required
              value={newMember.email}
              onChange={(e) => setNewMember((m) => ({ ...m, email: e.target.value }))}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Role</label>
            <select
              className="form-control"
              value={newMember.role}
              onChange={(e) => setNewMember((m) => ({ ...m, role: e.target.value }))}
            >
              <option value="Employee">Employee</option>
              <option value="Manager">Manager</option>
              <option value="Admin">Admin</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Temporary Password</label>
            <input
              type="password"
              className="form-control"
              required
              value={newMember.password}
              onChange={(e) => setNewMember((m) => ({ ...m, password: e.target.value }))}
              placeholder="Min 8 chars, Aa1"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
