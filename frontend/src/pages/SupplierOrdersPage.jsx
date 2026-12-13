import { useCallback, useEffect, useState } from 'react';
import { Check, CheckCircle2, ClipboardList, PackageCheck, Search, Truck, X } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import { TableSkeleton } from '../components/common/Skeleton';
import { EmptyState } from '../components/common/EmptyState';
import { StatusBadge } from '../components/common/StatusBadge';
import { PageGuide } from '../components/common/PageGuide';

const STATUS_TABS = [
  { key: 'all', label: 'All Orders' },
  { key: 'pending', label: 'New Orders' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'packed', label: 'Packed' },
  { key: 'dispatched', label: 'Dispatched' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'received', label: 'Completed' },
  { key: 'rejected', label: 'Rejected' },
];

export function SupplierOrdersPage() {
  const { currencySymbol } = useAuth();
  const { syncVersion, notifyMutation } = useSync();
  const { toast } = useToast();

  const [orders, setOrders] = useState([]);
  const [statusTab, setStatusTab] = useState('all');
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 250);
  const [loading, setLoading] = useState(true);

  const loadOrders = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({ status: statusTab });
      if (debounced) params.set('search', debounced);
      const res = await apiRequest(`/api/purchase-orders/supplier?${params.toString()}`);
      setOrders(res.purchase_orders || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [statusTab, debounced, toast]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders, syncVersion]);

  const handleAction = async (poId, status) => {
    try {
      const res = await apiRequest(`/api/purchase-orders/${poId}/supplier-action`, {
        method: 'POST',
        body: { status },
      });
      toast.success(res.message);
      notifyMutation();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleConfirmPayment = async (poId) => {
    try {
      const res = await apiRequest(`/api/purchase-orders/${poId}/confirm-payment`, {
        method: 'POST',
      });
      toast.success(res.message);
      notifyMutation();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Incoming Shopkeeper Orders</h1>
          <p className="page-subtitle">
            Accept or reject new orders, pack products, mark dispatched/delivered, and verify payments.
          </p>
        </div>
      </div>

      <PageGuide
        purpose="Fulfill wholesale orders sent by shopkeepers step-by-step."
        who="Supplier Owners and Managers."
        actionHint="Click Accept on New Orders → Pack → Dispatch → Mark Delivered. Confirm Payment only after checking your bank/UPI app."
        resultHint="Once dispatched, the shopkeeper can confirm delivery and their shop stock automatically increases."
      />

      <div className="card">
        <div className="toolbar" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {STATUS_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                className={`tab-btn ${statusTab === t.key ? 'active' : ''}`}
                onClick={() => setStatusTab(t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="search-box">
            <Search size={16} />
            <input
              type="search"
              className="form-control"
              placeholder="Search order # or shopkeeper name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={5} columns={6} />
        ) : orders.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="No orders in this status"
            description="Orders placed by shopkeepers in the B2B Marketplace appear here."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Shopkeeper &amp; Delivery</th>
                  <th>Items</th>
                  <th>Total</th>
                  <th>Status</th>
                  <th>Payment</th>
                  <th style={{ textAlign: 'right' }}>Fulfillment Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((po) => (
                  <tr key={po.id}>
                    <td className="mono" style={{ fontWeight: 700 }}>{po.po_number}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{po.shop_name}</div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        {po.delivery_address} • {formatDateTime(po.created_at)}
                      </div>
                    </td>
                    <td style={{ fontSize: '0.82rem' }}>
                      {(po.items || []).map((it, idx) => (
                        <div key={idx}>
                          {it.quantity} x {it.product_name}
                        </div>
                      ))}
                    </td>
                    <td className="tabular" style={{ fontWeight: 700 }}>
                      {formatCurrency(po.total_amount, currencySymbol)}
                    </td>
                    <td><StatusBadge status={po.status} /></td>
                    <td>
                      <StatusBadge status={po.payment_status || 'unpaid'} />
                      {po.payment_reference && (
                        <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>
                          Ref: {po.payment_reference}
                        </div>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, flexWrap: 'wrap' }}>
                        {po.status === 'pending' && (
                          <>
                            <button type="button" className="btn btn-success btn-sm" onClick={() => handleAction(po.id, 'accepted')}>
                              <Check size={14} /> Accept
                            </button>
                            <button type="button" className="btn btn-danger btn-sm" onClick={() => handleAction(po.id, 'rejected')}>
                              <X size={14} /> Reject
                            </button>
                          </>
                        )}
                        {po.status === 'accepted' && (
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => handleAction(po.id, 'packed')}>
                            <PackageCheck size={14} /> Mark Packed
                          </button>
                        )}
                        {(po.status === 'packed' || po.status === 'accepted') && (
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => handleAction(po.id, 'dispatched')}>
                            <Truck size={14} /> Dispatch
                          </button>
                        )}
                        {po.status === 'dispatched' && (
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleAction(po.id, 'delivered')}>
                            Mark Delivered
                          </button>
                        )}
                        {po.payment_status !== 'paid' && po.status !== 'rejected' && po.status !== 'cancelled' && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleConfirmPayment(po.id)}
                          >
                            <CheckCircle2 size={14} /> Confirm Paid
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
