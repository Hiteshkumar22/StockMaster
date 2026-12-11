import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  ClipboardList,
  Eye,
  Plus,
  Search,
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

  const removeLine = (idx) => {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  };

  const computedTotal = lines.reduce(
    (sum, l) => sum + Number(l.quantity || 0) * Number(l.unit_cost || 0),
    0
  );

  const handleCreatePo = async (e) => {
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
      toast.success('Purchase order created.');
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
      title: `Receive ${po.po_number}`,
      message: `Confirm delivery for ${po.po_number} (${po.items.length} line items)? Stock quantities will be credited atomically and this PO will be marked Received.`,
      confirmLabel: 'Receive Stock',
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
      message: `Cancel pending purchase order ${po.po_number}? Inventory will not be changed.`,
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

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Purchase Orders</h1>
          <p className="page-subtitle">
            Create multi-product supplier orders, track pending deliveries, and receive stock atomically.
          </p>
        </div>
        {canManage && (
          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={17} />
            Create Purchase Order
          </button>
        )}
      </div>

      <div className="card">
        <div className="toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              type="search"
              className="form-control"
              placeholder="Search PO number, supplier, or notes..."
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
            <option value="received">Received</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        {loading ? (
          <TableSkeleton rows={5} columns={6} />
        ) : orders.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="No purchase orders found"
            description="Create a purchase order to replenish low-stock inventory from your suppliers."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>PO Number</th>
                  <th>Supplier</th>
                  <th>Items</th>
                  <th>Total Amount</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((po) => (
                  <tr key={po.id}>
                    <td className="mono" style={{ fontWeight: 700 }}>
                      {po.po_number}
                    </td>
                    <td>{po.supplier_name}</td>
                    <td>{po.items?.length || 0} item(s)</td>
                    <td className="tabular" style={{ fontWeight: 600 }}>
                      {formatCurrency(po.total_amount, currencySymbol)}
                    </td>
                    <td>
                      <StatusBadge status={po.status} />
                    </td>
                    <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {formatDateTime(po.created_at)}
                    </td>
                    <td>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          title="View Details"
                          onClick={() => setDetailPo(po)}
                        >
                          <Eye size={16} />
                        </button>
                        {canManage && po.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              className="btn btn-success btn-sm"
                              onClick={() => handleReceive(po)}
                            >
                              <CheckCircle2 size={14} />
                              Receive
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-icon"
                              style={{ color: 'var(--danger-text)' }}
                              title="Cancel Order"
                              onClick={() => handleCancel(po)}
                            >
                              <Ban size={16} />
                            </button>
                          </>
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

      {/* Create PO Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Purchase Order"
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
              {saving ? 'Creating...' : 'Create PO'}
            </button>
          </>
        }
      >
        <form id="po-form" onSubmit={handleCreatePo} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">
                Supplier<span className="form-required">*</span>
              </label>
              <select
                className="form-control"
                required
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
              >
                <option value="">Select supplier...</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Order Notes</label>
              <input
                className="form-control"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Expected delivery or instructions..."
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
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.sku})
                      </option>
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
                  onClick={() => removeLine(idx)}
                  aria-label="Remove line"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        </form>
      </Modal>

      {/* PO Detail Modal */}
      <Modal
        isOpen={Boolean(detailPo)}
        onClose={() => setDetailPo(null)}
        title={detailPo ? `${detailPo.po_number} — ${detailPo.supplier_name}` : 'Order Details'}
        size="lg"
      >
        {detailPo && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div>
                  <strong>Status:</strong> <StatusBadge status={detailPo.status} />
                </div>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                  Created by {detailPo.created_by?.name} on {formatDateTime(detailPo.created_at)}
                </div>
                {detailPo.received_at && (
                  <div style={{ fontSize: '0.84rem', color: 'var(--success-text)', marginTop: 2 }}>
                    Received by {detailPo.received_by?.name} on {formatDateTime(detailPo.received_at)}
                  </div>
                )}
              </div>
              <div style={{ fontSize: '1.2rem', fontWeight: 700 }}>
                Total: {formatCurrency(detailPo.total_amount, currencySymbol)}
              </div>
            </div>

            {detailPo.notes && (
              <div style={{ padding: 12, background: 'var(--bg-subtle)', borderRadius: 'var(--radius-md)', fontSize: '0.88rem' }}>
                <strong>Notes:</strong> {detailPo.notes}
              </div>
            )}

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Product</th>
                    <th>Qty</th>
                    <th>Unit Cost</th>
                    <th>Line Total</th>
                  </tr>
                </thead>
                <tbody>
                  {detailPo.items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="mono">{item.sku}</td>
                      <td>{item.product_name}</td>
                      <td className="mono">{item.quantity}</td>
                      <td className="tabular">{formatCurrency(item.unit_cost, currencySymbol)}</td>
                      <td className="tabular" style={{ fontWeight: 600 }}>
                        {formatCurrency(item.line_total, currencySymbol)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog state={confirmState} onClose={handleClose} />
    </div>
  );
}
