import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Users, Wallet } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDateTime, formatNumber } from '../utils/formatters';
import { PageSkeleton } from '../components/common/Skeleton';
import { StatusBadge } from '../components/common/StatusBadge';

export function SupplierCustomersPage() {
  const { currencySymbol } = useAuth();
  const { syncVersion } = useSync();
  const { toast } = useToast();
  const [shopkeepers, setShopkeepers] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest('/api/supplier-portal/dashboard');
      setShopkeepers(res.shopkeepers || []);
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

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Shopkeeper Buyers</h1>
          <p className="page-subtitle">Retail stores ordering wholesale stock from your catalog.</p>
        </div>
      </div>
      <div className="card">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Shopkeeper Store</th>
                <th>Total Orders</th>
                <th>Total Order Value</th>
              </tr>
            </thead>
            <tbody>
              {shopkeepers.length === 0 ? (
                <tr>
                  <td colSpan={3} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                    <Users size={16} /> No shopkeeper buyers yet.
                  </td>
                </tr>
              ) : (
                shopkeepers.map((s) => (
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
  );
}

export function SupplierPaymentsPage() {
  const { currencySymbol } = useAuth();
  const { syncVersion } = useSync();
  const { toast } = useToast();
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest('/api/finance/payments');
      setPayments(res.payments || []);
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

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Supplier Payments &amp; Settlements</h1>
          <p className="page-subtitle">Direct-to-supplier UPI, Bank Transfer, and COD payment records.</p>
        </div>
      </div>
      <div className="card">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Order #</th>
                <th>Date</th>
                <th>Method</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                    <Wallet size={16} /> No payment submissions recorded yet.
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id}>
                    <td className="mono" style={{ fontWeight: 700 }}>{p.reference_number}</td>
                    <td style={{ fontSize: '0.8rem' }}>{formatDateTime(p.created_at)}</td>
                    <td><StatusBadge status={p.method} /></td>
                    <td className="tabular" style={{ fontWeight: 700 }}>{formatCurrency(p.amount, currencySymbol)}</td>
                    <td><StatusBadge status={p.status === 'confirmed' ? 'paid' : 'payment_submitted'} /></td>
                    <td>{p.note}</td>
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

export function SupplierReportsPage() {
  const { currencySymbol } = useAuth();
  const { syncVersion } = useSync();
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest('/api/supplier-portal/sales-reports');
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
  const s = data?.summary || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Supplier Sales Reports</h1>
          <p className="page-subtitle">Wholesale performance across all shopkeeper orders.</p>
        </div>
      </div>

      <div className="grid-4">
        <div className="card kpi-card">
          <span className="kpi-label">Total Orders</span>
          <div className="kpi-value">{formatNumber(s.total_orders)}</div>
        </div>
        <div className="card kpi-card">
          <span className="kpi-label">Completed Deliveries</span>
          <div className="kpi-value">{formatNumber(s.completed_deliveries)}</div>
        </div>
        <div className="card kpi-card">
          <span className="kpi-label">Confirmed Payments</span>
          <div className="kpi-value">{formatCurrency(s.confirmed_payments, currencySymbol)}</div>
        </div>
        <div className="card kpi-card">
          <span className="kpi-label">Pending Receivables</span>
          <div className="kpi-value">{formatCurrency(s.pending_receivables, currencySymbol)}</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title"><BarChart3 size={17} /> Top Ordered Wholesale Products</h2>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Product</th>
                <th>Units Ordered</th>
                <th>Revenue</th>
              </tr>
            </thead>
            <tbody>
              {(data?.top_products || []).map((p) => (
                <tr key={p.sku}>
                  <td className="mono">{p.sku}</td>
                  <td style={{ fontWeight: 600 }}>{p.product_name}</td>
                  <td className="mono">{p.units_ordered}</td>
                  <td className="tabular">{formatCurrency(p.revenue, currencySymbol)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
