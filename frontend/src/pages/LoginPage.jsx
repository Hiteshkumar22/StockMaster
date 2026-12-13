import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Box, Eye, EyeOff, LogIn, ShieldCheck, Store, Truck, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { validateEmail } from '../utils/validators';

export function LoginPage() {
  const { login, demoLogin, isAuthenticated, isSupplier } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const defaultRoute = isSupplier ? '/supplier' : '/dashboard';
  const destination = location.state?.from?.pathname || defaultRoute;

  useEffect(() => {
    if (isAuthenticated) {
      navigate(isSupplier ? '/supplier' : destination, { replace: true });
    }
  }, [isAuthenticated, isSupplier, navigate, destination]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const emailErr = validateEmail(email);
    if (emailErr) {
      setError(emailErr);
      return;
    }
    if (!password) {
      setError('Password is required.');
      return;
    }

    try {
      setError('');
      setSubmitting(true);
      const data = await login(email.trim(), password);
      toast.success('Welcome back to StockMaster.');
      const nextRoute =
        data?.business?.business_type === 'supplier' ? '/supplier' : '/dashboard';
      navigate(nextRoute, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async (mode) => {
    try {
      setError('');
      setSubmitting(true);
      const data = await demoLogin(mode);
      const label =
        mode === 'supplier'
          ? 'Rajat Beverages Distributor (Demo Supplier)'
          : mode === 'employee'
          ? 'Rajat Karyana Store (Demo Employee)'
          : 'Rajat Karyana Store (Demo Shopkeeper)';
      toast.success(`Signed into ${label}.`);
      const nextRoute =
        data?.business?.business_type === 'supplier' ? '/supplier' : '/dashboard';
      navigate(nextRoute, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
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
            Smart Retail Management &amp; POS System
          </h1>
          <p style={{ color: '#cbd5e1', maxWidth: 430 }}>
            Log in as a Shopkeeper, Supplier/Distributor, or Shop Employee. Walk-in customers at
            physical stores never need an account.
          </p>
        </div>

        <div
          style={{
            padding: 18,
            borderRadius: 'var(--radius-lg)',
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.1)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginBottom: 6,
              fontWeight: 600,
            }}
          >
            <ShieldCheck size={17} color="#60a5fa" />
            Interactive Recruiter Demo Accounts
          </div>
          <p style={{ fontSize: '0.84rem', color: '#94a3b8' }}>
            Test the live Coca-Cola 750ml cycle across <strong>Demo Shopkeeper</strong> (Rajat
            Karyana Store), <strong>Demo Supplier</strong> (Rajat Beverages Distributor), and{' '}
            <strong>Demo Employee</strong> using isolated sample data and simulated QR codes.
          </p>
        </div>
      </div>

      <div className="auth-main">
        <div className="card auth-card" style={{ maxWidth: 480 }}>
          <div style={{ marginBottom: 20 }}>
            <h2 style={{ fontSize: '1.5rem' }}>Sign in to StockMaster</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: 4 }}>
              Enter your account credentials or test one of our three isolated demo roles.
            </p>
          </div>

          {(error || searchParams.get('demo') === 'true') && (
            <div className={`alert-banner ${error ? 'danger' : 'info'}`}>
              <span>
                {error ||
                  'Choose Demo Shopkeeper, Demo Supplier, or Demo Employee below to explore the full retail cycle.'}
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="form-group">
              <label className="form-label" htmlFor="login-email">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                className="form-control"
                placeholder="you@business.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="login-password">
                Password
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  id="login-password"
                  type={showPw ? 'text' : 'password'}
                  className="form-control"
                  style={{ paddingRight: 40 }}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  style={{ position: 'absolute', right: 4, top: 3 }}
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-lg"
              disabled={submitting}
              style={{ marginTop: 4 }}
            >
              <LogIn size={17} />
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div
            style={{
              margin: '20px 0 12px',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              color: 'var(--text-muted)',
              fontSize: '0.76rem',
            }}
          >
            <div style={{ flex: 1, height: 1, background: 'var(--border-color)' }} />
            TRY ISOLATED DEMO ACCOUNTS
            <div style={{ flex: 1, height: 1, background: 'var(--border-color)' }} />
          </div>

          <div className="role-grid">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={submitting}
              onClick={() => handleDemo('shopkeeper')}
              style={{ flexDirection: 'column', padding: '10px 8px', height: 'auto' }}
            >
              <Store size={16} color="var(--primary)" />
              <span>Demo Shopkeeper</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={submitting}
              onClick={() => handleDemo('supplier')}
              style={{ flexDirection: 'column', padding: '10px 8px', height: 'auto' }}
            >
              <Truck size={16} color="var(--success)" />
              <span>Demo Supplier</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={submitting}
              onClick={() => handleDemo('employee')}
              style={{ flexDirection: 'column', padding: '10px 8px', height: 'auto' }}
            >
              <Users size={16} color="var(--warning)" />
              <span>Demo Employee</span>
            </button>
          </div>

          <p
            style={{
              marginTop: 20,
              textAlign: 'center',
              fontSize: '0.88rem',
              color: 'var(--text-secondary)',
            }}
          >
            New shop, supplier, or invited staff?{' '}
            <Link to="/register" style={{ color: 'var(--primary-text)', fontWeight: 600 }}>
              Create account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
