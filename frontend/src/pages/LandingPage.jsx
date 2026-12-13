import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Box,
  CheckCircle2,
  ClipboardCheck,
  Languages,
  Layers,
  Moon,
  Printer,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Store,
  Sun,
  TrendingUp,
  Truck,
  Users,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

export function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const { isAuthenticated, isSupplier } = useAuth();
  const { lang, toggleLang } = useLanguage();

  const cycleSteps = [
    {
      num: '01',
      icon: Truck,
      title: 'Supplier Lists Wholesale Stock',
      desc: 'Distributors publish wholesale products, sizes, available quantities, and wholesale prices.',
    },
    {
      num: '02',
      icon: ShoppingBag,
      title: 'Shopkeeper Buys & Receives',
      desc: 'Shopkeepers order from the B2B Marketplace, track dispatch, and confirm delivery to auto-increase stock.',
    },
    {
      num: '03',
      icon: ShoppingCart,
      title: 'Fast POS Billing & Direct Pay',
      desc: 'Customers pay the shopkeeper directly via Cash, Card, or dynamic shop UPI QR, and receive a printed bill.',
    },
    {
      num: '04',
      icon: TrendingUp,
      title: 'Auto Stock & Profit Reports',
      desc: 'Every sale deducts stock, records COGS, and updates Today’s Sales, Gross Profit, and Low-Stock Alerts.',
    },
  ];

  const accountTypes = [
    {
      icon: Store,
      title: 'Shopkeeper / Shop Owner',
      desc: 'Buy wholesale goods from suppliers, manage shop inventory, run the POS Billing Counter, collect direct payments, invite staff, and track profit.',
    },
    {
      icon: Truck,
      title: 'Supplier / Distributor',
      desc: 'Publish wholesale products and prices, accept or reject shopkeeper orders, pack and dispatch deliveries, and verify incoming payments.',
    },
    {
      icon: Users,
      title: 'Shop Employee (Cashier)',
      desc: 'Join an existing shop using an authorized invite code from the shop owner to bill customers, print receipts, and check stock safely.',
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
            <div>
              <div>StockMaster</div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                Smart Retail &amp; POS System
              </div>
            </div>
          </Link>

          <nav className="landing-links" aria-label="Landing navigation">
            <a href="#workflow">Business Cycle</a>
            <a href="#accounts">Account Types</a>
            <a href="#features">POS &amp; Payments</a>
            <a href="#preview">Demo Preview</a>
          </nav>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={toggleLang}
              aria-label="Toggle language"
            >
              <Languages size={14} />
              {lang === 'en' ? 'हिंदी' : 'EN'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-icon"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>
            {isAuthenticated ? (
              <Link to={isSupplier ? '/supplier' : '/dashboard'} className="btn btn-primary">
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
              <Store size={15} />
              Smart Retail Management &amp; POS System
            </div>
            <h1 className="hero-title">
              From wholesale supplier to customer bill — one clear retail workflow.
            </h1>
            <p className="hero-desc">
              StockMaster connects Distributors and Karyana / Retail Shopkeepers on one platform.
              Order wholesale stock, confirm deliveries, bill walk-in customers with Cash or direct
              UPI QR codes, print 58mm/80mm/A4 bills, and track real net profit automatically.
            </p>
            <div className="hero-cta">
              <Link to="/register" className="btn btn-primary btn-lg">
                Create Shop or Supplier Account
                <ArrowRight size={18} />
              </Link>
              <Link to="/login?demo=true" className="btn btn-secondary btn-lg">
                Try Interactive Demo
              </Link>
            </div>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 16,
                fontSize: '0.86rem',
                color: 'var(--text-secondary)',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={16} color="var(--success)" /> Direct Shopkeeper &amp; Supplier UPI QR
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={16} color="var(--success)" /> No Customer Account Needed
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={16} color="var(--success)" /> Thermal &amp; A4 Bill Printing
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
                Example Cycle: Rajat Karyana Store &amp; Coca-Cola 750ml
              </span>
            </div>
            <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="card" style={{ padding: 14 }}>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  1. Supplier Wholesale Listing (Rajat Beverages Distributor)
                </div>
                <div style={{ fontWeight: 700, marginTop: 4 }}>
                  Coca-Cola 750ml — 500 bottles @ ₹35.00 wholesale
                </div>
              </div>
              <div className="card" style={{ padding: 14 }}>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  2. Shopkeeper Buys &amp; Receives Delivery
                </div>
                <div style={{ fontWeight: 700, marginTop: 4 }}>
                  Orders 50 bottles (₹1,750) → Delivery Confirmed → Shop Stock: 50
                </div>
              </div>
              <div className="card" style={{ padding: 14 }}>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  3. Customer POS Bill @ ₹40/bottle
                </div>
                <div style={{ fontWeight: 700, marginTop: 4, color: 'var(--success-text)' }}>
                  5 sold = ₹200 Bill • Stock left: 45 • COGS: ₹175 • Gross Profit: ₹25
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="workflow" className="landing-section">
        <div className="landing-container">
          <div className="section-heading">
            <h2>Complete 4-Step Retail &amp; Supply Chain Cycle</h2>
            <p>
              Every action clearly shows who initiates it, where the money goes, and how inventory
              updates automatically.
            </p>
          </div>
          <div className="grid-4">
            {cycleSteps.map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.num} className="card card-interactive card-body">
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                    <div className="kpi-icon primary">
                      <Icon size={20} />
                    </div>
                    <span className="mono" style={{ fontWeight: 700, color: 'var(--text-muted)' }}>
                      {s.num}
                    </span>
                  </div>
                  <h3 style={{ fontSize: '1rem', marginBottom: 8 }}>{s.title}</h3>
                  <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>{s.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section id="accounts" className="landing-section" style={{ background: 'var(--bg-surface)' }}>
        <div className="landing-container">
          <div className="section-heading">
            <h2>Three Clear Account Types (Plus Walk-In Customers)</h2>
            <p>
              Customers visiting your physical shop never need an account. Staff members join safely
              through owner-issued invite codes.
            </p>
          </div>
          <div className="grid-3">
            {accountTypes.map((acc) => {
              const Icon = acc.icon;
              return (
                <div key={acc.title} className="card card-body">
                  <div className="kpi-icon success" style={{ marginBottom: 12 }}>
                    <Icon size={20} />
                  </div>
                  <h3 style={{ fontSize: '1.05rem', marginBottom: 8 }}>{acc.title}</h3>
                  <p style={{ fontSize: '0.89rem', color: 'var(--text-secondary)' }}>{acc.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section id="features" className="landing-section">
        <div className="landing-container">
          <div className="section-heading">
            <h2>Built for Everyday Shopkeepers &amp; Fast Billing</h2>
            <p>
              Direct-to-merchant payments, thermal receipt printing, and strict inventory accuracy.
            </p>
          </div>
          <div className="grid-3">
            <div className="card card-body">
              <div className="kpi-icon primary" style={{ marginBottom: 12 }}>
                <QrCode size={20} />
              </div>
              <h3 style={{ fontSize: '1rem', marginBottom: 6 }}>Direct UPI QR &amp; Cash Billing</h3>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                Money goes 100% directly to the Shopkeeper or Supplier UPI ID. No third-party
                gateway fees or pooled developer accounts.
              </p>
            </div>
            <div className="card card-body">
              <div className="kpi-icon info" style={{ marginBottom: 12 }}>
                <Printer size={20} />
              </div>
              <h3 style={{ fontSize: '1rem', marginBottom: 6 }}>58mm / 80mm / A4 Print Bills</h3>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                Print clean retail receipts immediately after payment or reprint any past bill
                without re-deducting inventory.
              </p>
            </div>
            <div className="card card-body">
              <div className="kpi-icon warning" style={{ marginBottom: 12 }}>
                <ClipboardCheck size={20} />
              </div>
              <h3 style={{ fontSize: '1rem', marginBottom: 6 }}>Atomic Stock &amp; Profit Accuracy</h3>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                Weighted Average Costing, duplicate bill prevention, negative-stock guards, and
                real Gross &amp; Net Profit analytics.
              </p>
            </div>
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
            <span>• Smart Retail Management &amp; POS System</span>
          </div>
          <div style={{ display: 'flex', gap: 20 }}>
            <Link to="/login">Login</Link>
            <Link to="/register">Register</Link>
            <Link to="/login?demo=true">Demo Accounts</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
