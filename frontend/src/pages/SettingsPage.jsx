import { useCallback, useEffect, useState } from 'react';
import { Building2, Copy, KeyRound, Plus, QrCode, Settings as SettingsIcon, Trash2, User, Users } from 'lucide-react';
import { apiRequest, setStoredToken } from '../services/api';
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
    email: user?.email || '',
    phone: user?.phone || '',
    current_password: '',
  });
  const isEmailChanged =
    Boolean(user) &&
    !user.is_demo_account &&
    profileForm.email.trim().toLowerCase() !== (user.email || '').toLowerCase();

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

  // Team & Invitations Management
  const [team, setTeam] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('Employee');
  const [teamModalOpen, setTeamModalOpen] = useState(false);

  // Direct Merchant Payment Settings (Owner/Admin only)
  const [payForm, setPayForm] = useState({
    upi_id: business?.upi_id || '',
    account_holder_name: business?.account_holder_name || business?.name || '',
    tax_rate: String(business?.tax_rate ?? 0),
  });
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
      const [usrRes, invRes] = await Promise.all([
        apiRequest('/api/auth/users'),
        apiRequest('/api/auth/invitations'),
      ]);
      setTeam(usrRes.users || []);
      setInvitations(invRes.invitations || []);
    } catch {
      // ignore
    }
  }, [canManageTeam]);

  const handlePaymentSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await apiRequest('/api/settings/payment', {
        method: 'PUT',
        body: {
          upi_id: payForm.upi_id.trim(),
          account_holder_name: payForm.account_holder_name.trim(),
          tax_rate: Number(payForm.tax_rate || 0),
        },
      });
      setBusiness(res.business);
      toast.success('Payment & UPI settings saved and audited.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateInvite = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/api/auth/invitations', {
        method: 'POST',
        body: { email: inviteEmail.trim(), role: inviteRole },
      });
      toast.success(`Invite code created: ${res.invitation.invite_code}`);
      setInviteEmail('');
      loadTeam();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleRevokeInvite = async (id) => {
    try {
      await apiRequest(`/api/auth/invitations/${id}`, { method: 'DELETE' });
      toast.success('Invitation revoked.');
      loadTeam();
    } catch (err) {
      toast.error(err.message);
    }
  };

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    if (isEmailChanged && !profileForm.current_password) {
      toast.error('Please enter your current password to confirm changing your email.');
      return;
    }
    try {
      setSaving(true);
      const body = {
        name: profileForm.name,
        phone: profileForm.phone,
      };
      if (!user?.is_demo_account) {
        body.email = profileForm.email.trim();
      }
      if (isEmailChanged) {
        body.current_password = profileForm.current_password;
      }
      const res = await apiRequest('/api/auth/profile', {
        method: 'PUT',
        body,
      });
      if (res.token) {
        setStoredToken(res.token);
      }
      setUser(res.user);
      setProfileForm((p) => ({
        ...p,
        email: res.user?.email || p.email,
        current_password: '',
      }));
      toast.success(isEmailChanged ? 'Profile and login email updated.' : 'Profile updated.');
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
        <button
          type="button"
          className={`tab-btn ${activeTab === 'payment' ? 'active' : ''}`}
          onClick={() => setActiveTab('payment')}
        >
          <QrCode size={16} /> Payment &amp; UPI Settings
        </button>
        {canManageTeam && (
          <button
            type="button"
            className={`tab-btn ${activeTab === 'team' ? 'active' : ''}`}
            onClick={() => setActiveTab('team')}
          >
            <Users size={16} /> Employees &amp; Invites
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
              <label className="form-label" htmlFor="profile-email">
                Email Address
              </label>
              <input
                id="profile-email"
                type="email"
                className="form-control"
                required
                disabled={Boolean(user?.is_demo_account)}
                value={profileForm.email}
                onChange={(e) => setProfileForm((p) => ({ ...p, email: e.target.value }))}
              />
              {user?.is_demo_account && (
                <span className="form-hint">
                  Demo account email is locked so shared recruiter logins continue working.
                </span>
              )}
            </div>
            {isEmailChanged && (
              <div className="form-group full">
                <label className="form-label" htmlFor="profile-current-pw">
                  Current Password (required to confirm email change)
                  <span className="form-required">*</span>
                </label>
                <input
                  id="profile-current-pw"
                  type="password"
                  className="form-control"
                  required
                  value={profileForm.current_password}
                  onChange={(e) =>
                    setProfileForm((p) => ({ ...p, current_password: e.target.value }))
                  }
                  placeholder="Enter your current login password"
                />
              </div>
            )}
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

      {activeTab === 'payment' && (
        <div className="card card-body" style={{ maxWidth: 680 }}>
          <h2 className="card-title" style={{ marginBottom: 8 }}>
            Direct Merchant UPI &amp; Billing Tax Settings
          </h2>
          <p className="card-subtitle" style={{ marginBottom: 16 }}>
            Payments always go directly to your configured UPI ID. Only Business Owners (Admin) can
            edit these details, and all changes are recorded in Audit Logs.
          </p>
          {business?.is_demo ? (
            <div className="alert-banner info">
              Demo workspace keeps simulated payment settings locked so no real UPI QR codes are generated.
            </div>
          ) : (
            <form onSubmit={handlePaymentSave} className="form-grid">
              <div className="form-group">
                <label className="form-label">Your Business UPI ID</label>
                <input
                  className="form-control mono"
                  disabled={!isAdmin}
                  value={payForm.upi_id}
                  onChange={(e) => setPayForm((p) => ({ ...p, upi_id: e.target.value }))}
                  placeholder="mybusiness@okicici"
                />
              </div>
              <div className="form-group">
                <label className="form-label">Account Holder / Payee Name</label>
                <input
                  className="form-control"
                  disabled={!isAdmin}
                  value={payForm.account_holder_name}
                  onChange={(e) => setPayForm((p) => ({ ...p, account_holder_name: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Default POS Bill Tax Rate (%)</label>
                <input
                  type="number"
                  min="0"
                  max="50"
                  step="0.1"
                  className="form-control"
                  disabled={!isAdmin}
                  value={payForm.tax_rate}
                  onChange={(e) => setPayForm((p) => ({ ...p, tax_rate: e.target.value }))}
                />
              </div>
              {isAdmin && (
                <div className="form-group full">
                  <button type="submit" className="btn btn-primary" disabled={saving}>
                    {saving ? 'Saving...' : 'Save Payment Settings'}
                  </button>
                </div>
              )}
            </form>
          )}
        </div>
      )}

      {activeTab === 'team' && canManageTeam && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {isAdmin && (
            <div className="card card-body">
              <h2 className="card-title" style={{ marginBottom: 6 }}>
                Invite Shop / Staff Employee
              </h2>
              <p className="card-subtitle" style={{ marginBottom: 12 }}>
                Generate an authorized invite code so an employee can register and join your
                business without receiving Owner (Admin) permissions.
              </p>
              <form onSubmit={handleCreateInvite} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'end' }}>
                <div className="form-group" style={{ flex: '1 1 220px' }}>
                  <label className="form-label">Restrict to Email (Optional)</label>
                  <input
                    type="email"
                    className="form-control"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="staff@example.com (leave blank for any)"
                  />
                </div>
                <div className="form-group" style={{ width: 150 }}>
                  <label className="form-label">Assigned Role</label>
                  <select
                    className="form-control"
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                  >
                    <option value="Employee">Employee</option>
                    <option value="Manager">Manager</option>
                  </select>
                </div>
                <button type="submit" className="btn btn-primary">
                  <Plus size={15} /> Generate Invite Code
                </button>
              </form>

              {invitations.length > 0 && (
                <div className="table-wrap" style={{ marginTop: 14 }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Invite Code</th>
                        <th>Role</th>
                        <th>Email Restriction</th>
                        <th>Status</th>
                        <th style={{ textAlign: 'right' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invitations.map((inv) => (
                        <tr key={inv.id}>
                          <td className="mono" style={{ fontWeight: 700 }}>{inv.invite_code}</td>
                          <td><StatusBadge status={inv.role} /></td>
                          <td>{inv.email || 'Any matching invite code'}</td>
                          <td><StatusBadge status={inv.status === 'accepted' ? 'received' : inv.status === 'revoked' ? 'cancelled' : 'pending'} /></td>
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: 6 }}>
                              {inv.status === 'pending' && (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-icon"
                                    title="Copy Invite Code"
                                    onClick={() => {
                                      navigator.clipboard?.writeText(inv.invite_code);
                                      toast.success(`Copied ${inv.invite_code}`);
                                    }}
                                  >
                                    <Copy size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-icon"
                                    style={{ color: 'var(--danger-text)' }}
                                    title="Revoke"
                                    onClick={() => handleRevokeInvite(inv.id)}
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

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
