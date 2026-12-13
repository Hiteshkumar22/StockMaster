import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Ban,
  CheckCircle2,
  ClipboardList,
  Eye,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import { useConfirm } from '../hooks/useConfirm';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { TableSkeleton } from '../components/common/Skeleton';
import { EmptyState } from '../components/common/EmptyState';
import { StatusBadge } from '../components/common/StatusBadge';
import { UpiQrCard } from '../components/common/UpiQrCard';
import { PageGuide } from '../components/common/PageGuide';

const B2B_STEPS = ['pending', 'accepted', 'packed', 'dispatched', 'delivered', 'received'];

function OrderTimeline({ po }) {
  if (!po) return null;
  if (po.status === 'rejected' || po.status === 'cancelled') {
    return (
      <div className="order-timeline">
        <span className="timeline-step rejected">Order {po.status.toUpperCase()}</span>
      </div>
    );
  }
  const activeIdx = B2B_STEPS.indexOf(po.status);
  return (
    <div className="order-timeline">
      {B2B_STEPS.map((step, idx) => {
        const cls = idx < activeIdx ? 'done' : idx === activeIdx ? 'current' : '';
        return (
          <span key={step} className={`timeline-step ${cls}`}>
            {idx < activeIdx ? '✓ ' : ''}
            {step.charAt(0).toUpperCase() + step.slice(1)}
          </span>
        );
      })}
    </div>
  );
}

export function PurchaseOrdersPage() {
  const { currencySymbol, hasRole } = useAuth();
  const { syncVersion, notifyMutation } = useSync();
  const { toast } = useToast();
  const { confirmState, confirm, handleClose } = useConfirm();
  const canManage = hasRole('Admin', 'Manager');

  const [orders, setOrders] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const [createOpen, setCreateOpen] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState([{ product_id: '', quantity: '10', unit_cost: '' }]);
  const [saving, setSaving] = useState(false);

  const [detailPo, setDetailPo] = useState(null);
  const [payPo, setPayPo] = useState(null);
  const [qrData, setQrData] = useState(null);
  const [payMethod, setPayMethod] = useState('upi');
  const [payRef, setPayRef] = useState('');
  const [paying, setPaying] = useState(false);

  const loadOrders = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({ status: statusFilter });
      if (debouncedSearch) params.set('search', debouncedSearch);

      const [poRes, supRes, prodRes] = await Promise.all([
        apiRequest(`/api/purchase-orders?${params.toString()}`),
        apiRequest('/api/suppliers?status=active'),
        apiRequest('/api/products?status=active&limit=100'),
      ]);
      setOrders(poRes.purchase_orders || []);
      setSuppliers(supRes.suppliers || []);
      setProducts(prodRes.products || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, debouncedSearch, toast]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders, syncVersion]);

  const openCreateModal = () => {
    const defaultProd = products[0];
    setSupplierId(suppliers[0]?.id || '');
    setNotes('');
    setLines([
      {
        product_id: defaultProd?.id || '',
        quantity: '10',
        unit_cost: defaultProd ? String(defaultProd.purchase_price) : '0',
      },
    ]);
    setCreateOpen(true);
  };

  const updateLine = (idx, field, value) => {
    setLines((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, [field]: value };
        if (field === 'product_id') {
          const found = products.find((p) => p.id === value);
          if (found) next.unit_cost = String(found.purchase_price);
        }
        return next;
      })
    );
  };

  const addLine = () => {
    const unused = products.find((p) => !lines.some((l) => l.product_id === p.id)) || products[0];
    setLines((prev) => [
      ...prev,
      {
        product_id: unused?.id || '',
        quantity: '10',
        unit_cost: unused ? String(unused.purchase_price) : '0',
      },
    ]);
  };

  const computedTotal = lines.reduce(
    (sum, l) => sum + Number(l.quantity || 0) * Number(l.unit_cost || 0),
    0
  );

  const handleCreateManualPo = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await apiRequest('/api/purchase-orders', {
        method: 'POST',
        body: {
          supplier_id: supplierId,
          notes: notes.trim(),
          items: lines.map((l) => ({
            product_id: l.product_id,
            quantity: Number(l.quantity),
            unit_cost: Number(l.unit_cost),
          })),
        },
      });
      toast.success('Manual purchase record created.');
      setCreateOpen(false);
      notifyMutation();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleReceive = async (po) => {
    const ok = await confirm({
      title: `Confirm Delivery — ${po.po_number}`,
      message: `Have all ${po.items.length} product(s) from ${po.supplier_name} physically arrived at your shop? Confirming will automatically add the quantities to My Stock and update Weighted Average Cost.`,
      confirmLabel: 'Confirm Received',
      tone: 'primary',
    });
    if (!ok) return;

    try {
      const res = await apiRequest(`/api/purchase-orders/${po.id}/receive`, { method: 'POST' });
      toast.success(res.message);
      notifyMutation();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleCancel = async (po) => {
    const ok = await confirm({
      title: `Cancel ${po.po_number}`,
      message: `Cancel order ${po.po_number}? Any reserved stock at the supplier will be released.`,
      confirmLabel: 'Cancel Order',
      tone: 'danger',
    });
    if (!ok) return;

    try {
      const res = await apiRequest(`/api/purchase-orders/${po.id}/cancel`, { method: 'POST' });
      toast.success(res.message);
      notifyMutation();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const openPayModal = async (po) => {
    setPayPo(po);
    setPayMethod(po.payment_method || 'upi');
    setPayRef('');
    setQrData(null);
    if (po.order_mode === 'b2b') {
      try {
        const res = await apiRequest(`/api/purchase-orders/${po.id}/upi-qr`);
        setQrData(res);
      } catch {
        // Supplier might not have UPI configured; COD/Bank Transfer still works
      }
    }
  };

  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    try {
      setPaying(true);
      const res = await apiRequest(`/api/purchase-orders/${payPo.id}/submit-payment`, {
        method: 'POST',
        body: { payment_method: payMethod, payment_reference: payRef.trim() },
      });
      toast.success(res.message);
      setPayPo(null);
      notifyMutation();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPaying(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Orders &amp; Deliveries</h1>
          <p className="page-subtitle">
            Track live supplier orders, pay suppliers directly, and confirm deliveries to increase shop stock.
          </p>
        </div>
        {canManage && (
          <div className="header-actions">
            <button type="button" className="btn btn-secondary" onClick={openCreateModal}>
              <Plus size={16} /> Record Manual Order (External Supplier)
            </button>
            <Link to="/marketplace" className="btn btn-primary">
              <ShoppingBag size={16} /> Buy from Marketplace
            </Link>
          </div>
        )}
      </div>

      <PageGuide
        purpose="Shows all orders you placed with suppliers—from Pending & Dispatched up to Confirmed Delivery."
        who="Shop Owners and Managers can place, pay, cancel, and receive orders; Employees can view order status."
        actionHint="Once the supplier marks an order Dispatched or Delivered, click Confirm Delivery after goods arrive at your shop."
        resultHint="Shop inventory increases automatically, Weighted Average Cost updates, and duplicate receipts are blocked."
        nextStepLabel="Check My Stock"
        nextStepTo="/inventory"
      />

      <div className="card">
        <div className="toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              type="search"
              className="form-control"
              placeholder="Search order #, supplier, or notes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="form-control filter-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="accepted">Accepted</option>
            <option value="packed">Packed</option>
            <option value="dispatched">Dispatched</option>
            <option value="delivered">Delivered</option>
            <option value="received">Received</option>
            <option value="rejected">Rejected</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        {loading ? (
          <TableSkeleton rows={5} columns={6} />
        ) : orders.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="No orders found"
            description="Visit Buy Products (Marketplace) to place your first wholesale order with a registered supplier."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Order # &amp; Type</th>
                  <th>Supplier</th>
                  <th>Total</th>
                  <th>Order Status &amp; Timeline</th>
                  <th>Payment</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((po) => {
                  const isB2B = po.order_mode === 'b2b';
                  const canReceive = isB2B
                    ? po.status === 'dispatched' || po.status === 'delivered'
                    : po.status === 'pending';
                  const canCancel = po.status === 'pending' || po.status === 'accepted';
                  return (
                    <tr key={po.id}>
                      <td>
                        <div className="mono" style={{ fontWeight: 700 }}>{po.po_number}</div>
                        <span className="badge badge-neutral" style={{ marginTop: 4 }}>
                          {isB2B ? 'Live B2B Order' : 'Internal Manual Record'}
                        </span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{po.supplier_name}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {po.items?.length || 0} item(s) • {formatDateTime(po.created_at)}
                        </div>
                      </td>
                      <td className="tabular" style={{ fontWeight: 700 }}>
                        {formatCurrency(po.total_amount, currencySymbol)}
                      </td>
                      <td>
                        <StatusBadge status={po.status} />
                        {isB2B && <OrderTimeline po={po} />}
                      </td>
                      <td>
                        <StatusBadge status={po.payment_status || 'unpaid'} />
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 3 }}>
                          {String(po.payment_method || 'cod').toUpperCase()}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            title="Order Details"
                            onClick={() => setDetailPo(po)}
                          >
                            <Eye size={16} />
                          </button>
                          {canManage && po.payment_status !== 'paid' && po.status !== 'rejected' && po.status !== 'cancelled' && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openPayModal(po)}
                            >
                              <QrCode size={14} /> Pay Supplier
                            </button>
                          )}
                          {canManage && canReceive && (
                            <button
                              type="button"
                              className="btn btn-success btn-sm"
                              onClick={() => handleReceive(po)}
                            >
                              <CheckCircle2 size={14} /> Confirm Delivery
                            </button>
                          )}
                          {canManage && canCancel && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-icon"
                              style={{ color: 'var(--danger-text)' }}
                              title="Cancel Order"
                              onClick={() => handleCancel(po)}
                            >
                              <Ban size={16} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Internal Manual PO Modal (for unregistered external suppliers) */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Record Manual Order (Unregistered External Supplier)"
        size="lg"
        footer={
          <>
            <div style={{ marginRight: 'auto', fontWeight: 700 }}>
              Order Total: {formatCurrency(computedTotal, currencySymbol)}
            </div>
            <button type="button" className="btn btn-secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="po-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Internal Record'}
            </button>
          </>
        }
      >
        <div className="alert-banner warning" style={{ fontSize: '0.84rem' }}>
          <span>
            <strong>Internal Record Only:</strong> Use this form only for suppliers who are{' '}
            <em>not</em> registered on StockMaster. These records are not sent automatically to
            external suppliers. For registered distributors, use <strong>Buy Products</strong>.
          </span>
        </div>
        <form id="po-form" onSubmit={handleCreateManualPo} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">External Supplier<span className="form-required">*</span></label>
              <select
                className="form-control"
                required
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
              >
                <option value="">Select supplier...</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Notes</label>
              <input
                className="form-control"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Invoice # or phone order note"
              />
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong style={{ fontSize: '0.9rem' }}>Order Line Items</strong>
              <button type="button" className="btn btn-secondary btn-sm" onClick={addLine}>
                <Plus size={14} /> Add Product
              </button>
            </div>
            {lines.map((line, idx) => (
              <div key={idx} className="po-line-row">
                <div className="form-group">
                  <label className="form-label">Product</label>
                  <select
                    className="form-control"
                    required
                    value={line.product_id}
                    onChange={(e) => updateLine(idx, 'product_id', e.target.value)}
                  >
                    <option value="">Select product...</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Qty</label>
                  <input
                    type="number"
                    min="1"
                    required
                    className="form-control"
                    value={line.quantity}
                    onChange={(e) => updateLine(idx, 'quantity', e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Unit Cost</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    className="form-control"
                    value={line.unit_cost}
                    onChange={(e) => updateLine(idx, 'unit_cost', e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  disabled={lines.length === 1}
                  onClick={() => setLines((p) => p.filter((_, i) => i !== idx))}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        </form>
      </Modal>

      {/* Supplier Direct Payment & UPI QR Modal */}
      <Modal
        isOpen={Boolean(payPo)}
        onClose={() => setPayPo(null)}
        title={`Pay Supplier — ${payPo?.po_number || ''}`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setPayPo(null)}>
              Close
            </button>
            <button type="submit" form="sup-pay-form" className="btn btn-primary" disabled={paying}>
              {paying ? 'Recording...' : 'Submit Payment Reference'}
            </button>
          </>
        }
      >
        {payPo && (
          <form id="sup-pay-form" onSubmit={handleSubmitPayment} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {qrData && (
              <UpiQrCard
                upiUri={qrData.upi_uri}
                upiId={qrData.upi_id}
                recipientName={qrData.recipient_name}
                amount={qrData.amount}
                isSimulatedDemo={qrData.is_simulated_demo}
                notice={qrData.notice}
              />
            )}

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Payment Method</label>
                <select
                  className="form-control"
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                >
                  <option value="upi">UPI Direct Scan</option>
                  <option value="bank_transfer">Bank Transfer (NEFT/IMPS)</option>
                  <option value="cod">Cash on Delivery</option>
                  <option value="pay_later">Pay Later / Credit</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Transaction Ref / UTR #</label>
                <input
                  className="form-control mono"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="UTR or slip reference"
                />
              </div>
            </div>
            <p className="form-help">
              Submitting a reference notifies the supplier to verify funds in their account and mark the order Paid.
            </p>
          </form>
        )}
      </Modal>

      {/* Order Detail & Timeline Modal */}
      <Modal
        isOpen={Boolean(detailPo)}
        onClose={() => setDetailPo(null)}
        title={detailPo ? `${detailPo.po_number} — ${detailPo.supplier_name}` : 'Order Details'}
        size="lg"
      >
        {detailPo && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <StatusBadge status={detailPo.status} />{' '}
                <StatusBadge status={detailPo.payment_status || 'unpaid'} />
              </div>
              <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>
                Total: {formatCurrency(detailPo.total_amount, currencySymbol)}
              </div>
            </div>

            {detailPo.delivery_address && (
              <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                <strong>Delivery Address:</strong> {detailPo.delivery_address}
              </div>
            )}

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Product</th>
                    <th>Qty</th>
                    <th>Wholesale Price</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {detailPo.items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="mono">{it.sku}</td>
                      <td>{it.product_name}</td>
                      <td className="mono">{it.quantity}</td>
                      <td className="tabular">{formatCurrency(it.unit_cost, currencySymbol)}</td>
                      <td className="tabular" style={{ fontWeight: 700 }}>{formatCurrency(it.line_total, currencySymbol)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {detailPo.status_history?.length > 0 && (
              <div>
                <h4 style={{ marginBottom: 8 }}>Tracking History</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.83rem' }}>
                  {detailPo.status_history.map((h, i) => (
                    <div key={i} style={{ padding: '6px 10px', background: 'var(--bg-subtle)', borderRadius: 'var(--radius-sm)' }}>
                      <strong>{String(h.status).toUpperCase()}</strong> — {h.note} ({h.updated_by}, {formatDateTime(h.timestamp)})
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog state={confirmState} onClose={handleClose} />
    </div>
  );
}
