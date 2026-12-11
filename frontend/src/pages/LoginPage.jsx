import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Box, Eye, EyeOff, LogIn, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { validateEmail } from '../utils/validators';

export function LoginPage() {
  const { login, demoLogin, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const destination = location.state?.from?.pathname || '/dashboard';

  useEffect(() => {
    if (isAuthenticated) {
      navigate(destination, { replace: true });
    }
  }, [isAuthenticated, navigate, destination]);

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
      await login(email.trim(), password);
      toast.success('Welcome back to StockMaster.');
      navigate(destination, { replace: true });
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
      await demoLogin(mode);
      toast.success(
        mode === 'viewer'
          ? 'Signed into isolated Demo Store as Staff Viewer.'
          : 'Signed into isolated Demo Store as Admin.'
      );
      navigate('/dashboard', { replace: true });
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
            Real-time inventory control, zero guesswork.
          </h1>
          <p style={{ color: '#cbd5e1', maxWidth: 420 }}>
            Monitor stock valuations, automate reorder alerts, receive purchase orders
            idempotently, and export audit-ready reports.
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, fontWeight: 600 }}>
            <ShieldCheck size={17} color="#60a5fa" />
            Safe Recruiter Demo Sandbox
          </div>
          <p style={{ fontSize: '0.84rem', color: '#94a3b8' }}>
            Demo sign-in uses an isolated demo business workspace so evaluators can test every
            module freely without impacting live user accounts.
          </p>
        </div>
      </div>

      <div className="auth-main">
        <div className="card auth-card">
          <div style={{ marginBottom: 22 }}>
            <h2 style={{ fontSize: '1.5rem' }}>Sign in to StockMaster</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: 4 }}>
              Enter your credentials or launch the isolated demo workspace.
            </p>
          </div>

          {(error || searchParams.get('demo') === 'true') && (
            <div className={`alert-banner ${error ? 'danger' : 'info'}`}>
              <span>
                {error ||
                  'Recruiter mode: click either Demo button below to inspect StockMaster immediately.'}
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
                placeholder="you@company.com"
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
              margin: '20px 0 14px',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              color: 'var(--text-muted)',
              fontSize: '0.78rem',
            }}
          >
            <div style={{ flex: 1, height: 1, background: 'var(--border-color)' }} />
            OR TRY DEMO ACCOUNT
            <div style={{ flex: 1, height: 1, background: 'var(--border-color)' }} />
          </div>

          <div className="grid-2" style={{ gap: 10 }}>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={submitting}
              onClick={() => handleDemo('admin')}
            >
              Demo Admin
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={submitting}
              onClick={() => handleDemo('viewer')}
            >
              Demo Staff
            </button>
          </div>

          <p
            style={{
              marginTop: 22,
              textAlign: 'center',
              fontSize: '0.88rem',
              color: 'var(--text-secondary)',
            }}
          >
            New business?{' '}
            <Link to="/register" style={{ color: 'var(--primary-text)', fontWeight: 600 }}>
              Create workspace
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
