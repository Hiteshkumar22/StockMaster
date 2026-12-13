import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  IndianRupee,
  Package,
  PackageX,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { formatCurrency, formatDateTime, formatNumber } from '../utils/formatters';
import { PageSkeleton } from '../components/common/Skeleton';
import { StatusBadge, StockStatusBadge } from '../components/common/StatusBadge';
import { PageGuide } from '../components/common/PageGuide';
import { BarChart } from '../components/charts/BarChart';
import { DonutChart } from '../components/charts/DonutChart';

export function DashboardPage() {
  const { currencySymbol, business, setBusiness, hasRole } = useAuth();
  const { syncVersion } = useSync();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const canManage = hasRole('Admin', 'Manager');

  const loadDashboard = useCallback(async () => {
    try {
      setError('');
      const res = await apiRequest('/api/dashboard');
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, syncVersion]);

  const dismissOnboarding = async () => {
    try {
      const res = await apiRequest('/api/auth/onboarding', {
        method: 'POST',
        body: { completed: true },
      });
      if (res.business) setBusiness(res.business);
    } catch {
      // non-fatal
    }
  };

  if (loading) return <PageSkeleton />;

  if (error) {
    return (
      <div className="alert-banner danger">
        <span>{error}</span>
        <button type="button" className="btn btn-secondary btn-sm" onClick={loadDashboard}>
          Retry
        </button>
      </div>
    );
  }

  const kpis = data?.kpis || {};
  const charts = data?.charts || {};

  const wizardSteps = [
    {
      num: '1',
      title: 'Business Profile',
      done: Boolean(business?.name),
      to: '/settings',
    },
    {
      num: '2',
      title: 'Payment UPI ID',
      done: Boolean(business?.upi_id),
      to: '/settings',
    },
    {
      num: '3',
      title: 'Add / Buy Products',
      done: (kpis.total_products || 0) > 0,
      to: '/marketplace',
    },
    {
      num: '4',
      title: 'Sell at POS Counter',
      done: (kpis.today_sales || 0) > 0,
      to: '/pos',
    },
    {
      num: '5',
      title: 'Print Customer Bills',
      done: (kpis.today_sales || 0) > 0,
      to: '/bills',
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Shopkeeper Dashboard</h1>
          <p className="page-subtitle">
            Live overview of your shop’s sales, profit, inventory, supplier orders, and alerts.
          </p>
        </div>
        <div className="header-actions">
          <Link to="/help" className="btn btn-secondary">
            Step-by-Step Tutorials
          </Link>
        </div>
      </div>

      <PageGuide
        purpose="Gives you an instant picture of today’s sales, profit, stock value, and pending deliveries."
        who="Shop Owners, Managers, and Employees (profit & supplier buying actions require Owner/Manager)."
        actionHint="Use Buy Products to order stock from suppliers, or Sell Products (POS) when a customer buys at your counter."
        resultHint="All counters below update automatically from MongoDB after every delivery or sale."
        nextStepLabel="Sell Products (POS)"
        nextStepTo="/pos"
      />

      {/* First-Time Setup Wizard */}
      {!business?.onboarding_completed && (
        <div className="card card-body" style={{ borderColor: 'var(--primary)' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              marginBottom: 12,
              flexWrap: 'wrap',
            }}
          >
            <div>
              <h2 className="card-title">First-Time Shop Setup Guide (5 Easy Steps)</h2>
              <div className="card-subtitle">
                Complete these steps to start buying from suppliers and billing walk-in customers.
              </div>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={dismissOnboarding}>
              Dismiss Wizard
            </button>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: 10,
            }}
          >
            {wizardSteps.map((st) => (
              <Link
                key={st.num}
                to={st.to}
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-color)',
                  background: st.done ? 'var(--success-soft)' : 'var(--bg-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: '0.84rem',
                  fontWeight: 600,
                }}
              >
                <CheckCircle2
                  size={16}
                  color={st.done ? 'var(--success)' : 'var(--text-muted)'}
                />
                <span>
                  {st.num}. {st.title}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Priority Hero Actions: Buy Products & Sell Products */}
      <div className="grid-2">
        <Link
          to="/pos"
          className="quick-action-card"
          style={{ borderLeft: '5px solid var(--success)' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div className="kpi-icon success" style={{ width: 48, height: 48 }}>
              <ShoppingCart size={24} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.15rem' }}>Sell Products (Billing Counter / POS)</h2>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: 3 }}>
                Scan or search items, take Cash / direct UPI QR / Card, deduct stock &amp; print bill.
              </p>
            </div>
          </div>
          <ArrowRight size={20} color="var(--success)" />
        </Link>

        {canManage ? (
          <Link
            to="/marketplace"
            className="quick-action-card"
            style={{ borderLeft: '5px solid var(--primary)' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div className="kpi-icon primary" style={{ width: 48, height: 48 }}>
                <ShoppingBag size={24} />
              </div>
              <div>
                <h2 style={{ fontSize: '1.15rem' }}>Buy Products (B2B Marketplace)</h2>
                <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: 3 }}>
                  Browse registered suppliers, add wholesale packs to cart, and place live orders.
                </p>
              </div>
            </div>
            <ArrowRight size={20} color="var(--primary)" />
          </Link>
        ) : (
          <Link
            to="/bills"
            className="quick-action-card"
            style={{ borderLeft: '5px solid var(--primary)' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div className="kpi-icon primary" style={{ width: 48, height: 48 }}>
                <ClipboardList size={24} />
              </div>
              <div>
                <h2 style={{ fontSize: '1.15rem' }}>Customer Bills &amp; Reprints</h2>
                <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: 3 }}>
                  View completed shop bills and reprint thermal or A4 receipts anytime.
                </p>
              </div>
            </div>
            <ArrowRight size={20} color="var(--primary)" />
          </Link>
        )}
      </div>

      {/* 8 Requested Business Statistics */}
      <div className="grid-4">
        <div className="card kpi-card card-interactive">
          <div className="kpi-top">
            <span className="kpi-label">Today’s Sales</span>
            <div className="kpi-icon success">
              <IndianRupee size={18} />
            </div>
          </div>
          <div className="kpi-value">{formatCurrency(kpis.today_sales, currencySymbol)}</div>
          <div className="kpi-meta">Direct POS revenue collected today</div>
        </div>

        <div className="card kpi-card card-interactive">
          <div className="kpi-top">
            <span className="kpi-label">Today’s Gross Profit</span>
            <div className="kpi-icon primary">
              <TrendingUp size={18} />
            </div>
          </div>
          <div className="kpi-value">
            {formatCurrency(kpis.today_gross_profit, currencySymbol)}
          </div>
          <div className="kpi-meta">Sales revenue minus Cost of Goods Sold</div>
        </div>

        <div className="card kpi-card card-interactive">
          <div className="kpi-top">
            <span className="kpi-label">Available Products</span>
            <div className="kpi-icon info">
              <Package size={18} />
            </div>
          </div>
          <div className="kpi-value">{formatNumber(kpis.total_products)}</div>
          <div className="kpi-meta">{formatNumber(kpis.total_units)} total units in shop</div>
        </div>

        <div className="card kpi-card card-interactive">
          <div className="kpi-top">
            <span className="kpi-label">Total Inventory Value</span>
            <div className="kpi-icon success">
              <IndianRupee size={18} />
            </div>
          </div>
          <div className="kpi-value">
            {formatCurrency(kpis.total_inventory_value, currencySymbol)}
          </div>
          <div className="kpi-meta">
            Retail worth: {formatCurrency(kpis.total_retail_value, currencySymbol)}
          </div>
        </div>

        <div className="card kpi-card card-interactive">
          <div className="kpi-top">
            <span className="kpi-label">Pending Purchase Orders</span>
            <div className="kpi-icon primary">
              <ClipboardList size={18} />
            </div>
          </div>
          <div className="kpi-value">{formatNumber(kpis.pending_purchase_orders)}</div>
          <div className="kpi-meta">
            <Link to="/purchase-orders" style={{ color: 'var(--primary-text)', fontWeight: 600 }}>
              Track &amp; Receive Delivery →
            </Link>
          </div>
        </div>

        <div className="card kpi-card card-interactive">
          <div className="kpi-top">
            <span className="kpi-label">Low-Stock Products</span>
            <div className="kpi-icon warning">
              <AlertTriangle size={18} />
            </div>
          </div>
          <div className="kpi-value">{formatNumber(kpis.low_stock_count)}</div>
          <div className="kpi-meta">At or below minimum alert level</div>
        </div>

        <div className="card kpi-card card-interactive">
          <div className="kpi-top">
            <span className="kpi-label">Out-of-Stock Products</span>
            <div className="kpi-icon danger">
              <PackageX size={18} />
            </div>
          </div>
          <div className="kpi-value">{formatNumber(kpis.out_of_stock_count)}</div>
          <div className="kpi-meta">Need urgent supplier reorder</div>
        </div>

        <div className="card kpi-card card-interactive">
          <div className="kpi-top">
            <span className="kpi-label">Pending Supplier Payments</span>
            <div className="kpi-icon warning">
              <Wallet size={18} />
            </div>
          </div>
          <div className="kpi-value">
            {formatCurrency(kpis.pending_supplier_payments, currencySymbol)}
          </div>
          <div className="kpi-meta">Unpaid or unconfirmed PO balances</div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">7-Day Stock Flow (Received vs Sold)</h2>
              <div className="card-subtitle">Units entering and leaving your shop</div>
            </div>
          </div>
          <div className="card-body">
            <BarChart data={charts.stock_movement_7d || []} />
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Stock Health Breakdown</h2>
              <div className="card-subtitle">Healthy vs Low Stock vs Out of Stock SKUs</div>
            </div>
          </div>
          <div className="card-body">
            <DonutChart
              data={charts.stock_health || []}
              labelKey="label"
              valueKey="value"
              centerLabel="SKUs"
              formatValue={(v) => `${v} SKUs`}
            />
          </div>
        </div>
      </div>

      {/* Low Stock Watchlist & Recent Transactions */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Low &amp; Out-of-Stock Products</h2>
              <div className="card-subtitle">Reorder soon so customers don’t leave empty-handed</div>
            </div>
            <Link to="/marketplace" className="btn btn-primary btn-sm">
              Quick Reorder
            </Link>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Qty Left</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {(data?.low_stock_products || []).length === 0 ? (
                  <tr>
                    <td colSpan={3} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                      All shop products are well-stocked!
                    </td>
                  </tr>
                ) : (
                  data.low_stock_products.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{p.name}</div>
                        <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {p.sku} • Min {p.min_stock_level}
                        </div>
                      </td>
                      <td className="mono" style={{ fontWeight: 700 }}>
                        {p.quantity}
                      </td>
                      <td>
                        <StockStatusBadge quantity={p.quantity} minLevel={p.min_stock_level} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Recent Stock Movements</h2>
              <div className="card-subtitle">Deliveries received and customer sales</div>
            </div>
            <Link to="/inventory" className="btn btn-ghost btn-sm">
              View All
            </Link>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Type</th>
                  <th>Qty</th>
                  <th>By</th>
                </tr>
              </thead>
              <tbody>
                {(data?.recent_transactions || []).length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                      No stock movements yet.
                    </td>
                  </tr>
                ) : (
                  data.recent_transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{tx.product_name}</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                          {formatDateTime(tx.created_at)}
                        </div>
                      </td>
                      <td>
                        <StatusBadge status={tx.type} />
                      </td>
                      <td
                        className="mono"
                        style={{
                          fontWeight: 700,
                          color: tx.quantity_change >= 0 ? 'var(--success-text)' : 'var(--danger-text)',
                        }}
                      >
                        {tx.quantity_change >= 0 ? `+${tx.quantity_change}` : tx.quantity_change}
                      </td>
                      <td style={{ fontSize: '0.82rem' }}>{tx.performed_by?.name || 'System'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
