import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  BellRing,
  Box,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Layers,
  Lock,
  Moon,
  PackageCheck,
  RefreshCw,
  ScanBarcode,
  ShieldCheck,
  Sun,
  Truck,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

export function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const { isAuthenticated } = useAuth();

  const features = [
    {
      icon: PackageCheck,
      title: 'Product & SKU Catalog',
      desc: 'Track SKUs, purchase & selling prices, minimum thresholds, suppliers, and barcodes in one clean catalog.',
    },
    {
      icon: RefreshCw,
      title: 'Atomic Stock Operations',
      desc: 'Process stock-in, stock-out, and audit adjustments with concurrency-safe checks that prevent negative stock.',
    },
    {
      icon: BellRing,
      title: 'Smart Restock Alerts',
      desc: 'Automatic low-stock, out-of-stock, restock-needed, and pending purchase order alerts surfaced in real time.',
    },
    {
      icon: ClipboardCheck,
      title: 'Purchase Order Lifecycle',
      desc: 'Draft multi-item supplier orders, monitor pending deliveries, and receive stock atomically without double-counting.',
    },
    {
      icon: ScanBarcode,
      title: 'Barcode Scanner Ready',
      desc: 'Generate printable Code128 labels and look up items instantly using USB keyboard-wedge scanners or manual entry.',
    },
    {
      icon: BarChart3,
      title: 'Reports, CSV & PDF Export',
      desc: 'Generate inventory valuation, supplier performance, date-wise, and category-wise reports with instant CSV & PDF downloads.',
    },
  ];

  const steps = [
    {
      num: '01',
      title: 'Create Your Workspace',
      desc: 'Register your retail shop or warehouse to provision an isolated MongoDB Atlas workspace with Admin RBAC.',
    },
    {
      num: '02',
      title: 'Organize Catalog & Suppliers',
      desc: 'Add categories, link trusted suppliers, and import products with minimum stock alerts and generated barcodes.',
    },
    {
      num: '03',
      title: 'Track Movements & Reorder',
      desc: 'Record daily stock-in/out or receive purchase orders while dashboards, valuations, and alerts sync automatically.',
    },
  ];

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-canvas)' }}>
      <header className="landing-nav">
        <div className="landing-container landing-nav-inner">
          <Link to="/" className="brand-mark" style={{ color: 'var(--text-primary)' }}>
            <div className="brand-icon">
              <Box size={19} />
            </div>
            <span>StockMaster</span>
          </Link>

          <nav className="landing-links" aria-label="Landing navigation">
            <a href="#features">Features</a>
            <a href="#benefits">Benefits</a>
            <a href="#how-it-works">How It Works</a>
            <a href="#preview">Dashboard Preview</a>
          </nav>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              className="btn btn-secondary btn-icon"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>
            {isAuthenticated ? (
              <Link to="/dashboard" className="btn btn-primary">
                Open Dashboard
                <ArrowRight size={16} />
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn btn-secondary">
                  Log In
                </Link>
                <Link to="/register" className="btn btn-primary">
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <section className="hero-section">
        <div className="landing-container hero-grid">
          <div>
            <div className="hero-eyebrow">
              <Database size={15} />
              Cloud-Backed Real-Time Inventory Platform
            </div>
            <h1 className="hero-title">
              Precision inventory control for modern retail &amp; warehouses.
            </h1>
            <p className="hero-desc">
              StockMaster unifies product catalogs, atomic stock movements, supplier purchase
              orders, barcode lookups, and financial valuation reports on MongoDB Atlas —
              eliminating stockouts and manual spreadsheet errors.
            </p>
            <div className="hero-cta">
              <Link to="/register" className="btn btn-primary btn-lg">
                Start Free Workspace
                <ArrowRight size={18} />
              </Link>
              <Link to="/login?demo=true" className="btn btn-secondary btn-lg">
                Explore Live Demo
              </Link>
            </div>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 18,
                fontSize: '0.86rem',
                color: 'var(--text-secondary)',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={16} color="var(--success)" /> Role-Based Access Control
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={16} color="var(--success)" /> Zero Negative Stock Guarantee
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={16} color="var(--success)" /> CSV &amp; PDF Reports
              </span>
            </div>
          </div>

          <div id="preview" className="preview-window">
            <div className="preview-chrome">
              <span className="chrome-dot" style={{ background: '#ef4444' }} />
              <span className="chrome-dot" style={{ background: '#f59e0b' }} />
              <span className="chrome-dot" style={{ background: '#10b981' }} />
              <span
                style={{
                  marginLeft: 8,
                  fontSize: '0.76rem',
                  color: 'var(--text-muted)',
                  fontFamily: 'var(--font-mono)',
                }}
              >
                app.stockmaster / dashboard
              </span>
            </div>
            <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="grid-2" style={{ gap: 12 }}>
                <div className="card" style={{ padding: 14 }}>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    Inventory Valuation
                  </div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 700, marginTop: 4 }}>
                    ₹3,84,920.00
                  </div>
                  <span className="badge badge-success" style={{ marginTop: 6 }}>
                    Live MongoDB Sync
                  </span>
                </div>
                <div className="card" style={{ padding: 14 }}>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    Active Alerts
                  </div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 700, marginTop: 4 }}>
                    5 Actionable
                  </div>
                  <span className="badge badge-warning" style={{ marginTop: 6 }}>
                    Auto-Generated
                  </span>
                </div>
              </div>

              <div className="card" style={{ padding: 14 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    marginBottom: 10,
                    fontSize: '0.82rem',
                    fontWeight: 600,
                  }}
                >
                  <span>7-Day Stock Flow</span>
                  <span style={{ color: 'var(--success-text)' }}>In vs Out</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 84 }}>
                  {[58, 76, 44, 92, 68, 84, 72].map((h, i) => (
                    <div
                      key={i}
                      style={{
                        flex: 1,
                        display: 'flex',
                        gap: 3,
                        alignItems: 'flex-end',
                        height: '100%',
                      }}
                    >
                      <div
                        style={{
                          flex: 1,
                          height: `${h}%`,
                          background: 'var(--success)',
                          borderRadius: '4px 4px 0 0',
                        }}
                      />
                      <div
                        style={{
                          flex: 1,
                          height: `${Math.max(22, h - 22)}%`,
                          background: 'var(--primary)',
                          borderRadius: '4px 4px 0 0',
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="landing-section">
        <div className="landing-container">
          <div className="section-heading">
            <h2>Everything required to run stock operations cleanly</h2>
            <p>
              Built with modular REST APIs, transactional safety, and an uncluttered interface
              crafted for speed on desktop, tablet, and mobile.
            </p>
          </div>
          <div className="grid-3">
            {features.map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="card card-interactive card-body">
                  <div className="kpi-icon primary" style={{ marginBottom: 14 }}>
                    <Icon size={20} />
                  </div>
                  <h3 style={{ fontSize: '1.05rem', marginBottom: 8 }}>{feat.title}</h3>
                  <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>{feat.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section id="benefits" className="landing-section" style={{ background: 'var(--bg-surface)' }}>
        <div className="landing-container">
          <div className="section-heading">
            <h2>Engineered for data accuracy and security</h2>
            <p>
              Backend-enforced authorization and atomic MongoDB operations protect your business
              metrics against race conditions and unauthorized changes.
            </p>
          </div>
          <div className="grid-3">
            <div className="card card-body">
              <div className="kpi-icon success" style={{ marginBottom: 12 }}>
                <ShieldCheck size={20} />
              </div>
              <h3 style={{ fontSize: '1rem', marginBottom: 6 }}>Multi-Role Governance</h3>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                Separate Admin, Manager, and Employee permissions enforced at every Flask API
                endpoint with bcrypt hashing and signed JWT sessions.
              </p>
            </div>
            <div className="card card-body">
              <div className="kpi-icon warning" style={{ marginBottom: 12 }}>
                <Lock size={20} />
              </div>
              <h3 style={{ fontSize: '1rem', marginBottom: 6 }}>Idempotent Transactions</h3>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                Idempotency keys and atomic status transitions prevent duplicate stock deductions
                and double-received purchase orders.
              </p>
            </div>
            <div className="card card-body">
              <div className="kpi-icon info" style={{ marginBottom: 12 }}>
                <Truck size={20} />
              </div>
              <h3 style={{ fontSize: '1rem', marginBottom: 6 }}>End-to-End Audit Trail</h3>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                Every product edit, stock adjustment, and PO receipt records the responsible user
                and UTC timestamp automatically.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="landing-section">
        <div className="landing-container">
          <div className="section-heading">
            <h2>How StockMaster works</h2>
            <p>Go from manual spreadsheets to live cloud inventory tracking in three steps.</p>
          </div>
          <div className="grid-3">
            {steps.map((s) => (
              <div key={s.num} className="card card-body">
                <div
                  className="mono"
                  style={{
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    color: 'var(--primary-text)',
                    marginBottom: 10,
                  }}
                >
                  STEP {s.num}
                </div>
                <h3 style={{ fontSize: '1.05rem', marginBottom: 8 }}>{s.title}</h3>
                <p style={{ fontSize: '0.89rem', color: 'var(--text-secondary)' }}>{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="landing-footer">
        <div
          className="landing-container"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Layers size={18} color="var(--primary)" />
            <strong>StockMaster</strong>
            <span>• Real-Time Inventory Management System</span>
          </div>
          <div style={{ display: 'flex', gap: 20 }}>
            <Link to="/login">Login</Link>
            <Link to="/register">Register</Link>
            <Link to="/login?demo=true">Live Demo</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
