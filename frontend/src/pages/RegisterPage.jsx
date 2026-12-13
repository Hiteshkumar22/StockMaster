import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Box, Store, Truck, UserPlus, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { validateEmail, validatePassword, validateRequired } from '../utils/validators';

export function RegisterPage() {
  const { register, joinShop, isAuthenticated, isSupplier } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [accountMode, setAccountMode] = useState('shopkeeper'); // 'shopkeeper' | 'supplier' | 'employee'
  const [form, setForm] = useState({
    name: '',
    email: '',
    business_name: '',
    industry: 'Retail & Karyana Store',
    phone: '',
    address: '',
    upi_id: '',
    invite_code: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      navigate(isSupplier ? '/supplier' : '/dashboard', { replace: true });
    }
  }, [isAuthenticated, isSupplier, navigate]);

  const validate = () => {
    const next = {};
    const nameErr = validateRequired(form.name, 'Full name');
    if (nameErr) next.name = nameErr;

    if (accountMode === 'employee') {
      const codeErr = validateRequired(form.invite_code, 'Shop invite code');
      if (codeErr) next.invite_code = codeErr;
    } else {
      const bizErr = validateRequired(
        form.business_name,
        accountMode === 'supplier' ? 'Distributor / Company name' : 'Shop name'
      );
      if (bizErr) next.business_name = bizErr;
    }

    const emailErr = validateEmail(form.email);
    if (emailErr) next.email = emailErr;

    const pwErr = validatePassword(form.password);
    if (pwErr) next.password = pwErr;

    if (form.password !== form.confirmPassword) {
      next.confirmPassword = 'Passwords do not match.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    try {
      setApiError('');
      setSubmitting(true);
      if (accountMode === 'employee') {
        const res = await joinShop({
          invite_code: form.invite_code.trim().toUpperCase(),
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          password: form.password,
        });
        toast.success(res.message);
        navigate(res?.business?.business_type === 'supplier' ? '/supplier' : '/dashboard', {
          replace: true,
        });
      } else {
        const res = await register({
          account_type: accountMode,
          name: form.name.trim(),
          email: form.email.trim(),
          business_name: form.business_name.trim(),
          industry:
            accountMode === 'supplier' ? 'Wholesale Distribution' : form.industry,
          phone: form.phone.trim(),
          address: form.address.trim(),
          upi_id: form.upi_id.trim(),
          password: form.password,
        });
        toast.success('Account created! Follow the quick setup steps on your dashboard.');
        navigate(res?.business?.business_type === 'supplier' ? '/supplier' : '/dashboard', {
          replace: true,
        });
      }
    } catch (err) {
      setApiError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const setField = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const roleNotes = {
    shopkeeper:
      'For retail / karyana shop owners: buy stock from suppliers, sell to walk-in customers, print bills, and track profit.',
    supplier:
      'For wholesale distributors: list products with wholesale prices, accept shopkeeper orders, dispatch deliveries, and verify payments.',
    employee:
      'For shop cashiers / staff: join an existing shop using an authorized Invite Code from your Shop Owner.',
  };

  return (
    <div className="auth-page">
      <div className="auth-aside">
        <Link to="/" className="brand-mark">
          <div className="brand-icon">
            <Box size={19} />
          </div>
          <span>StockMaster</span>
        </Link>

        <div>
          <h1 style={{ color: '#ffffff', fontSize: '2rem', marginBottom: 14 }}>
            Choose the account built for your role.
          </h1>
          <p style={{ color: '#cbd5e1', maxWidth: 430 }}>
            Shopkeepers and Suppliers get separate tailored portals. Walk-in customers never need to
            register, and Shop Employees join securely with an owner invite code.
          </p>
        </div>

        <div style={{ fontSize: '0.84rem', color: '#94a3b8' }}>
          Password policy: minimum 8 characters with uppercase, lowercase, and numeric digits.
        </div>
      </div>

      <div className="auth-main">
        <div className="card auth-card" style={{ maxWidth: 540 }}>
          <div style={{ marginBottom: 16 }}>
            <h2 style={{ fontSize: '1.5rem' }}>Create Account</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginTop: 4 }}>
              Select your account type first:
            </p>
          </div>

          <div className="role-grid" style={{ marginBottom: 12 }}>
            <button
              type="button"
              className={`role-choice ${accountMode === 'shopkeeper' ? 'selected' : ''}`}
              onClick={() => setAccountMode('shopkeeper')}
            >
              <Store size={18} color="var(--primary)" />
              <strong style={{ fontSize: '0.86rem' }}>Shopkeeper</strong>
              <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                Own a retail shop
              </span>
            </button>
            <button
              type="button"
              className={`role-choice ${accountMode === 'supplier' ? 'selected' : ''}`}
              onClick={() => setAccountMode('supplier')}
            >
              <Truck size={18} color="var(--success)" />
              <strong style={{ fontSize: '0.86rem' }}>Supplier</strong>
              <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                Wholesale distributor
              </span>
            </button>
            <button
              type="button"
              className={`role-choice ${accountMode === 'employee' ? 'selected' : ''}`}
              onClick={() => setAccountMode('employee')}
            >
              <Users size={18} color="var(--warning)" />
              <strong style={{ fontSize: '0.86rem' }}>Shop Employee</strong>
              <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                Join via invite code
              </span>
            </button>
          </div>

          <div className="alert-banner info" style={{ marginBottom: 14, fontSize: '0.82rem' }}>
            {roleNotes[accountMode]}
          </div>

          {apiError && (
            <div className="alert-banner danger">
              <span>{apiError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="form-grid">
            <div className="form-group">
              <label className="form-label" htmlFor="reg-name">
                Full Name<span className="form-required">*</span>
              </label>
              <input
                id="reg-name"
                className={`form-control ${errors.name ? 'error' : ''}`}
                value={form.name}
                onChange={setField('name')}
                placeholder="Rajat Sharma"
              />
              {errors.name && <span className="form-error">{errors.name}</span>}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-phone">
                Phone Number
              </label>
              <input
                id="reg-phone"
                className="form-control"
                value={form.phone}
                onChange={setField('phone')}
                placeholder="+91 98765 43210"
              />
            </div>

            <div className="form-group full">
              <label className="form-label" htmlFor="reg-email">
                Email Address<span className="form-required">*</span>
              </label>
              <input
                id="reg-email"
                type="email"
                className={`form-control ${errors.email ? 'error' : ''}`}
                value={form.email}
                onChange={setField('email')}
                placeholder="you@example.com"
              />
              {errors.email && <span className="form-error">{errors.email}</span>}
            </div>

            {accountMode === 'employee' ? (
              <div className="form-group full">
                <label className="form-label" htmlFor="reg-invite">
                  Authorized Shop Invite Code<span className="form-required">*</span>
                </label>
                <input
                  id="reg-invite"
                  className={`form-control mono ${errors.invite_code ? 'error' : ''}`}
                  value={form.invite_code}
                  onChange={setField('invite_code')}
                  placeholder="e.g. SM-A1B2C3 (ask your Shop Owner)"
                />
                {errors.invite_code && <span className="form-error">{errors.invite_code}</span>}
              </div>
            ) : (
              <>
                <div className="form-group">
                  <label className="form-label" htmlFor="reg-biz">
                    {accountMode === 'supplier' ? 'Distributor Name' : 'Shop / Store Name'}
                    <span className="form-required">*</span>
                  </label>
                  <input
                    id="reg-biz"
                    className={`form-control ${errors.business_name ? 'error' : ''}`}
                    value={form.business_name}
                    onChange={setField('business_name')}
                    placeholder={
                      accountMode === 'supplier'
                        ? 'Rajat Beverages Distributor'
                        : 'Rajat Karyana Store'
                    }
                  />
                  {errors.business_name && (
                    <span className="form-error">{errors.business_name}</span>
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="reg-upi">
                    Your UPI ID (Optional — for direct payments)
                  </label>
                  <input
                    id="reg-upi"
                    className="form-control mono"
                    value={form.upi_id}
                    onChange={setField('upi_id')}
                    placeholder="yourname@okicici"
                  />
                </div>

                <div className="form-group full">
                  <label className="form-label" htmlFor="reg-address">
                    Shop / Warehouse Address
                  </label>
                  <input
                    id="reg-address"
                    className="form-control"
                    value={form.address}
                    onChange={setField('address')}
                    placeholder="Shop 14, Main Market Road, City"
                  />
                </div>
              </>
            )}

            <div className="form-group">
              <label className="form-label" htmlFor="reg-pw">
                Password<span className="form-required">*</span>
              </label>
              <input
                id="reg-pw"
                type="password"
                className={`form-control ${errors.password ? 'error' : ''}`}
                value={form.password}
                onChange={setField('password')}
                placeholder="Min 8 chars, Aa1"
              />
              {errors.password && <span className="form-error">{errors.password}</span>}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-cpw">
                Confirm Password<span className="form-required">*</span>
              </label>
              <input
                id="reg-cpw"
                type="password"
                className={`form-control ${errors.confirmPassword ? 'error' : ''}`}
                value={form.confirmPassword}
                onChange={setField('confirmPassword')}
                placeholder="Re-enter password"
              />
              {errors.confirmPassword && (
                <span className="form-error">{errors.confirmPassword}</span>
              )}
            </div>

            <div className="form-group full" style={{ marginTop: 6 }}>
              <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
                <UserPlus size={17} />
                {submitting
                  ? 'Creating account...'
                  : accountMode === 'employee'
                  ? 'Join Existing Shop'
                  : accountMode === 'supplier'
                  ? 'Create Supplier Account'
                  : 'Create Shopkeeper Account'}
              </button>
            </div>
          </form>

          <p
            style={{
              marginTop: 18,
              textAlign: 'center',
              fontSize: '0.88rem',
              color: 'var(--text-secondary)',
            }}
          >
            Already have an account?{' '}
            <Link to="/login" style={{ color: 'var(--primary-text)', fontWeight: 600 }}>
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
