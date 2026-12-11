import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Box, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { validateEmail, validatePassword, validateRequired } from '../utils/validators';

export function RegisterPage() {
  const { register, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    business_name: '',
    industry: 'Retail & Wholesale',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/dashboard', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const validate = () => {
    const next = {};
    const nameErr = validateRequired(form.name, 'Full name');
    if (nameErr) next.name = nameErr;

    const bizErr = validateRequired(form.business_name, 'Business name');
    if (bizErr) next.business_name = bizErr;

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
      await register({
        name: form.name.trim(),
        email: form.email.trim(),
        business_name: form.business_name.trim(),
        industry: form.industry,
        phone: form.phone.trim(),
        password: form.password,
      });
      toast.success('Workspace created! Welcome to StockMaster.');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setApiError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const setField = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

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
            Launch your cloud inventory workspace in seconds.
          </h1>
          <p style={{ color: '#cbd5e1', maxWidth: 420 }}>
            Every registration provisions an isolated business tenant in MongoDB Atlas with
            full Admin control, team role invites, and automated alert monitoring.
          </p>
        </div>

        <div style={{ fontSize: '0.84rem', color: '#94a3b8' }}>
          Password policy: minimum 8 characters with uppercase, lowercase, and numeric digits.
        </div>
      </div>

      <div className="auth-main">
        <div className="card auth-card" style={{ maxWidth: 500 }}>
          <div style={{ marginBottom: 20 }}>
            <h2 style={{ fontSize: '1.5rem' }}>Create Business Account</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: 4 }}>
              Set up your store or warehouse workspace.
            </p>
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
                placeholder="Hitesh Kumar"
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
                Work Email<span className="form-required">*</span>
              </label>
              <input
                id="reg-email"
                type="email"
                className={`form-control ${errors.email ? 'error' : ''}`}
                value={form.email}
                onChange={setField('email')}
                placeholder="owner@business.com"
              />
              {errors.email && <span className="form-error">{errors.email}</span>}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-biz">
                Business / Store Name<span className="form-required">*</span>
              </label>
              <input
                id="reg-biz"
                className={`form-control ${errors.business_name ? 'error' : ''}`}
                value={form.business_name}
                onChange={setField('business_name')}
                placeholder="Metro Retail Hub"
              />
              {errors.business_name && <span className="form-error">{errors.business_name}</span>}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-ind">
                Industry
              </label>
              <select
                id="reg-ind"
                className="form-control"
                value={form.industry}
                onChange={setField('industry')}
              >
                <option value="Retail & Wholesale">Retail &amp; Wholesale</option>
                <option value="Supermarket & Grocery">Supermarket &amp; Grocery</option>
                <option value="Warehouse & Logistics">Warehouse &amp; Logistics</option>
                <option value="Electronics & Hardware">Electronics &amp; Hardware</option>
                <option value="Pharmacy & Healthcare">Pharmacy &amp; Healthcare</option>
              </select>
            </div>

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
                {submitting ? 'Creating workspace...' : 'Create Workspace'}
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
