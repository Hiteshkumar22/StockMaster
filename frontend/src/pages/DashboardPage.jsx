import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  IndianRupee,
  Package,
  PackageX,
  Tags,
  Truck,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { formatCurrency, formatDateTime, formatNumber } from '../utils/formatters';
import { PageSkeleton } from '../components/common/Skeleton';
import { StatusBadge, StockStatusBadge } from '../components/common/StatusBadge';
import { BarChart } from '../components/charts/BarChart';
import { DonutChart } from '../components/charts/DonutChart';

export function DashboardPage() {
  const { currencySymbol } = useAuth();
  const { syncVersion } = useSync();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <h1 className="page-title">Inventory Dashboard</h1>
          <p className="page-subtitle">
            Real-time operational metrics calculated directly from MongoDB Atlas.
          </p>
        </div>
        <div className="header-actions">
          <Link to="/inventory" className="btn btn-secondary">
            Record Stock Movement
          </Link>
          <Link to="/products" className="btn btn-primary">
            Manage Products
          </Link>
        </div>
      </div>

      {/* Top KPI Row */}
      <div className="grid-4">
        <div className="card kpi-card card-interactive">
          <div className="kpi-top">
            <span className="kpi-label">Total Products</span>
            <div className="kpi-icon primary">
              <Package size={19} />
            </div>
          </div>
          <div className="kpi-value">{formatNumber(kpis.total_products)}</div>
          <div className="kpi-meta">{formatNumber(kpis.total_units)} total units on hand</div>
        </div>

        <div className="card kpi-card card-interactive">
          <div className="kpi-top">
            <span className="kpi-label">Inventory Valuation</span>
            <div className="kpi-icon success">
              <IndianRupee size={19} />
            </div>
          </div>
          <div className="kpi-value">
            {formatCurrency(kpis.total_inventory_value, currencySymbol)}
          </div>
          <div className="kpi-meta">
            Retail: {formatCurrency(kpis.total_retail_value, currencySymbol)}
          </div>
        </div>

        <div className="card kpi-card card-interactive">
          <div className="kpi-top">
            <span className="kpi-label">Low-Stock Products</span>
            <div className="kpi-icon warning">
              <AlertTriangle size={19} />
            </div>
          </div>
          <div className="kpi-value">{formatNumber(kpis.low_stock_count)}</div>
          <div className="kpi-meta">
            {formatNumber(kpis.pending_purchase_orders)} pending purchase order(s)
          </div>
        </div>

        <div className="card kpi-card card-interactive">
          <div className="kpi-top">
            <span className="kpi-label">Out-of-Stock Items</span>
            <div className="kpi-icon danger">
              <PackageX size={19} />
            </div>
          </div>
          <div className="kpi-value">{formatNumber(kpis.out_of_stock_count)}</div>
          <div className="kpi-meta">
            {formatNumber(kpis.total_categories)} categories • {formatNumber(kpis.total_suppliers)} suppliers
          </div>
        </div>
      </div>

      {/* Secondary Stats Row */}
      <div className="grid-4">
        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">7-Day Stock In</span>
            <div className="kpi-icon success">
              <ArrowDownLeft size={18} />
            </div>
          </div>
          <div className="kpi-value">+{formatNumber(kpis.stock_in_7d)}</div>
          <div className="kpi-meta">Units received in last 7 days</div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">7-Day Stock Out</span>
            <div className="kpi-icon info">
              <ArrowUpRight size={18} />
            </div>
          </div>
          <div className="kpi-value">-{formatNumber(kpis.stock_out_7d)}</div>
          <div className="kpi-meta">Units dispatched in last 7 days</div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Total Categories</span>
            <div className="kpi-icon primary">
              <Tags size={18} />
            </div>
          </div>
          <div className="kpi-value">{formatNumber(kpis.total_categories)}</div>
          <div className="kpi-meta">Active catalog groups</div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Active Suppliers</span>
            <div className="kpi-icon info">
              <Truck size={18} />
            </div>
          </div>
          <div className="kpi-value">{formatNumber(kpis.total_suppliers)}</div>
          <div className="kpi-meta">Verified vendor partners</div>
        </div>
      </div>

      {/* Interactive Charts Row */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">7-Day Stock Movement</h2>
              <div className="card-subtitle">Daily stock-in vs stock-out unit volume</div>
            </div>
          </div>
          <div className="card-body">
            <BarChart data={charts.stock_movement_7d || []} />
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Stock Health &amp; Category Value</h2>
              <div className="card-subtitle">Current SKU availability status</div>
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

      {/* Low Stock & Recent Transactions */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Low &amp; Out-of-Stock Watchlist</h2>
              <div className="card-subtitle">Products at or below minimum threshold</div>
            </div>
            <Link to="/alerts" className="btn btn-ghost btn-sm">
              View Alerts
            </Link>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Qty</th>
                  <th>Min</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {(data?.low_stock_products || []).length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                      All active SKUs are above minimum stock levels.
                    </td>
                  </tr>
                ) : (
                  data.low_stock_products.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{p.name}</div>
                        <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {p.sku}
                        </div>
                      </td>
                      <td className="mono" style={{ fontWeight: 700 }}>
                        {p.quantity}
                      </td>
                      <td className="mono">{p.min_stock_level}</td>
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
              <h2 className="card-title">Recent Stock Transactions</h2>
              <div className="card-subtitle">Latest inventory movements</div>
            </div>
            <Link to="/inventory" className="btn btn-ghost btn-sm">
              Full Ledger
            </Link>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Type</th>
                  <th>Delta</th>
                  <th>By</th>
                </tr>
              </thead>
              <tbody>
                {(data?.recent_transactions || []).length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                      No stock transactions recorded yet.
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

      {/* Recent Activity Feed */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Recent Activity &amp; Audit Trail</h2>
            <div className="card-subtitle">Latest user actions recorded across the workspace</div>
          </div>
          <Link to="/audit-logs" className="btn btn-ghost btn-sm">
            View Audit Logs
          </Link>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Action</th>
                <th>Summary</th>
                <th>User</th>
              </tr>
            </thead>
            <tbody>
              {(data?.recent_activity || []).length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                    No recent activity logged.
                  </td>
                </tr>
              ) : (
                data.recent_activity.map((act) => (
                  <tr key={act.id}>
                    <td style={{ whiteSpace: 'nowrap', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {formatDateTime(act.created_at)}
                    </td>
                    <td>
                      <span className="badge badge-neutral mono">{act.action}</span>
                    </td>
                    <td>{act.summary}</td>
                    <td>{act.user_name}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
