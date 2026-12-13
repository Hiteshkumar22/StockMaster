import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardList,
  IndianRupee,
  Package,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDateTime, formatNumber } from '../utils/formatters';
import { PageSkeleton } from '../components/common/Skeleton';
import { StatusBadge } from '../components/common/StatusBadge';
import { PageGuide } from '../components/common/PageGuide';

export function SupplierDashboardPage() {
  const { currencySymbol } = useAuth();
  const { syncVersion } = useSync();
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest('/api/supplier-portal/dashboard');
      setData(res);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load, syncVersion]);

  if (loading) return <PageSkeleton />;
  const k = data?.kpis || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Supplier / Distributor Dashboard</h1>
          <p className="page-subtitle">
            Manage wholesale products, fulfill incoming shopkeeper orders, and verify direct payments.
          </p>
        </div>
        <div className="header-actions">
          <Link to="/supplier/products" className="btn btn-secondary">
            Manage Wholesale Catalog
          </Link>
          <Link to="/supplier/orders" className="btn btn-primary">
            View Incoming Orders ({k.new_orders || 0} New)
          </Link>
        </div>
      </div>

      <PageGuide
        purpose="Your central distributor command center showing wholesale stock, shopkeeper orders, and payment confirmations."
        who="Supplier Owners and Managers."
        actionHint="Publish products in Wholesale Products, then Accept, Pack, and Dispatch shopkeeper orders in Incoming Orders."
        resultHint="Shopkeepers see live order progress and receive stock automatically once they confirm delivery."
        nextStepLabel="Incoming Orders"
        nextStepTo="/supplier/orders"
      />

      <div className="grid-4">
        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">New Orders (Pending)</span>
            <div className="kpi-icon warning"><ClipboardList size={18} /></div>
          </div>
          <div className="kpi-value">{formatNumber(k.new_orders)}</div>
          <div className="kpi-meta">{formatNumber(k.in_progress_orders)} accepted/packed/dispatched</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Completed Deliveries</span>
            <div className="kpi-icon success"><CheckCircle2 size={18} /></div>
          </div>
          <div className="kpi-value">{formatNumber(k.completed_orders)}</div>
          <div className="kpi-meta">{formatNumber(k.rejected_orders)} rejected</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Confirmed Revenue</span>
            <div className="kpi-icon primary"><IndianRupee size={18} /></div>
          </div>
          <div className="kpi-value">{formatCurrency(k.total_revenue, currencySymbol)}</div>
          <div className="kpi-meta">Pending Receivables: {formatCurrency(k.pending_payments, currencySymbol)}</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Wholesale Catalog</span>
            <div className="kpi-icon info"><Package size={18} /></div>
          </div>
          <div className="kpi-value">{formatNumber(k.total_products)}</div>
          <div className="kpi-meta">
            {formatNumber(k.total_available_units)} avail • {formatNumber(k.total_reserved_units)} reserved
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Recent Shopkeeper Orders</h2>
            <Link to="/supplier/orders" className="btn btn-ghost btn-sm">Open All →</Link>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Shopkeeper</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Payment</th>
                </tr>
              </thead>
              <tbody>
                {(data?.recent_orders || []).length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                      No incoming orders yet.
                    </td>
                  </tr>
                ) : (
                  data.recent_orders.map((o) => (
                    <tr key={o.id}>
                      <td className="mono" style={{ fontWeight: 700 }}>{o.po_number}</td>
                      <td>
                        <div>{o.shop_name}</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                          {formatDateTime(o.created_at)}
                        </div>
                      </td>
                      <td className="tabular">{formatCurrency(o.total_amount, currencySymbol)}</td>
                      <td><StatusBadge status={o.status} /></td>
                      <td><StatusBadge status={o.payment_status || 'unpaid'} /></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Registered Shopkeeper Buyers</h2>
            <Users size={18} color="var(--text-muted)" />
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Shop Name</th>
                  <th>Orders</th>
                  <th>Total Value</th>
                </tr>
              </thead>
              <tbody>
                {(data?.shopkeepers || []).length === 0 ? (
                  <tr>
                    <td colSpan={3} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                      Shopkeeper buyers will appear here once they order from your catalog.
                    </td>
                  </tr>
                ) : (
                  data.shopkeepers.map((s) => (
                    <tr key={s.shop_id}>
                      <td style={{ fontWeight: 600 }}>{s.shop_name}</td>
                      <td className="mono">{s.orders}</td>
                      <td className="tabular">{formatCurrency(s.total_value, currencySymbol)}</td>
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
